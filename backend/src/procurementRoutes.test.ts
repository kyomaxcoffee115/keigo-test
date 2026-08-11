import { createHash } from "node:crypto";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createApp } from "./app.js";
import { openDatabase, type AppDatabase } from "./database.js";

let database: AppDatabase;
let cookie: string;

beforeEach(() => {
  database = openDatabase(":memory:");
  const user = database
    .prepare(
      "INSERT INTO users (tenant_id,user_id, display_name, password_hash, password_salt) VALUES (1,'buyer', '購買担当', 'unused', 'unused')",
    )
    .run();
  database
    .prepare(
      "INSERT INTO user_roles (tenant_id,user_id,role_code) VALUES (1,?,'purchaser_approver')",
    )
    .run(user.lastInsertRowid);
  const token = createHash("sha256")
    .update("procurement-session")
    .digest("hex");
  database
    .prepare(
      "INSERT INTO sessions (tenant_id,token_hash, user_id, expires_at) VALUES (1,?, ?, '2099-01-01T00:00:00.000Z')",
    )
    .run(token, user.lastInsertRowid);
  database
    .prepare(
      "INSERT INTO locations (tenant_id,location_code, name, location_type) VALUES (1,'TOKYO-01', '東京倉庫', 'warehouse')",
    )
    .run();
  cookie = "cinegu_session=procurement-session";
});

afterEach(() => database.close());

const api = (path: string, init?: RequestInit) => {
  const headers = new Headers(init?.headers);
  headers.set("Cookie", cookie);
  if (init?.body) headers.set("Content-Type", "application/json");
  return createApp(database).request(path, { ...init, headers });
};

const post = (path: string, body: unknown, idempotencyKey?: string) =>
  api(path, {
    method: "POST",
    headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
    body: JSON.stringify(body),
  });

const prepareMasterData = async () => {
  const departmentId = Number(
    database
      .prepare(
        "INSERT INTO departments (tenant_id,department_code, name, unit_type) VALUES (1,'TECH_CAMERA', '撮影技術部', 'department')",
      )
      .run().lastInsertRowid,
  );
  const budget = await post("/api/v1/budgets", {
    fiscal_year: 2026,
    department_id: departmentId,
    name: "カメラ更新予算",
    amount: 2_000_000,
    starts_on: "2026-04-01",
    ends_on: "2027-03-31",
  });
  const budgetId = Number((await budget.json()).id);
  const supplier = await post("/api/v1/suppliers", {
    name: "シネ機材商事",
  });
  const supplierId = Number((await supplier.json()).id);
  return { budgetId, supplierId };
};

describe("procurement API", () => {
  it("新規仕入先の連絡先を登録し、重複を拒否する", async () => {
    const created = await post("/api/v1/suppliers", {
      name: "CINEGU機材販売",
      contact_name: "調達 窓口",
      contact_details: "03-1234-5678 / sales@example.test",
      address: "東京都港区テスト1-2-3",
      notes: "月末締め翌月末払い",
    });
    expect(created.status).toBe(201);
    expect(await created.json()).toMatchObject({
      name: "CINEGU機材販売",
      contact_name: "調達 窓口",
      contact_details: "03-1234-5678 / sales@example.test",
    });
    const duplicate = await post("/api/v1/suppliers", {
      name: "cinegu機材販売",
    });
    expect(duplicate.status).toBe(409);
    expect(await duplicate.json()).toMatchObject({
      error: { code: "SUPPLIER_EXISTS" },
    });
  });

  it("個体ごとの申請から承認・発注・分納・機材ID発行まで予算と整合する", async () => {
    const { budgetId, supplierId } = await prepareMasterData();
    const submitted = await post("/api/v1/purchase-requests", {
      budget_id: budgetId,
      supplier_id: supplierId,
      purpose: "シネマカメラ更新",
      desired_date: "2026-10-01",
      planned_assets: [
        {
          name: "Cinema Camera A",
          manufacturer: "CINEGU",
          model_number: "CAM-A",
          estimated_amount: 500_000,
        },
        {
          name: "Cinema Camera B",
          manufacturer: "CINEGU",
          model_number: "CAM-B",
          estimated_amount: 500_000,
        },
      ],
    });
    expect(submitted.status).toBe(201);
    const request = (await submitted.json()) as {
      id: number;
      estimated_amount: number;
    };
    expect(request.estimated_amount).toBe(1_000_000);

    const decisionBody = {
      decision: "approved",
      approved_amount: 1_000_000,
      reason: "予算内・更新計画どおり",
    };
    const approved = await post(
      `/api/v1/purchase-requests/${request.id}/decision`,
      decisionBody,
      "approve-request-0001",
    );
    expect(approved.status).toBe(200);
    const retried = await post(
      `/api/v1/purchase-requests/${request.id}/decision`,
      decisionBody,
      "approve-request-0001",
    );
    expect(retried.status).toBe(200);
    expect(
      database.prepare("SELECT COUNT(*) AS count FROM approvals").get(),
    ).toMatchObject({ count: 1 });

    const ordered = await post("/api/v1/purchase-orders", {
      purchase_request_id: request.id,
      supplier_id: supplierId,
      ordered_amount: 900_000,
      tax_amount: 90_000,
      expected_at: "2026-09-20",
    });
    expect(ordered.status).toBe(201);
    const orderId = Number((await ordered.json()).id);
    const planned = database
      .prepare(
        "SELECT id FROM planned_assets WHERE purchase_request_id = ? ORDER BY id",
      )
      .all(request.id) as Array<{ id: number }>;

    const first = await post(
      "/api/v1/receipts",
      {
        purchase_order_id: orderId,
        planned_asset_id: planned[0]!.id,
        inspection_result: "passed",
        actual_amount: 400_000,
        location_id: 1,
        serial_number: "SN-A",
      },
      "receive-planned-0001",
    );
    expect(first.status).toBe(201);
    expect(await first.json()).toMatchObject({
      asset_code: "CG-000001",
      order_status: "partially_received",
    });

    const second = await post(
      "/api/v1/receipts",
      {
        purchase_order_id: orderId,
        planned_asset_id: planned[1]!.id,
        inspection_result: "passed",
        actual_amount: 500_000,
        location_id: 1,
        serial_number: "SN-B",
      },
      "receive-planned-0002",
    );
    expect(second.status).toBe(201);
    expect(await second.json()).toMatchObject({
      asset_code: "CG-000002",
      order_status: "received",
    });
    expect(
      database.prepare("SELECT COUNT(*) AS count FROM assets").get(),
    ).toMatchObject({ count: 2 });

    const budgets = (await (await api("/api/v1/budgets")).json()) as {
      items: Array<{
        reserved_amount: number;
        spent_amount: number;
        remaining_amount: number;
      }>;
    };
    expect(budgets.items[0]).toMatchObject({
      reserved_amount: 0,
      spent_amount: 900_000,
      remaining_amount: 1_100_000,
    });
  });

  it("予算残額を超える承認を拒否し台帳を変更しない", async () => {
    const { budgetId } = await prepareMasterData();
    const submitted = await post("/api/v1/purchase-requests", {
      budget_id: budgetId,
      purpose: "高額機材導入",
      planned_assets: [
        {
          name: "大型撮影装置",
          manufacturer: "CINEGU",
          model_number: "BIG-1",
          estimated_amount: 3_000_000,
        },
      ],
    });
    const requestId = Number((await submitted.json()).id);
    const response = await post(
      `/api/v1/purchase-requests/${requestId}/decision`,
      {
        decision: "approved",
        approved_amount: 3_000_000,
        reason: "承認テスト",
      },
      "approve-over-budget-1",
    );
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      error: { code: "BUDGET_EXCEEDED" },
    });
    expect(
      database.prepare("SELECT COUNT(*) AS count FROM budget_ledger").get(),
    ).toMatchObject({ count: 0 });
  });
});
