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
  const token = createHash("sha256").update("operations-session").digest("hex");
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
      "INSERT INTO assets (tenant_id,asset_code, name, manufacturer, model_number, location_id, status, warranty_expires_on) VALUES (1,'CG-000001', 'ALEXA Mini', 'ARRI', 'Mini LF', 1, 'damaged', '2026-08-20')",
    )
    .run();
  database
    .prepare(
      "INSERT INTO notifications (tenant_id,user_id,notification_type,target_type,target_id,notification_date,message) VALUES (1,?,'maintenance_due','asset',1,'2026-08-10','点検期限が近づいています')",
    )
    .run(user.lastInsertRowid);
  cookie = "cinegu_session=operations-session";
});

afterEach(() => database.close());

const request = (path: string, init?: RequestInit) => {
  const headers = new Headers(init?.headers);
  headers.set("Cookie", cookie);
  return createApp(database).request(path, { ...init, headers });
};

describe("operations API", () => {
  it("ダッシュボード、通知既読、横断検索、CSV出力を提供する", async () => {
    const dashboard = await request("/api/v1/dashboard");
    expect(dashboard.status).toBe(200);
    expect(await dashboard.json()).toMatchObject({
      cards: { damaged_or_lost_assets: 1, unread_notifications: 1 },
    });

    const notifications = await request("/api/v1/notifications");
    const notification = (await notifications.json()) as {
      items: Array<{ id: number }>;
    };
    expect(notification.items).toHaveLength(1);
    const read = await request(
      `/api/v1/notifications/${notification.items[0]!.id}/read`,
      { method: "POST" },
    );
    expect(read.status).toBe(200);
    expect(
      database.prepare("SELECT read_at FROM notifications WHERE id = 1").get(),
    ).toMatchObject({ read_at: expect.any(String) });

    const search = await request("/api/v1/search?q=ALEXA");
    expect(search.status).toBe(200);
    expect(await search.json()).toMatchObject({
      assets: [{ asset_code: "CG-000001" }],
    });

    const csv = await request("/api/v1/reports/assets.csv");
    expect(csv.status).toBe(200);
    expect(csv.headers.get("Content-Type")).toContain("text/csv");
    expect(await csv.text()).toContain("CG-000001");

    const maintenanceReport = await request(
      "/api/v1/reports/maintenance-costs",
    );
    expect(maintenanceReport.status).toBe(200);
    const stocktakeReport = await request("/api/v1/reports/stocktakes");
    expect(stocktakeReport.status).toBe(200);
  });
});
