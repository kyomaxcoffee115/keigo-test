import { createHash } from "node:crypto";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createApp } from "./app.js";
import { hashPassword } from "./auth.js";
import { openDatabase, type AppDatabase } from "./database.js";

let database: AppDatabase;
let cookie: string;

beforeEach(async () => {
  database = openDatabase(":memory:");
  const { hash, salt } = await hashPassword("long-enough-password");
  const user = database
    .prepare(
      "INSERT INTO users (tenant_id,user_id, display_name, password_hash, password_salt) VALUES (1,'manager', '機材管理者', ?, ?)",
    )
    .run(hash, salt);
  database
    .prepare(
      "INSERT INTO user_roles (tenant_id,user_id,role_code) VALUES (1,?,'asset_manager')",
    )
    .run(user.lastInsertRowid);
  database
    .prepare(
      "INSERT INTO sessions (tenant_id,token_hash, user_id, expires_at) VALUES (1,?, ?, '2099-01-01T00:00:00.000Z')",
    )
    .run(
      createHash("sha256").update("workflow-session").digest("hex"),
      user.lastInsertRowid,
    );
  database
    .prepare(
      "INSERT INTO locations (tenant_id,location_code, name, location_type) VALUES (1,'WH-A', 'A倉庫', 'warehouse'), (1,'WH-B', 'B倉庫', 'warehouse')",
    )
    .run();
  cookie = "cinegu_session=workflow-session";
});

afterEach(() => database.close());

const request = (path: string, init?: RequestInit) => {
  const headers = new Headers(init?.headers);
  headers.set("Cookie", cookie);
  return createApp(database).request(path, { ...init, headers });
};

const jsonPost = (path: string, body: unknown, idempotencyKey?: string) =>
  request(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: JSON.stringify(body),
  });

const addAsset = (code: string, name: string, locationId = 1) =>
  Number(
    database
      .prepare(
        "INSERT INTO assets (tenant_id,asset_code, name, manufacturer, model_number, location_id) VALUES (1,?, ?, 'ARRI', 'TEST', ?)",
      )
      .run(code, name, locationId).lastInsertRowid,
  );

describe("持出と返却", () => {
  it("QR想定の個体ごとの持出と、一部返却・冪等再送を扱う", async () => {
    const parentId = addAsset("CG-000001", "カメラ");
    const childId = addAsset("CG-000002", "バッテリー");
    database
      .prepare(
        "INSERT INTO asset_relations (tenant_id,parent_asset_id,child_asset_id) VALUES (1,?,?)",
      )
      .run(parentId, childId);
    const projectId = Number(
      database
        .prepare(
          "INSERT INTO projects (tenant_id,project_code, name, starts_at, ends_at) VALUES (1,'PJ-1', '撮影', '2026-08-01T00:00:00.000Z', '2026-08-10T00:00:00.000Z')",
        )
        .run().lastInsertRowid,
    );
    const userId = Number(
      (
        database
          .prepare("SELECT id FROM users WHERE user_id = 'manager'")
          .get() as { id: number }
      ).id,
    );
    const reservationId = Number(
      database
        .prepare(
          "INSERT INTO reservations (tenant_id,project_id,requester_user_id,destination,starts_at,ends_at,status) VALUES (1,?,?,'横浜ロケ','2026-08-02T00:00:00.000Z','2026-08-04T00:00:00.000Z','reserved')",
        )
        .run(projectId, userId).lastInsertRowid,
    );
    const addReserved = database.prepare(
      "INSERT INTO reservation_assets (tenant_id,reservation_id,asset_id) VALUES (1,?,?)",
    );
    addReserved.run(reservationId, parentId);
    addReserved.run(reservationId, childId);

    const firstCheckout = await jsonPost(
      "/api/v1/checkouts",
      { reservation_id: reservationId, asset_codes: ["CG-000001"] },
      "checkout-missing-child-001",
    );
    expect(firstCheckout.status).toBe(201);
    const beforeSecondCheckout = await request(
      `/api/v1/reservations/${reservationId}/assets`,
    );
    expect(await beforeSecondCheckout.json()).toMatchObject({
      items: expect.arrayContaining([
        expect.objectContaining({
          asset_code: "CG-000001",
          checked_out_at: expect.any(String),
        }),
        expect.objectContaining({
          asset_code: "CG-000002",
          checked_out_at: null,
        }),
      ]),
    });

    const checkout = await jsonPost(
      "/api/v1/checkouts",
      { reservation_id: reservationId, asset_codes: ["CG-000002"] },
      "checkout-complete-0001",
    );
    expect(checkout.status).toBe(201);
    expect(
      database
        .prepare("SELECT status, location_id FROM assets WHERE id = ?")
        .get(parentId),
    ).toMatchObject({ status: "checked_out", location_id: null });

    const returnBody = {
      reservation_id: reservationId,
      inspections: [
        {
          asset_code: "CG-000001",
          condition_status: "good",
          operation_checked: true,
          location_id: 1,
        },
        {
          asset_code: "CG-000002",
          condition_status: "missing",
          operation_checked: false,
          notes: "ケース内に見当たらない",
        },
      ],
    };
    const partial = await jsonPost(
      "/api/v1/returns",
      returnBody,
      "return-partial-000001",
    );
    expect(partial.status).toBe(201);
    expect(await partial.json()).toMatchObject({
      remaining_asset_count: 1,
      status: "checked_out",
      missing_asset_codes: ["CG-000002"],
    });
    const retry = await jsonPost(
      "/api/v1/returns",
      returnBody,
      "return-partial-000001",
    );
    expect(retry.status).toBe(201);
    expect(
      database
        .prepare("SELECT COUNT(*) AS count FROM return_inspections")
        .get(),
    ).toMatchObject({ count: 2 });

    const complete = await jsonPost(
      "/api/v1/returns",
      {
        reservation_id: reservationId,
        inspections: [
          {
            asset_code: "CG-000002",
            condition_status: "damaged",
            operation_checked: true,
            location_id: 1,
            notes: "端子破損",
          },
        ],
      },
      "return-complete-00001",
    );
    expect(await complete.json()).toMatchObject({
      remaining_asset_count: 0,
      status: "returned",
    });
    expect(
      database.prepare("SELECT status FROM assets WHERE id = ?").get(childId),
    ).toMatchObject({ status: "damaged" });
  });
});

describe("棚卸", () => {
  it("5判定、差異解消、確定後の変更拒否を扱う", async () => {
    addAsset("CG-000001", "カメラA");
    addAsset("CG-000002", "レンズA");
    addAsset("CG-000003", "別倉庫の三脚", 2);
    const started = await jsonPost("/api/v1/stocktakes", {
      location_id: 1,
      baseline_at: "2026-08-10T00:00:00.000Z",
    });
    expect(started.status).toBe(201);
    const stocktakeId = Number(((await started.json()) as { id: number }).id);
    const confirmed = await jsonPost(
      `/api/v1/stocktakes/${stocktakeId}/scans`,
      { asset_code: "CG-000001" },
    );
    expect(await confirmed.json()).toMatchObject({ result_type: "confirmed" });
    const duplicate = await jsonPost(
      `/api/v1/stocktakes/${stocktakeId}/scans`,
      { asset_code: "CG-000001" },
    );
    expect(await duplicate.json()).toMatchObject({ result_type: "duplicate" });
    const misplaced = await jsonPost(
      `/api/v1/stocktakes/${stocktakeId}/scans`,
      { asset_code: "CG-000003" },
    );
    expect(await misplaced.json()).toMatchObject({
      result_type: "unexpected_location",
    });
    const unknown = await jsonPost(`/api/v1/stocktakes/${stocktakeId}/scans`, {
      asset_code: "UNKNOWN-QR",
    });
    expect(await unknown.json()).toMatchObject({ result_type: "unregistered" });

    const firstComplete = await jsonPost(
      `/api/v1/stocktakes/${stocktakeId}/complete`,
      {},
      "stocktake-complete-001",
    );
    expect(firstComplete.status).toBe(409);
    expect(await firstComplete.json()).toMatchObject({
      error: { code: "UNRESOLVED_DISCREPANCIES" },
    });
    const detail = await request(`/api/v1/stocktakes/${stocktakeId}`);
    const detailBody = (await detail.json()) as {
      expected_assets: Array<{ asset_code: string; result: string }>;
      discrepancies: Array<{ id: number }>;
    };
    expect(detailBody.expected_assets).toContainEqual(
      expect.objectContaining({
        asset_code: "CG-000002",
        result: "unconfirmed",
      }),
    );
    for (const discrepancy of detailBody.discrepancies) {
      const resolved = await jsonPost(
        `/api/v1/stocktakes/${stocktakeId}/discrepancies/${discrepancy.id}/resolve`,
        { resolution: "現場確認済み" },
      );
      expect(resolved.status).toBe(200);
    }
    const completed = await jsonPost(
      `/api/v1/stocktakes/${stocktakeId}/complete`,
      {},
      "stocktake-complete-002",
    );
    expect(await completed.json()).toMatchObject({ status: "completed" });
    const afterComplete = await jsonPost(
      `/api/v1/stocktakes/${stocktakeId}/scans`,
      { asset_code: "CG-000002" },
    );
    expect(afterComplete.status).toBe(409);
    expect(await afterComplete.json()).toMatchObject({
      error: { code: "STOCKTAKE_FINALIZED" },
    });
  });
});
