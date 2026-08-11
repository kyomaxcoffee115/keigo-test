import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createApp, frontendOrigins } from "./app.js";
import { createHash } from "node:crypto";
import { hashPassword, verifyPassword } from "./auth.js";
import { openDatabase, type AppDatabase } from "./database.js";

let database: AppDatabase;
let cookie: string;

beforeEach(async () => {
  database = openDatabase(":memory:");
  const { hash, salt } = await hashPassword("long-enough-password");
  const user = database
    .prepare(
      "INSERT INTO users (tenant_id,user_id, display_name, password_hash, password_salt) VALUES (1,?, ?, ?, ?)",
    )
    .run("manager", "機材管理者", hash, salt);
  database
    .prepare(
      "INSERT INTO user_roles (tenant_id,user_id,role_code) VALUES (1,?,'admin')",
    )
    .run(user.lastInsertRowid);
  const location = database
    .prepare(
      "INSERT INTO locations (tenant_id,location_code, name, location_type) VALUES (1,'TOKYO-01', '東京倉庫', 'warehouse')",
    )
    .run();
  const token = createHash("sha256").update("test-session").digest("hex");
  database
    .prepare(
      "INSERT INTO sessions (tenant_id,token_hash, user_id, expires_at) VALUES (1,?, ?, ?)",
    )
    .run(token, user.lastInsertRowid, "2099-01-01T00:00:00.000Z");
  cookie = "cinegu_session=test-session";
  expect(location.lastInsertRowid).toBe(1);
});

afterEach(() => database.close());

const request = (path: string, init?: RequestInit) => {
  const headers = new Headers(init?.headers);
  headers.set("Cookie", cookie);
  return createApp(database).request(path, { ...init, headers });
};

describe("assets API", () => {
  it("開発時はlocalhostと127.0.0.1の両方を許可する", () => {
    expect(frontendOrigins()).toEqual([
      "http://localhost:5173",
      "http://127.0.0.1:5173",
    ]);
  });
  it("本人が表示名を変更しロール変更希望を申請できる", async () => {
    const profile = await request("/api/v1/auth/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ display_name: "新しい表示名" }),
    });
    expect(profile.status).toBe(200);
    expect(await profile.json()).toMatchObject({
      user: {
        display_name: "新しい表示名",
        permissions: expect.arrayContaining(["users.manage"]),
        departments: [],
      },
    });
    const accessRequest = await request("/api/v1/auth/access-requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        request_type: "role",
        requested_value: "asset_manager",
        reason: "撮影機材の管理を担当するため",
      }),
    });
    expect(accessRequest.status).toBe(201);
    expect(await accessRequest.json()).toMatchObject({ status: "pending" });
  });

  it("本人確認後にパスワードを変更し全セッションを失効する", async () => {
    const incorrect = await request("/api/v1/auth/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        current_password: "incorrect-password",
        new_password: "new-long-enough-password",
      }),
    });
    expect(incorrect.status).toBe(401);
    const changed = await request("/api/v1/auth/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        current_password: "long-enough-password",
        new_password: "new-long-enough-password",
      }),
    });
    expect(changed.status).toBe(204);
    const credentials = database
      .prepare(
        "SELECT password_hash, password_salt FROM users WHERE user_id = 'manager'",
      )
      .get() as { password_hash: string; password_salt: string };
    expect(
      await verifyPassword(
        "new-long-enough-password",
        credentials.password_salt,
        credentials.password_hash,
      ),
    ).toBe(true);
    expect(
      database
        .prepare(
          "SELECT COUNT(*) AS count FROM sessions WHERE revoked_at IS NULL",
        )
        .get(),
    ).toMatchObject({ count: 0 });
  });

  it("案件コードを撮影開始日の年度単位で自動発行する", async () => {
    const first = await request("/api/v1/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "年度末撮影",
        shooting_location: "東京",
        starts_at: "2027-03-10T00:00:00.000Z",
        ends_at: "2027-03-11T00:00:00.000Z",
      }),
    });
    expect(first.status).toBe(201);
    expect(await first.json()).toMatchObject({ project_code: "PJ-2026-0001" });
    const second = await request("/api/v1/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "新年度撮影",
        shooting_location: "大阪",
        starts_at: "2027-04-10T00:00:00.000Z",
        ends_at: "2027-04-11T00:00:00.000Z",
      }),
    });
    expect(second.status).toBe(201);
    expect(await second.json()).toMatchObject({ project_code: "PJ-2027-0001" });
  });
  it("カテゴリ絞り込みと許可済みの並び順で機材を一覧できる", async () => {
    const cameraCategory = database
      .prepare(
        "INSERT INTO categories (tenant_id,name, display_order) VALUES (1,'カメラ', 10)",
      )
      .run();
    const lensCategory = database
      .prepare(
        "INSERT INTO categories (tenant_id,name, display_order) VALUES (1,'レンズ', 20)",
      )
      .run();
    database
      .prepare(
        "INSERT INTO assets (tenant_id,asset_code, name, manufacturer, model_number, category_id, location_id) VALUES (1,'CG-000010', 'Zulu Camera', 'CINEGU', 'Z1', ?, 1), (1,'CG-000011', 'Alpha Lens', 'CINEGU', 'A1', ?, 1)",
      )
      .run(cameraCategory.lastInsertRowid, lensCategory.lastInsertRowid);
    const filtered = await request(
      `/api/v1/assets?category_id=${cameraCategory.lastInsertRowid}&sort=name_desc&page_size=12`,
    );
    expect(filtered.status).toBe(200);
    expect(await filtered.json()).toMatchObject({
      total: 1,
      page_size: 12,
      items: [
        {
          asset_code: "CG-000010",
          category_name: "カメラ",
        },
      ],
    });
    const invalidSort = await request("/api/v1/assets?sort=arbitrary_sql");
    expect(invalidSort.status).toBe(400);
  });
  it("親子関係の循環を拒否する", async () => {
    const parent = database
      .prepare(
        "INSERT INTO assets (tenant_id,asset_code, name, manufacturer, model_number, location_id) VALUES (1,'CG-000001', 'カメラ', 'ARRI', 'ALEXA', 1)",
      )
      .run();
    const child = database
      .prepare(
        "INSERT INTO assets (tenant_id,asset_code, name, manufacturer, model_number, location_id) VALUES (1,'CG-000002', 'バッテリー', 'Bebob', 'V290', 1)",
      )
      .run();
    const relation = await request("/api/v1/asset-relations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        parent_asset_id: Number(parent.lastInsertRowid),
        child_asset_id: Number(child.lastInsertRowid),
      }),
    });
    expect(relation.status).toBe(201);
    const cycle = await request("/api/v1/asset-relations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        parent_asset_id: Number(child.lastInsertRowid),
        child_asset_id: Number(parent.lastInsertRowid),
      }),
    });
    expect(cycle.status).toBe(409);
    expect(await cycle.json()).toMatchObject({
      error: { code: "ASSET_RELATION_CYCLE" },
    });
  });

  it("親子機材を含む予約期間の重複を拒否する", async () => {
    const project = database
      .prepare(
        "INSERT INTO projects (tenant_id,project_code, name, starts_at, ends_at) VALUES (1,'PJ-1', '撮影案件', '2026-08-01T00:00:00.000Z', '2026-08-10T00:00:00.000Z')",
      )
      .run();
    const parent = database
      .prepare(
        "INSERT INTO assets (tenant_id,asset_code, name, manufacturer, model_number, location_id) VALUES (1,'CG-000001', 'カメラ', 'ARRI', 'ALEXA', 1)",
      )
      .run();
    const child = database
      .prepare(
        "INSERT INTO assets (tenant_id,asset_code, name, manufacturer, model_number, location_id) VALUES (1,'CG-000002', 'バッテリー', 'Bebob', 'V290', 1)",
      )
      .run();
    database
      .prepare(
        "INSERT INTO asset_relations (tenant_id,parent_asset_id,child_asset_id) VALUES (1,?,?)",
      )
      .run(parent.lastInsertRowid, child.lastInsertRowid);
    const first = await request("/api/v1/reservations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        project_id: Number(project.lastInsertRowid),
        destination: "東京ロケ",
        starts_at: "2026-08-02T00:00:00.000Z",
        ends_at: "2026-08-04T00:00:00.000Z",
        asset_ids: [Number(parent.lastInsertRowid)],
      }),
    });
    expect(first.status).toBe(201);
    const conflict = await request("/api/v1/reservations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        project_id: Number(project.lastInsertRowid),
        destination: "東京ロケ",
        starts_at: "2026-08-03T00:00:00.000Z",
        ends_at: "2026-08-05T00:00:00.000Z",
        asset_ids: [Number(child.lastInsertRowid)],
      }),
    });
    expect(conflict.status).toBe(409);
    expect(await conflict.json()).toMatchObject({
      error: { code: "RESERVATION_CONFLICT" },
    });
  });

  it("予約者が開始前の予約を理由付きで取り消す", async () => {
    const userId = Number(
      (
        database
          .prepare("SELECT id FROM users WHERE user_id = 'manager'")
          .get() as { id: number }
      ).id,
    );
    const project = database
      .prepare(
        "INSERT INTO projects (tenant_id,project_code, name, starts_at, ends_at) VALUES (1,'PJ-CANCEL', '取消案件', '2099-09-01T00:00:00.000Z', '2099-09-10T00:00:00.000Z')",
      )
      .run();
    const reservation = database
      .prepare(
        "INSERT INTO reservations (tenant_id,project_id,requester_user_id,destination,starts_at,ends_at,status) VALUES (1,?,?,'未来のロケ','2099-09-02T00:00:00.000Z','2099-09-04T00:00:00.000Z','reserved')",
      )
      .run(project.lastInsertRowid, userId);
    const cancelled = await request(
      `/api/v1/reservations/${reservation.lastInsertRowid}/cancel`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version: 1, reason: "案件中止" }),
      },
    );
    expect(cancelled.status).toBe(200);
    expect(await cancelled.json()).toMatchObject({
      status: "cancelled",
      version: 2,
    });
    expect(
      database
        .prepare(
          "SELECT action, reason FROM audit_logs WHERE target_type = 'reservation' AND target_id = ? ORDER BY id DESC LIMIT 1",
        )
        .get(String(reservation.lastInsertRowid)),
    ).toMatchObject({ action: "cancel_reservation", reason: "案件中止" });
  });

  it("管理者が業務ロール付きユーザーを作成する", async () => {
    const response = await request("/api/v1/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        user_id: "new.operator",
        display_name: "新規撮影者",
        password: "long-enough-password",
        role: "user",
      }),
    });
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      user_id: "new.operator",
      roles: ["user"],
    });
    const multipleRoles = await request("/api/v1/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        user_id: "invalid.operator",
        display_name: "不正ロール",
        password: "long-enough-password",
        roles: ["user", "auditor"],
      }),
    });
    expect(multipleRoles.status).toBe(400);
  });

  it("監査ログを実行者・操作・日時で絞り込める", async () => {
    const managerId = Number(
      (
        database
          .prepare("SELECT id FROM users WHERE user_id = 'manager'")
          .get() as { id: number }
      ).id,
    );
    database
      .prepare(
        "INSERT INTO audit_logs (tenant_id,actor_user_id,action,target_type,created_at) VALUES (1,?,'create_asset','asset','2026-08-01T00:00:00.000Z'),(1,?,'archive_asset','asset','2026-08-02T00:00:00.000Z')",
      )
      .run(managerId, managerId);
    const filtered = await request(
      `/api/v1/reports/audit-logs?actor_user_id=${managerId}&action=create_asset&from=2026-08-01T00:00:00.000Z&to=2026-08-01T23:59:59.999Z`,
    );
    expect(filtered.status).toBe(200);
    expect(await filtered.json()).toMatchObject({
      total: 1,
      items: [
        expect.objectContaining({
          action: "create_asset",
          actor_user_id: managerId,
        }),
      ],
    });
  });

  it("管理者が別ユーザーを停止し、その有効セッションを失効する", async () => {
    const operator = database
      .prepare(
        "INSERT INTO users (tenant_id,user_id,display_name,password_hash,password_salt) VALUES (1,'operator','撮影担当','unused','unused')",
      )
      .run();
    database
      .prepare(
        "INSERT INTO user_roles (tenant_id,user_id,role_code) VALUES (1,?,'user')",
      )
      .run(operator.lastInsertRowid);
    database
      .prepare(
        "INSERT INTO sessions (tenant_id,token_hash,user_id,expires_at) VALUES (1,'operator-token',?,'2099-01-01T00:00:00.000Z')",
      )
      .run(operator.lastInsertRowid);
    const response = await request(
      `/api/v1/admin/users/${operator.lastInsertRowid}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "suspended" }),
      },
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      status: "suspended",
      revoked_sessions: 1,
    });
    expect(
      database
        .prepare("SELECT status FROM users WHERE id = ?")
        .get(operator.lastInsertRowid),
    ).toMatchObject({ status: "suspended" });
  });

  it("ログイン中の利用者は自分の直近予約だけを取得できる", async () => {
    const userId = Number(
      (
        database
          .prepare("SELECT id FROM users WHERE user_id = 'manager'")
          .get() as { id: number }
      ).id,
    );
    const project = database
      .prepare(
        "INSERT INTO projects (tenant_id,project_code, name, starts_at, ends_at) VALUES (1,'PJ-OFFLINE', 'オフライン確認案件', '2099-01-01T00:00:00.000Z', '2099-01-03T00:00:00.000Z')",
      )
      .run();
    database
      .prepare(
        "INSERT INTO reservations (tenant_id,project_id,requester_user_id,destination,starts_at,ends_at,status) VALUES (1,?,?,'東京ロケ','2099-01-01T00:00:00.000Z','2099-01-02T00:00:00.000Z','reserved')",
      )
      .run(project.lastInsertRowid, userId);
    const response = await request("/api/v1/my-reservations");
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      items: [{ project_code: "PJ-OFFLINE", destination: "東京ロケ" }],
    });
  });

  it("利用者は自分の機材検索条件を保存して削除できる", async () => {
    const created = await request("/api/v1/saved-searches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "修理中機材",
        filters: { query: "ARRI", status: "maintenance" },
      }),
    });
    expect(created.status).toBe(201);
    const saved = (await created.json()) as { id: number };
    const listed = await request("/api/v1/saved-searches");
    expect(await listed.json()).toMatchObject({
      items: [{ id: saved.id, name: "修理中機材" }],
    });
    const removed = await request(`/api/v1/saved-searches/${saved.id}`, {
      method: "DELETE",
    });
    expect(removed.status).toBe(204);
  });

  it("機材IDを発行し、数量なしで個体を登録する", async () => {
    const response = await request("/api/v1/assets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "ALEXA Mini LF",
        manufacturer: "ARRI",
        model_number: "ALEXA Mini LF",
        location_id: 1,
      }),
    });
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      asset_code: "CG-000001",
      status: "available",
      location_id: 1,
    });
    expect(
      database
        .prepare(
          "SELECT COUNT(*) count FROM pragma_table_info('assets') WHERE name LIKE '%quantity%'",
        )
        .get(),
    ).toMatchObject({ count: 0 });
  });

  it("機材編集で変更理由と楽観ロックを適用する", async () => {
    const asset = database
      .prepare(
        "INSERT INTO assets (tenant_id,asset_code, name, manufacturer, model_number, location_id, notes) VALUES (1,'CG-000010', '編集前', 'ARRI', 'OLD', 1, '旧備考')",
      )
      .run();
    const body = {
      name: "編集後",
      manufacturer: "ARRI",
      model_number: "NEW",
      serial_number: "SERIAL-10",
      location_id: 1,
      short_name: "編集機",
      notes: "新備考",
      version: 1,
      change_reason: "型番情報を訂正",
    };
    const updated = await request(`/api/v1/assets/${asset.lastInsertRowid}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    expect(updated.status).toBe(200);
    expect(await updated.json()).toMatchObject({
      name: "編集後",
      notes: "新備考",
      version: 2,
    });
    const stale = await request(`/api/v1/assets/${asset.lastInsertRowid}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    expect(stale.status).toBe(409);
    expect(await stale.json()).toMatchObject({
      error: { code: "VERSION_CONFLICT" },
    });
  });

  it("機材コード詳細とラベル印刷履歴を提供する", async () => {
    const asset = database
      .prepare(
        "INSERT INTO assets (tenant_id,asset_code, name, short_name, manufacturer, model_number, location_id) VALUES (1,'CG-000321', 'カメラ', 'ALEXA', 'ARRI', 'ALEXA 35', 1)",
      )
      .run();
    const detail = await request("/api/v1/assets/by-code/CG-000321");
    expect(detail.status).toBe(200);
    expect(await detail.json()).toMatchObject({
      asset_code: "CG-000321",
      name: "カメラ",
    });
    const preview = await request(
      `/api/v1/labels/preview?asset_ids=${asset.lastInsertRowid}`,
    );
    expect(await preview.json()).toMatchObject({
      items: [
        {
          asset_code: "CG-000321",
          qr_url: "http://localhost:5173/?asset=CG-000321",
        },
      ],
    });
    const printed = await request("/api/v1/labels/print", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ asset_ids: [Number(asset.lastInsertRowid)] }),
    });
    expect(printed.status).toBe(201);
    const logs = await request("/api/v1/label-print-logs");
    expect(await logs.json()).toMatchObject({
      total: 1,
      items: [{ asset_code: "CG-000321" }],
    });
  });

  it("恒久移動を冪等に記録する", async () => {
    const secondLocation = database
      .prepare(
        "INSERT INTO locations (tenant_id,location_code, name, location_type) VALUES (1,'TOKYO-02', '撮影準備室', 'room')",
      )
      .run();
    const asset = database
      .prepare(
        "INSERT INTO assets (tenant_id,asset_code, name, manufacturer, model_number, location_id) VALUES (1,'CG-000001', 'レンズ', 'ARRI', 'Signature Prime', 1)",
      )
      .run();
    const response = await request("/api/v1/movements", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": "test-idempotency-key-0001",
      },
      body: JSON.stringify({
        asset_ids: [Number(asset.lastInsertRowid)],
        location_id: Number(secondLocation.lastInsertRowid),
        reason: "テスト移動",
      }),
    });
    expect(response.status).toBe(201);
    const retry = await request("/api/v1/movements", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": "test-idempotency-key-0001",
      },
      body: JSON.stringify({
        asset_ids: [Number(asset.lastInsertRowid)],
        location_id: Number(secondLocation.lastInsertRowid),
        reason: "テスト移動",
      }),
    });
    expect(retry.status).toBe(201);
    expect(
      database.prepare("SELECT COUNT(*) count FROM asset_movements").get(),
    ).toMatchObject({ count: 1 });
  });
});
