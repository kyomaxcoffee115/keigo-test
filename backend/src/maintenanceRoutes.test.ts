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
      "INSERT INTO users (tenant_id,user_id, display_name, password_hash, password_salt) VALUES (1,'manager', '機材担当', 'unused', 'unused')",
    )
    .run();
  database
    .prepare(
      "INSERT INTO user_roles (tenant_id,user_id,role_code) VALUES (1,?,'asset_manager')",
    )
    .run(user.lastInsertRowid);
  const token = createHash("sha256")
    .update("maintenance-session")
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
  database
    .prepare(
      "INSERT INTO assets (tenant_id,asset_code, name, manufacturer, model_number, location_id, status) VALUES (1,'CG-000001', 'シネマレンズ', 'CINEGU', 'LENS-1', 1, 'available')",
    )
    .run();
  cookie = "cinegu_session=maintenance-session";
});

afterEach(() => database.close());

const api = (path: string, body?: unknown, key?: string) => {
  const headers = new Headers({ Cookie: cookie });
  if (body !== undefined) headers.set("Content-Type", "application/json");
  if (key) headers.set("Idempotency-Key", key);
  return createApp(database).request(path, {
    method: body === undefined ? "GET" : "POST",
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
};

describe("maintenance API", () => {
  it("修理搬出から完了・返却まで状態と履歴を個体に記録する", async () => {
    const opened = await api(
      "/api/v1/maintenance",
      {
        asset_id: 1,
        vendor_name: "CINEGUサービス",
        symptom: "フォーカスリングの抵抗異常",
        estimated_cost: 45_000,
      },
      "open-maintenance-01",
    );
    expect(opened.status).toBe(201);
    expect(await opened.json()).toMatchObject({ status: "in_progress" });
    expect(
      database
        .prepare("SELECT status, location_id FROM assets WHERE id = 1")
        .get(),
    ).toMatchObject({ status: "maintenance", location_id: null });

    const completed = await api(
      "/api/v1/maintenance/1/complete",
      {
        location_id: 1,
        resolution: "フォーカスユニットを交換し動作確認済み",
        actual_cost: 42_000,
        next_inspection_on: "2027-08-01",
      },
      "complete-maintenance",
    );
    expect(completed.status).toBe(200);
    expect(
      database
        .prepare(
          "SELECT status, location_id, next_inspection_on FROM assets WHERE id = 1",
        )
        .get(),
    ).toMatchObject({
      status: "available",
      location_id: 1,
      next_inspection_on: "2027-08-01",
    });
    expect(
      database
        .prepare(
          "SELECT COUNT(*) AS count FROM asset_movements WHERE movement_type LIKE 'maintenance_%'",
        )
        .get(),
    ).toMatchObject({ count: 2 });
  });

  it("紛失と発見を個体状態・移動履歴として記録する", async () => {
    const lost = await api(
      "/api/v1/incidents",
      {
        asset_id: 1,
        incident_type: "lost",
        description: "ロケ撤収時に所在確認できず",
        location_text: "横浜港ロケ",
      },
      "report-lost-asset1",
    );
    expect(lost.status).toBe(201);
    expect(
      database
        .prepare("SELECT status, location_id FROM assets WHERE id = 1")
        .get(),
    ).toMatchObject({ status: "lost", location_id: null });
    const found = await api(
      "/api/v1/incidents",
      {
        asset_id: 1,
        incident_type: "found",
        description: "倉庫の返却箱から発見",
        location_id: 1,
      },
      "report-found-asset",
    );
    expect(found.status).toBe(201);
    expect(
      database
        .prepare("SELECT status, location_id FROM assets WHERE id = 1")
        .get(),
    ).toMatchObject({ status: "available", location_id: 1 });
    expect(
      database.prepare("SELECT COUNT(*) AS count FROM incidents").get(),
    ).toMatchObject({ count: 2 });
  });
});
