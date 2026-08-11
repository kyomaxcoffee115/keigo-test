import { randomBytes } from "node:crypto";

import { hashPassword } from "./auth.js";
import { openDatabase } from "./database.js";

const database = openDatabase();
const temporaryPassword = randomBytes(18).toString("base64url");

const createUser = async (
  userId: string,
  displayName: string,
  role: string,
) => {
  const { hash, salt } = await hashPassword(temporaryPassword);
  const result = database
    .prepare(
      "INSERT INTO users (tenant_id,user_id,display_name,password_hash,password_salt) SELECT id,?,?,?,? FROM tenants WHERE tenant_code='cinegu'",
    )
    .run(userId, displayName, hash, salt);
  database
    .prepare(
      "INSERT INTO user_roles (tenant_id,user_id,role_code) SELECT tenant_id,id,? FROM users WHERE id=?",
    )
    .run(role, result.lastInsertRowid);
  return Number(result.lastInsertRowid);
};

const insertAsset = (
  name: string,
  manufacturer: string,
  model: string,
  locationId: number,
  categoryId: number | null,
  amount: number,
  status = "available",
) => {
  const result = database
    .prepare(
      "INSERT INTO assets (asset_code, name, short_name, manufacturer, model_number, location_id, category_id, category_source, purchase_amount, acquired_on, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .run(
      "PENDING",
      name,
      name.slice(0, 20),
      manufacturer,
      model,
      locationId,
      categoryId,
      categoryId ? "rule" : "unclassified",
      amount,
      "2026-04-01",
      status,
    );
  const id = Number(result.lastInsertRowid);
  database
    .prepare("UPDATE assets SET asset_code = ? WHERE id = ?")
    .run(`CG-${String(id).padStart(6, "0")}`, id);
  return id;
};

const insertOrganization = (
  code: string,
  name: string,
  unitType: "division" | "department" | "team",
  parentId: number | null = null,
) =>
  Number(
    database
      .prepare(
        "INSERT INTO departments (department_code, name, unit_type, parent_id) VALUES (?, ?, ?, ?)",
      )
      .run(code, name, unitType, parentId).lastInsertRowid,
  );

const userCount = (
  database.prepare("SELECT COUNT(*) AS count FROM users").get() as {
    count: number;
  }
).count;
if (userCount > 0) {
  database.close();
  throw new Error(
    "既存データがあるためシードを中止しました。空のDBでのみ実行できます。",
  );
}

try {
  database.exec("BEGIN IMMEDIATE");
  const adminId = await createUser("admin.cinegu", "綾瀬 管理", "admin");
  const managerId = await createUser(
    "manager.cinegu",
    "椎名 機材",
    "asset_manager",
  );
  const purchaserId = await createUser(
    "buyer.cinegu",
    "水野 購買",
    "purchaser_approver",
  );
  const operatorId = await createUser("operator.cinegu", "東雲 撮影", "user");
  const auditId = await createUser("audit.cinegu", "真壁 監査", "auditor");
  const lightingManagerId = await createUser(
    "lighting.cinegu",
    "白石 照明",
    "asset_manager",
  );
  const soundManagerId = await createUser(
    "sound.cinegu",
    "音羽 録音",
    "asset_manager",
  );
  const producerId = await createUser("producer.cinegu", "高城 制作", "user");
  const osakaOperatorId = await createUser("osaka.camera", "難波 撮影", "user");
  const rentalOperatorId = await createUser(
    "rental.cinegu",
    "有明 貸出",
    "asset_manager",
  );

  const corporateDivision = insertOrganization(
    "CORPORATE",
    "コーポレート本部",
    "division",
  );
  const productionDivision = insertOrganization(
    "PRODUCTION",
    "映像制作本部",
    "division",
  );
  const technologyDepartment = insertOrganization(
    "TECH",
    "撮影技術部",
    "department",
    productionDivision,
  );
  const cameraTeam = insertOrganization(
    "TECH_CAMERA",
    "カメラチーム",
    "team",
    technologyDepartment,
  );
  const lightingTeam = insertOrganization(
    "TECH_LIGHTING",
    "照明チーム",
    "team",
    technologyDepartment,
  );
  const soundTeam = insertOrganization(
    "TECH_SOUND",
    "録音チーム",
    "team",
    technologyDepartment,
  );
  const productionDepartment = insertOrganization(
    "PRODUCTION_MGMT",
    "制作部",
    "department",
    productionDivision,
  );
  const procurementTeam = insertOrganization(
    "CORP_PROCUREMENT",
    "購買チーム",
    "team",
    corporateDivision,
  );
  const osakaDivision = insertOrganization("OSAKA", "関西制作本部", "division");
  const osakaCameraTeam = insertOrganization(
    "OSAKA_CAMERA",
    "関西カメラチーム",
    "team",
    osakaDivision,
  );

  const addMembership = database.prepare(
    "INSERT INTO user_departments (user_id, department_id, is_primary) VALUES (?, ?, ?)",
  );
  addMembership.run(adminId, corporateDivision, 1);
  addMembership.run(auditId, corporateDivision, 1);
  addMembership.run(purchaserId, procurementTeam, 1);
  addMembership.run(managerId, cameraTeam, 1);
  addMembership.run(managerId, lightingTeam, 0);
  addMembership.run(operatorId, cameraTeam, 1);
  addMembership.run(operatorId, productionDepartment, 0);
  addMembership.run(lightingManagerId, lightingTeam, 1);
  addMembership.run(soundManagerId, soundTeam, 1);
  addMembership.run(producerId, productionDepartment, 1);
  addMembership.run(producerId, cameraTeam, 0);
  addMembership.run(osakaOperatorId, osakaCameraTeam, 1);
  addMembership.run(rentalOperatorId, technologyDepartment, 1);

  const tokyo = Number(
    database
      .prepare(
        "INSERT INTO locations (location_code, name, location_type) VALUES ('TOKYO', '東京本社', 'site')",
      )
      .run().lastInsertRowid,
  );
  const warehouse = Number(
    database
      .prepare(
        "INSERT INTO locations (location_code, name, location_type, parent_id) VALUES ('TOKYO-WH', '機材倉庫', 'warehouse', ?)",
      )
      .run(tokyo).lastInsertRowid,
  );
  const shelfA = Number(
    database
      .prepare(
        "INSERT INTO locations (location_code, name, location_type, parent_id) VALUES ('TOKYO-WH-A', 'Aラック', 'shelf', ?)",
      )
      .run(warehouse).lastInsertRowid,
  );
  const prepRoom = Number(
    database
      .prepare(
        "INSERT INTO locations (location_code, name, location_type, parent_id) VALUES ('TOKYO-PREP', '撮影準備室', 'room', ?)",
      )
      .run(tokyo).lastInsertRowid,
  );
  const osaka = Number(
    database
      .prepare(
        "INSERT INTO locations (location_code, name, location_type) VALUES ('OSAKA', '大阪拠点', 'site')",
      )
      .run().lastInsertRowid,
  );

  const cameraCategory = Number(
    database
      .prepare(
        "INSERT INTO categories (name, display_order) VALUES ('カメラ', 10)",
      )
      .run().lastInsertRowid,
  );
  const lensCategory = Number(
    database
      .prepare(
        "INSERT INTO categories (name, display_order) VALUES ('レンズ', 20)",
      )
      .run().lastInsertRowid,
  );
  const accessoryCategory = Number(
    database
      .prepare(
        "INSERT INTO categories (name, display_order) VALUES ('アクセサリー', 30)",
      )
      .run().lastInsertRowid,
  );
  const lightingCategory = Number(
    database
      .prepare(
        "INSERT INTO categories (name, display_order) VALUES ('照明', 40)",
      )
      .run().lastInsertRowid,
  );
  const audioCategory = Number(
    database
      .prepare(
        "INSERT INTO categories (name, display_order) VALUES ('音声', 50)",
      )
      .run().lastInsertRowid,
  );
  const gripCategory = Number(
    database
      .prepare(
        "INSERT INTO categories (name, display_order) VALUES ('特機・グリップ', 60)",
      )
      .run().lastInsertRowid,
  );
  database
    .prepare(
      "INSERT INTO classification_rules (category_id, field_name, pattern, priority) VALUES (?, 'name', 'ALEXA', 10)",
    )
    .run(cameraCategory);
  database
    .prepare(
      "INSERT INTO classification_rules (category_id, field_name, pattern, priority) VALUES (?, 'name', 'Signature', 20)",
    )
    .run(lensCategory);

  const camera = insertAsset(
    "ALEXA Mini LF",
    "ARRI",
    "ALEXA Mini LF",
    shelfA,
    cameraCategory,
    8_500_000,
  );
  const lens = insertAsset(
    "Signature Prime 35mm",
    "ARRI",
    "LPL 35/T1.8",
    shelfA,
    lensCategory,
    2_100_000,
  );
  const battery = insertAsset(
    "Vマウントバッテリー 290Wh",
    "Bebob",
    "V290micro",
    shelfA,
    accessoryCategory,
    98_000,
  );
  insertAsset(
    "SmallHD Cine 7",
    "SmallHD",
    "Cine 7",
    prepRoom,
    accessoryCategory,
    210_000,
  );
  const repairLens = insertAsset(
    "Signature Prime 50mm",
    "ARRI",
    "LPL 50/T1.8",
    osaka,
    lensCategory,
    2_100_000,
    "maintenance",
  );
  const sonyCamera = insertAsset(
    "Cinema Line FX6",
    "Sony",
    "ILME-FX6V",
    prepRoom,
    cameraCategory,
    880_000,
  );
  const sonyMonitor = insertAsset(
    "FX6 ビューファインダー",
    "Sony",
    "FX6-VF",
    prepRoom,
    accessoryCategory,
    65_000,
  );
  const ledLight = insertAsset(
    "SkyPanel X21",
    "ARRI",
    "L0.0049706",
    shelfA,
    lightingCategory,
    1_280_000,
  );
  const ledPower = insertAsset(
    "SkyPanel X21 電源ユニット",
    "ARRI",
    "PSU-X21",
    shelfA,
    accessoryCategory,
    180_000,
  );
  const soundRecorder = insertAsset(
    "833 Portable Compact Mixer-Recorder",
    "Sound Devices",
    "833",
    shelfA,
    audioCategory,
    980_000,
  );
  const boomMic = insertAsset(
    "MKH 8060",
    "Sennheiser",
    "MKH8060",
    shelfA,
    audioCategory,
    210_000,
  );
  const wirelessA = insertAsset(
    "ワイヤレスマイク Aセット",
    "Wisycom",
    "MCR54",
    shelfA,
    audioCategory,
    640_000,
  );
  const tripod = insertAsset(
    "Video 20 S2 三脚",
    "Sachtler",
    "Video20S2",
    osaka,
    gripCategory,
    1_100_000,
  );
  const gimbal = insertAsset(
    "DJI Ronin 2",
    "DJI",
    "RONIN2",
    shelfA,
    gripCategory,
    920_000,
  );
  const gimbalRing = insertAsset(
    "Ronin 2 Ready Rig",
    "DJI",
    "R2-RING",
    shelfA,
    accessoryCategory,
    120_000,
  );
  insertAsset(
    "CFexpress Type B 1TB",
    "Angelbird",
    "AVP1T0CFXBSE",
    shelfA,
    accessoryCategory,
    98_000,
  );
  insertAsset(
    "Vマウントバッテリー 150Wh",
    "IDX",
    "DUO-C150",
    osaka,
    accessoryCategory,
    72_000,
  );
  database
    .prepare(
      "INSERT INTO asset_relations (parent_asset_id, child_asset_id, created_by_user_id) VALUES (?, ?, ?)",
    )
    .run(camera, battery, managerId);
  const addRelation = database.prepare(
    "INSERT INTO asset_relations (parent_asset_id, child_asset_id, created_by_user_id) VALUES (?, ?, ?)",
  );
  addRelation.run(sonyCamera, sonyMonitor, managerId);
  addRelation.run(ledLight, ledPower, lightingManagerId);
  addRelation.run(soundRecorder, boomMic, soundManagerId);
  addRelation.run(soundRecorder, wirelessA, soundManagerId);
  addRelation.run(gimbal, gimbalRing, managerId);
  database
    .prepare(
      "INSERT INTO asset_movements (asset_id, movement_type, to_location_id, reason, actor_user_id) VALUES (?, 'permanent_move', ?, '初期登録', ?)",
    )
    .run(camera, shelfA, managerId);
  database
    .prepare(
      "INSERT INTO asset_movements (asset_id, movement_type, to_location_id, reason, actor_user_id) VALUES (?, 'maintenance_out', ?, 'フォーカスリング点検', ?)",
    )
    .run(repairLens, osaka, managerId);

  const project = Number(
    database
      .prepare(
        "INSERT INTO projects (project_code, name, shooting_location, starts_at, ends_at, owner_user_id) VALUES ('PJ-2026-001', '夏季ブランドムービー', '横浜港', '2026-08-18T00:00:00.000Z', '2026-08-21T10:00:00.000Z', ?)",
      )
      .run(operatorId).lastInsertRowid,
  );
  const reservation = Number(
    database
      .prepare(
        "INSERT INTO reservations (project_id, requester_user_id, destination, starts_at, ends_at, status, notes) VALUES (?, ?, '横浜港ロケ', '2026-08-18T00:00:00.000Z', '2026-08-21T10:00:00.000Z', 'reserved', '返却時に付属品をQR確認')",
      )
      .run(project, operatorId).lastInsertRowid,
  );
  const addReservationAsset = database.prepare(
    "INSERT INTO reservation_assets (reservation_id, asset_id) VALUES (?, ?)",
  );
  addReservationAsset.run(reservation, camera);
  addReservationAsset.run(reservation, lens);

  const interviewProject = Number(
    database
      .prepare(
        "INSERT INTO projects (project_code, name, shooting_location, starts_at, ends_at, owner_user_id) VALUES ('PJ-2026-0002', '経営者インタビュー', '丸の内スタジオ', '2026-08-25T01:00:00.000Z', '2026-08-25T10:00:00.000Z', ?)",
      )
      .run(producerId).lastInsertRowid,
  );
  const interviewReservation = Number(
    database
      .prepare(
        "INSERT INTO reservations (project_id, requester_user_id, destination, starts_at, ends_at, status) VALUES (?, ?, '丸の内スタジオ', '2026-08-25T00:00:00.000Z', '2026-08-26T03:00:00.000Z', 'reserved')",
      )
      .run(interviewProject, producerId).lastInsertRowid,
  );
  addReservationAsset.run(interviewReservation, sonyCamera);
  addReservationAsset.run(interviewReservation, soundRecorder);

  const osakaProject = Number(
    database
      .prepare(
        "INSERT INTO projects (project_code, name, shooting_location, starts_at, ends_at, owner_user_id) VALUES ('PJ-2026-0003', '関西観光キャンペーン', '神戸・大阪', '2026-09-03T00:00:00.000Z', '2026-09-06T09:00:00.000Z', ?)",
      )
      .run(osakaOperatorId).lastInsertRowid,
  );
  const osakaReservation = Number(
    database
      .prepare(
        "INSERT INTO reservations (project_id, requester_user_id, destination, starts_at, ends_at, status) VALUES (?, ?, '神戸・大阪ロケ', '2026-09-02T05:00:00.000Z', '2026-09-07T03:00:00.000Z', 'reserved')",
      )
      .run(osakaProject, osakaOperatorId).lastInsertRowid,
  );
  addReservationAsset.run(osakaReservation, tripod);
  addReservationAsset.run(osakaReservation, gimbal);

  const stocktake = Number(
    database
      .prepare(
        "INSERT INTO stocktakes (location_id, status, started_by_user_id, baseline_at) VALUES (?, 'in_progress', ?, '2026-08-10T00:00:00.000Z')",
      )
      .run(warehouse, managerId).lastInsertRowid,
  );
  const addExpectedAsset = database.prepare(
    "INSERT INTO stocktake_expected_assets (stocktake_id, asset_id, expected_location_id) VALUES (?, ?, ?)",
  );
  addExpectedAsset.run(stocktake, camera, shelfA);
  addExpectedAsset.run(stocktake, lens, shelfA);
  addExpectedAsset.run(stocktake, battery, shelfA);
  database
    .prepare(
      "INSERT INTO stocktake_scans (stocktake_id, asset_id, scanned_code, result_type, scanned_by_user_id) VALUES (?, ?, 'CG-000001', 'confirmed', ?)",
    )
    .run(stocktake, camera, managerId);

  const budget = Number(
    database
      .prepare(
        "INSERT INTO budgets (fiscal_year, department_id, name, amount, starts_on, ends_on) VALUES (2026, ?, 'カメラ更新予算', 12000000, '2026-04-01', '2027-03-31')",
      )
      .run(cameraTeam).lastInsertRowid,
  );
  const insertHistoricBudget = database.prepare(
    "INSERT INTO budgets (fiscal_year, department_id, name, amount, starts_on, ends_on, comparison_group, cost_category, parameters_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
  );
  insertHistoricBudget.run(
    2024,
    cameraTeam,
    "カメラ更新予算",
    8_500_000,
    "2024-04-01",
    "2025-03-31",
    "CAMERA_RENEWAL",
    "機材更新",
    '{"region":"東京","priority":"standard"}',
  );
  insertHistoricBudget.run(
    2025,
    cameraTeam,
    "カメラ更新予算",
    10_000_000,
    "2025-04-01",
    "2026-03-31",
    "CAMERA_RENEWAL",
    "機材更新",
    '{"region":"東京","priority":"high"}',
  );
  insertHistoricBudget.run(
    2026,
    lightingTeam,
    "照明更新予算",
    6_000_000,
    "2026-04-01",
    "2027-03-31",
    "LIGHTING_RENEWAL",
    "機材更新",
    '{"region":"東京","priority":"standard"}',
  );
  database
    .prepare(
      'UPDATE budgets SET comparison_group = \'CAMERA_RENEWAL\', cost_category = \'機材更新\', parameters_json = \'{"region":"東京","priority":"high"}\' WHERE id = ?',
    )
    .run(budget);
  const supplier = Number(
    database
      .prepare(
        "INSERT INTO suppliers (name, contact_name, contact_details) VALUES ('シネ機材販売株式会社', '営業部', '03-0000-0000')",
      )
      .run().lastInsertRowid,
  );
  const purchaseRequest = Number(
    database
      .prepare(
        "INSERT INTO purchase_requests (requester_user_id, budget_id, purpose, supplier_id, estimated_amount, desired_date, status) VALUES (?, ?, 'Bカメラ導入', ?, 3200000, '2026-09-15', 'approved')",
      )
      .run(managerId, budget, supplier).lastInsertRowid,
  );
  const planned = Number(
    database
      .prepare(
        "INSERT INTO planned_assets (purchase_request_id, name, manufacturer, model_number, estimated_amount) VALUES (?, 'FX6', 'Sony', 'ILME-FX6V', 3200000)",
      )
      .run(purchaseRequest).lastInsertRowid,
  );
  database
    .prepare(
      "INSERT INTO approvals (purchase_request_id, approver_user_id, decision, approved_amount, reason) VALUES (?, ?, 'approved', 3200000, '年度計画に基づく')",
    )
    .run(purchaseRequest, purchaserId);
  database
    .prepare(
      "INSERT INTO budget_ledger (budget_id, entry_type, amount, reference_type, reference_id, actor_user_id, reason) VALUES (?, 'reserve', 3200000, 'purchase_request', ?, ?, '承認済み申請の予算予約')",
    )
    .run(budget, purchaseRequest, purchaserId);
  const purchaseOrder = Number(
    database
      .prepare(
        "INSERT INTO purchase_orders (purchase_request_id, supplier_id, status, ordered_at, expected_at, ordered_amount) VALUES (?, ?, 'ordered', '2026-08-05T00:00:00.000Z', '2026-09-10T00:00:00.000Z', 3200000)",
      )
      .run(purchaseRequest, supplier).lastInsertRowid,
  );
  database
    .prepare(
      "INSERT INTO maintenance_records (asset_id, status, vendor_name, symptom, estimated_cost, opened_at, created_by_user_id) VALUES (?, 'in_progress', '大阪サービスセンター', 'フォーカスリングの抵抗異常', 45000, '2026-08-08T00:00:00.000Z', ?)",
    )
    .run(repairLens, managerId);
  database
    .prepare(
      "INSERT INTO notifications (user_id, notification_type, target_type, target_id, notification_date, message) VALUES (?, 'reservation_return', 'reservation', ?, '2026-08-20', '明日は横浜港ロケの返却予定日です')",
    )
    .run(operatorId, reservation);
  database
    .prepare(
      "INSERT INTO audit_logs (actor_user_id, action, target_type, target_id, reason) VALUES (?, 'seed_database', 'system', 'initial', '業務デモデータ作成')",
    )
    .run(adminId);
  database.exec("COMMIT");
  console.log(
    "CINEGU業務シードを作成しました。次の一時パスワードは今だけ表示されます。",
  );
  console.log(
    "対象ユーザー: admin.cinegu, manager.cinegu, buyer.cinegu, operator.cinegu, audit.cinegu, lighting.cinegu, sound.cinegu, producer.cinegu, osaka.camera, rental.cinegu",
  );
  console.log(`一時パスワード: ${temporaryPassword}`);
  console.log(
    `作成済み予定個体ID: CG-000001 ほか。予定個体: ${planned}、発注: ${purchaseOrder}`,
  );
} catch (error) {
  database.exec("ROLLBACK");
  throw error;
} finally {
  database.close();
}
