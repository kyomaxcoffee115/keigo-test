import { randomBytes } from "node:crypto";

import { hashPassword } from "./auth.js";
import { openDatabase } from "./database.js";

const database = openDatabase();
const temporaryPassword = randomBytes(18).toString("base64url");
const newUsers = [
  ["lighting.cinegu", "白石 照明", "asset_manager"],
  ["sound.cinegu", "音羽 録音", "asset_manager"],
  ["producer.cinegu", "高城 制作", "user"],
  ["osaka.camera", "難波 撮影", "user"],
  ["rental.cinegu", "有明 貸出", "asset_manager"],
] as const;

const preparedUsers = await Promise.all(
  newUsers.map(async ([userId, displayName, role]) => ({
    userId,
    displayName,
    role,
    ...(await hashPassword(temporaryPassword)),
  })),
);

const idFor = (table: string, column: string, value: string) =>
  Number(
    (
      database
        .prepare(`SELECT id FROM ${table} WHERE ${column} = ?`)
        .get(value) as { id: number }
    ).id,
  );

const organization = (
  code: string,
  name: string,
  unitType: "division" | "department" | "team",
  parentId: number | null = null,
) => {
  const existing = database
    .prepare(
      "SELECT id, department_code FROM departments WHERE (department_code = ? OR name = ?) AND archived_at IS NULL ORDER BY department_code = ? DESC LIMIT 1",
    )
    .get(code, name, code) as
    | { id: number; department_code: string | null }
    | undefined;
  if (existing) {
    database
      .prepare(
        "UPDATE departments SET unit_type = ?, parent_id = COALESCE(parent_id, ?) WHERE id = ?",
      )
      .run(unitType, parentId, existing.id);
    return existing.id;
  }
  return Number(
    database
      .prepare(
        "INSERT INTO departments (department_code, name, unit_type, parent_id) VALUES (?, ?, ?, ?)",
      )
      .run(code, name, unitType, parentId).lastInsertRowid,
  );
};

const category = (name: string, displayOrder: number) => {
  const existing = database
    .prepare("SELECT id FROM categories WHERE name = ? COLLATE NOCASE")
    .get(name) as { id: number } | undefined;
  return (
    existing?.id ??
    Number(
      database
        .prepare("INSERT INTO categories (name, display_order) VALUES (?, ?)")
        .run(name, displayOrder).lastInsertRowid,
    )
  );
};

const asset = (
  name: string,
  manufacturer: string,
  modelNumber: string,
  locationId: number,
  categoryId: number,
  amount: number,
) => {
  const existing = database
    .prepare(
      "SELECT id FROM assets WHERE name = ? AND manufacturer = ? AND model_number = ? AND archived_at IS NULL",
    )
    .get(name, manufacturer, modelNumber) as { id: number } | undefined;
  if (existing) return existing.id;
  const result = database
    .prepare(
      "INSERT INTO assets (asset_code, name, short_name, manufacturer, model_number, location_id, category_id, category_source, purchase_amount, acquired_on) VALUES ('PENDING', ?, ?, ?, ?, ?, ?, 'manual', ?, '2026-04-01')",
    )
    .run(
      name,
      name.slice(0, 20),
      manufacturer,
      modelNumber,
      locationId,
      categoryId,
      amount,
    );
  const id = Number(result.lastInsertRowid);
  database
    .prepare("UPDATE assets SET asset_code = ? WHERE id = ?")
    .run(`CG-${String(id).padStart(6, "0")}`, id);
  return id;
};

const membership = (
  userId: number,
  departmentIds: number[],
  primaryDepartmentId: number,
) => {
  database
    .prepare("DELETE FROM user_departments WHERE user_id = ?")
    .run(userId);
  const insert = database.prepare(
    "INSERT INTO user_departments (user_id, department_id, is_primary) VALUES (?, ?, ?)",
  );
  for (const departmentId of departmentIds)
    insert.run(
      userId,
      departmentId,
      departmentId === primaryDepartmentId ? 1 : 0,
    );
};

let createdUserIds: string[] = [];
database.exec("BEGIN IMMEDIATE");
try {
  for (const user of preparedUsers) {
    if (
      database
        .prepare("SELECT 1 FROM users WHERE user_id = ? COLLATE NOCASE")
        .get(user.userId)
    )
      continue;
    const result = database
      .prepare(
        "INSERT INTO users (tenant_id,user_id,display_name,password_hash,password_salt) SELECT id,?,?,?,? FROM tenants WHERE tenant_code='cinegu'",
      )
      .run(user.userId, user.displayName, user.hash, user.salt);
    database
      .prepare(
        "INSERT INTO user_roles (tenant_id,user_id,role_code) SELECT tenant_id,id,? FROM users WHERE id=?",
      )
      .run(user.role, result.lastInsertRowid);
    createdUserIds.push(user.userId);
  }

  const corporateDivision = organization(
    "CORPORATE",
    "コーポレート本部",
    "division",
  );
  const productionDivision = organization(
    "PRODUCTION",
    "映像制作本部",
    "division",
  );
  const technologyDepartment = organization(
    "TECH",
    "撮影技術部",
    "department",
    productionDivision,
  );
  const cameraTeam = organization(
    "TECH_CAMERA",
    "カメラチーム",
    "team",
    technologyDepartment,
  );
  const lightingTeam = organization(
    "TECH_LIGHTING",
    "照明チーム",
    "team",
    technologyDepartment,
  );
  const soundTeam = organization(
    "TECH_SOUND",
    "録音チーム",
    "team",
    technologyDepartment,
  );
  const productionDepartment = organization(
    "PRODUCTION_MGMT",
    "制作部",
    "department",
    productionDivision,
  );
  const procurementTeam = organization(
    "CORP_PROCUREMENT",
    "購買チーム",
    "team",
    corporateDivision,
  );
  const osakaDivision = organization("OSAKA_ORG", "関西制作本部", "division");
  const osakaCameraTeam = organization(
    "OSAKA_CAMERA",
    "関西カメラチーム",
    "team",
    osakaDivision,
  );

  membership(
    idFor("users", "user_id", "admin.cinegu"),
    [corporateDivision],
    corporateDivision,
  );
  membership(
    idFor("users", "user_id", "audit.cinegu"),
    [corporateDivision],
    corporateDivision,
  );
  membership(
    idFor("users", "user_id", "buyer.cinegu"),
    [procurementTeam],
    procurementTeam,
  );
  membership(
    idFor("users", "user_id", "manager.cinegu"),
    [cameraTeam, lightingTeam],
    cameraTeam,
  );
  membership(
    idFor("users", "user_id", "operator.cinegu"),
    [cameraTeam, productionDepartment],
    cameraTeam,
  );
  membership(
    idFor("users", "user_id", "lighting.cinegu"),
    [lightingTeam],
    lightingTeam,
  );
  membership(idFor("users", "user_id", "sound.cinegu"), [soundTeam], soundTeam);
  membership(
    idFor("users", "user_id", "producer.cinegu"),
    [productionDepartment, cameraTeam],
    productionDepartment,
  );
  membership(
    idFor("users", "user_id", "osaka.camera"),
    [osakaCameraTeam],
    osakaCameraTeam,
  );
  membership(
    idFor("users", "user_id", "rental.cinegu"),
    [technologyDepartment],
    technologyDepartment,
  );

  const cameraCategory = category("カメラ", 10);
  const accessoryCategory = category("アクセサリー", 30);
  const lightingCategory = category("照明", 40);
  const audioCategory = category("音声", 50);
  const gripCategory = category("特機・グリップ", 60);
  const shelfA = idFor("locations", "location_code", "TOKYO-WH-A");
  const prepRoom = idFor("locations", "location_code", "TOKYO-PREP");
  const osaka = idFor("locations", "location_code", "OSAKA");
  const managerId = idFor("users", "user_id", "manager.cinegu");
  const lightingManagerId = idFor("users", "user_id", "lighting.cinegu");
  const soundManagerId = idFor("users", "user_id", "sound.cinegu");

  const sonyCamera = asset(
    "Cinema Line FX6",
    "Sony",
    "ILME-FX6V",
    prepRoom,
    cameraCategory,
    880_000,
  );
  const sonyMonitor = asset(
    "FX6 ビューファインダー",
    "Sony",
    "FX6-VF",
    prepRoom,
    accessoryCategory,
    65_000,
  );
  const ledLight = asset(
    "SkyPanel X21",
    "ARRI",
    "L0.0049706",
    shelfA,
    lightingCategory,
    1_280_000,
  );
  const ledPower = asset(
    "SkyPanel X21 電源ユニット",
    "ARRI",
    "PSU-X21",
    shelfA,
    accessoryCategory,
    180_000,
  );
  const soundRecorder = asset(
    "833 Portable Compact Mixer-Recorder",
    "Sound Devices",
    "833",
    shelfA,
    audioCategory,
    980_000,
  );
  const boomMic = asset(
    "MKH 8060",
    "Sennheiser",
    "MKH8060",
    shelfA,
    audioCategory,
    210_000,
  );
  const wirelessA = asset(
    "ワイヤレスマイク Aセット",
    "Wisycom",
    "MCR54",
    shelfA,
    audioCategory,
    640_000,
  );
  const tripod = asset(
    "Video 20 S2 三脚",
    "Sachtler",
    "Video20S2",
    osaka,
    gripCategory,
    1_100_000,
  );
  const gimbal = asset(
    "DJI Ronin 2",
    "DJI",
    "RONIN2",
    shelfA,
    gripCategory,
    920_000,
  );
  const gimbalRing = asset(
    "Ronin 2 Ready Rig",
    "DJI",
    "R2-RING",
    shelfA,
    accessoryCategory,
    120_000,
  );
  asset(
    "CFexpress Type B 1TB",
    "Angelbird",
    "AVP1T0CFXBSE",
    shelfA,
    accessoryCategory,
    98_000,
  );
  asset(
    "Vマウントバッテリー 150Wh",
    "IDX",
    "DUO-C150",
    osaka,
    accessoryCategory,
    72_000,
  );

  const addRelation = database.prepare(
    "INSERT OR IGNORE INTO asset_relations (parent_asset_id, child_asset_id, created_by_user_id) VALUES (?, ?, ?)",
  );
  addRelation.run(sonyCamera, sonyMonitor, managerId);
  addRelation.run(ledLight, ledPower, lightingManagerId);
  addRelation.run(soundRecorder, boomMic, soundManagerId);
  addRelation.run(soundRecorder, wirelessA, soundManagerId);
  addRelation.run(gimbal, gimbalRing, managerId);

  const project = (
    code: string,
    name: string,
    location: string,
    startsAt: string,
    endsAt: string,
    ownerUserId: number,
  ) => {
    const existing = database
      .prepare("SELECT id FROM projects WHERE project_code = ?")
      .get(code) as { id: number } | undefined;
    return (
      existing?.id ??
      Number(
        database
          .prepare(
            "INSERT INTO projects (project_code, name, shooting_location, starts_at, ends_at, owner_user_id) VALUES (?, ?, ?, ?, ?, ?)",
          )
          .run(code, name, location, startsAt, endsAt, ownerUserId)
          .lastInsertRowid,
      )
    );
  };
  const reservation = (
    projectId: number,
    requesterId: number,
    destination: string,
    startsAt: string,
    endsAt: string,
    assetIds: number[],
  ) => {
    const existing = database
      .prepare(
        "SELECT id FROM reservations WHERE project_id = ? AND destination = ? AND starts_at = ?",
      )
      .get(projectId, destination, startsAt) as { id: number } | undefined;
    if (existing) return existing.id;
    const result = database
      .prepare(
        "INSERT INTO reservations (project_id, requester_user_id, destination, starts_at, ends_at, status) VALUES (?, ?, ?, ?, ?, 'reserved')",
      )
      .run(projectId, requesterId, destination, startsAt, endsAt);
    const reservationId = Number(result.lastInsertRowid);
    const addAsset = database.prepare(
      "INSERT INTO reservation_assets (reservation_id, asset_id) VALUES (?, ?)",
    );
    for (const assetId of assetIds) addAsset.run(reservationId, assetId);
    return reservationId;
  };
  const producerId = idFor("users", "user_id", "producer.cinegu");
  const osakaOperatorId = idFor("users", "user_id", "osaka.camera");
  const interviewProject = project(
    "PJ-2026-0002",
    "経営者インタビュー",
    "丸の内スタジオ",
    "2026-08-25T01:00:00.000Z",
    "2026-08-25T10:00:00.000Z",
    producerId,
  );
  reservation(
    interviewProject,
    producerId,
    "丸の内スタジオ",
    "2026-08-25T00:00:00.000Z",
    "2026-08-26T03:00:00.000Z",
    [sonyCamera, sonyMonitor, soundRecorder, boomMic, wirelessA],
  );
  const osakaProject = project(
    "PJ-2026-0003",
    "関西観光キャンペーン",
    "神戸・大阪",
    "2026-09-03T00:00:00.000Z",
    "2026-09-06T09:00:00.000Z",
    osakaOperatorId,
  );
  reservation(
    osakaProject,
    osakaOperatorId,
    "神戸・大阪ロケ",
    "2026-09-02T05:00:00.000Z",
    "2026-09-07T03:00:00.000Z",
    [tripod, gimbal, gimbalRing],
  );

  database
    .prepare(
      "UPDATE budgets SET comparison_group = 'CAMERA_RENEWAL', cost_category = '機材更新', parameters_json = '{\"region\":\"東京\",\"priority\":\"high\"}' WHERE fiscal_year = 2026 AND name = 'カメラ更新予算'",
    )
    .run();
  const addBudget = database.prepare(
    `INSERT INTO budgets (fiscal_year, department_id, name, amount, starts_on, ends_on, comparison_group, cost_category, parameters_json)
     SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?
     WHERE NOT EXISTS (SELECT 1 FROM budgets WHERE fiscal_year = ? AND department_id = ? AND name = ?)`,
  );
  const budgetValues = [
    [
      2024,
      technologyDepartment,
      "カメラ更新予算",
      8_500_000,
      "2024-04-01",
      "2025-03-31",
      "CAMERA_RENEWAL",
      "機材更新",
      '{"region":"東京","priority":"standard"}',
    ],
    [
      2025,
      technologyDepartment,
      "カメラ更新予算",
      10_000_000,
      "2025-04-01",
      "2026-03-31",
      "CAMERA_RENEWAL",
      "機材更新",
      '{"region":"東京","priority":"high"}',
    ],
    [
      2026,
      lightingTeam,
      "照明更新予算",
      6_000_000,
      "2026-04-01",
      "2027-03-31",
      "LIGHTING_RENEWAL",
      "機材更新",
      '{"region":"東京","priority":"standard"}',
    ],
  ] as const;
  for (const values of budgetValues)
    addBudget.run(...values, values[0], values[1], values[2]);

  database
    .prepare(
      "INSERT INTO audit_logs (actor_user_id, action, target_type, target_id, reason) VALUES (?, 'seed_enterprise_additions', 'system', 'enterprise-demo', '既存データを保持して大企業向けデモデータを追加')",
    )
    .run(idFor("users", "user_id", "admin.cinegu"));
  database.exec("COMMIT");
} catch (error) {
  database.exec("ROLLBACK");
  database.close();
  throw error;
}

const counts = Object.fromEntries(
  ["users", "departments", "assets", "projects", "reservations", "budgets"].map(
    (table) => [
      table,
      Number(
        (
          database.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as {
            count: number;
          }
        ).count,
      ),
    ],
  ),
);
database.close();

console.log("大企業向けデモデータの追加投入が完了しました。", counts);
if (createdUserIds.length > 0) {
  console.log(`新規デモユーザー: ${createdUserIds.join(", ")}`);
  console.log(`新規デモユーザー共通の一時パスワード: ${temporaryPassword}`);
  console.log(
    "このパスワードは今だけ表示されます。初回ログイン後に変更してください。",
  );
} else {
  console.log(
    "新規ユーザーはありません。既存ユーザーのパスワードは変更していません。",
  );
}
