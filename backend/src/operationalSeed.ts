import { resolve } from "node:path";

import { hashPassword } from "./auth.js";
import type { AppDatabase } from "./database.js";
import { readSampleItems } from "./seed.js";

const SAMPLE_VERSION = "demo-v1";
export const SAMPLE_PASSWORD = "DemoPassword123!";

const SAMPLE_USERS = [
  { userId: "demo_admin", displayName: "佐藤 管理者", role: "admin", status: "active", avatar: "cat" },
  { userId: "demo_operator", displayName: "鈴木 担当者", role: "operator", status: "active", avatar: "chicken" },
  { userId: "demo_viewer", displayName: "高橋 閲覧者", role: "viewer", status: "active", avatar: "penguin" },
  { userId: "demo_pending", displayName: "田中 申請者", role: "viewer", status: "pending", avatar: "rabbit" },
] as const;

const SAMPLE_LOCATIONS = [
  { name: "東京本社 3F オフィス", genre: "office", icon: "office" },
  { name: "東京本社 備品庫", genre: "shelf", icon: "shelf" },
  { name: "第1倉庫", genre: "warehouse", icon: "box" },
  { name: "第2倉庫", genre: "warehouse", icon: "box" },
  { name: "大阪営業所", genre: "store", icon: "store" },
  { name: "返品・検品エリア", genre: "other", icon: "pin" },
] as const;

interface SeedCounts {
  users: number;
  locations: number;
  items: number;
  inventoryBalances: number;
  stockMovements: number;
  stocktakes: number;
  suppliers: number;
  purchaseOrders: number;
  auditLogs: number;
}

const countRows = (database: AppDatabase): SeedCounts => ({
  users: Number(database.prepare("SELECT COUNT(*) count FROM users").get()?.count),
  locations: Number(database.prepare("SELECT COUNT(*) count FROM locations").get()?.count),
  items: Number(database.prepare("SELECT COUNT(*) count FROM items").get()?.count),
  inventoryBalances: Number(database.prepare("SELECT COUNT(*) count FROM inventory_balances").get()?.count),
  stockMovements: Number(database.prepare("SELECT COUNT(*) count FROM stock_movements").get()?.count),
  stocktakes: Number(database.prepare("SELECT COUNT(*) count FROM stocktakes").get()?.count),
  suppliers: Number(database.prepare("SELECT COUNT(*) count FROM suppliers").get()?.count),
  purchaseOrders: Number(database.prepare("SELECT COUNT(*) count FROM purchase_orders").get()?.count),
  auditLogs: Number(database.prepare("SELECT COUNT(*) count FROM audit_logs").get()?.count),
});

const rowId = (row: unknown): number => Number((row as { id: number }).id);

export const seedOperationalData = async (
  database: AppDatabase,
  csvPath = resolve(import.meta.dirname, "../../docs/sample-data.csv"),
): Promise<SeedCounts> => {
  const passwordData = await Promise.all(
    SAMPLE_USERS.map(async (user) => ({ ...user, ...(await hashPassword(SAMPLE_PASSWORD)) })),
  );
  const sampleItems = readSampleItems(csvPath);

  database.exec("BEGIN IMMEDIATE");
  try {
    const upsertUser = database.prepare(`
      INSERT INTO users
        (user_id, display_name, password_hash, password_salt, role, status, avatar_key, last_login_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        display_name = excluded.display_name,
        password_hash = excluded.password_hash,
        password_salt = excluded.password_salt,
        role = excluded.role,
        status = excluded.status,
        avatar_key = excluded.avatar_key,
        updated_at = excluded.updated_at
    `);
    passwordData.forEach((user, index) => {
      const createdAt = `2026-05-${String(index + 8).padStart(2, "0")}T09:00:00Z`;
      upsertUser.run(
        user.userId,
        user.displayName,
        user.hash,
        user.salt,
        user.role,
        user.status,
        user.avatar,
        user.status === "active" ? "2026-08-09T08:30:00Z" : null,
        createdAt,
        "2026-08-09T08:30:00Z",
      );
    });

    const userIds = new Map<string, number>();
    for (const user of SAMPLE_USERS) {
      userIds.set(
        user.userId,
        rowId(database.prepare("SELECT id FROM users WHERE user_id = ?").get(user.userId)),
      );
    }
    const adminId = userIds.get("demo_admin")!;
    const operatorId = userIds.get("demo_operator")!;

    const insertLocation = database.prepare(`
      INSERT INTO locations (name, genre, icon, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(name) DO NOTHING
    `);
    SAMPLE_LOCATIONS.forEach((location, index) => {
      const createdAt = `2026-01-${String(index + 5).padStart(2, "0")}T00:00:00Z`;
      insertLocation.run(location.name, location.genre, location.icon, createdAt, createdAt);
    });
    const locationIds = SAMPLE_LOCATIONS.map((location) =>
      rowId(database.prepare("SELECT id FROM locations WHERE name = ?").get(location.name)),
    );

    const insertItem = database.prepare(`
      INSERT INTO items
        (name, price, comment, is_favorite, location_id, reorder_point, created_at, updated_at)
      SELECT ?, ?, ?, ?, ?, ?, ?, ?
      WHERE NOT EXISTS (
        SELECT 1 FROM items WHERE name = ? AND comment LIKE '[DEMO] %'
      )
    `);
    sampleItems.forEach((item, index) => {
      const locationId = locationIds[index % locationIds.length]!;
      const comment = `[DEMO] ${item.comment || "社内管理用サンプル品目"}`;
      insertItem.run(
        item.name,
        item.price,
        comment,
        index % 9 === 0 ? 1 : 0,
        locationId,
        index % 5 === 0 ? 8 : 3,
        item.createdAt,
        item.createdAt,
        item.name,
      );
    });

    const itemIds = sampleItems.map((item) =>
      rowId(database.prepare("SELECT id FROM items WHERE name = ? AND comment LIKE '[DEMO] %'").get(item.name)),
    );
    const upsertBalance = database.prepare(`
      INSERT INTO inventory_balances (item_id, location_id, quantity, updated_at)
      VALUES (?, ?, ?, '2026-08-09T09:00:00Z')
      ON CONFLICT(item_id, location_id) DO UPDATE SET
        quantity = excluded.quantity,
        updated_at = excluded.updated_at
    `);
    const insertMovement = database.prepare(`
      INSERT INTO stock_movements
        (item_id, movement_type, quantity, from_location_id, to_location_id, reason, actor_user_id, created_at)
      SELECT ?, ?, ?, ?, ?, ?, ?, ?
      WHERE NOT EXISTS (
        SELECT 1 FROM stock_movements WHERE item_id = ? AND reason = ?
      )
    `);
    itemIds.forEach((itemId, index) => {
      const primaryLocation = locationIds[index % locationIds.length]!;
      const opening = 12 + (index * 7) % 36;
      const receipt = 3 + (index % 7);
      const issue = 1 + (index % 4);
      const transfer = index < 12 ? 2 : 0;
      const finalPrimary = opening + receipt - issue - transfer;
      upsertBalance.run(itemId, primaryLocation, finalPrimary);

      const openingReason = `[${SAMPLE_VERSION}] 運用開始時在庫`;
      insertMovement.run(itemId, "opening", opening, null, primaryLocation, openingReason, adminId, "2026-06-01T09:00:00Z", itemId, openingReason);
      const receiptReason = `[${SAMPLE_VERSION}] 定期入荷`;
      insertMovement.run(itemId, "receipt", receipt, null, primaryLocation, receiptReason, operatorId, "2026-07-15T10:00:00Z", itemId, receiptReason);
      const issueReason = `[${SAMPLE_VERSION}] 部署への払出`;
      insertMovement.run(itemId, "issue", issue, primaryLocation, null, issueReason, operatorId, "2026-08-05T14:00:00Z", itemId, issueReason);

      if (transfer > 0) {
        const secondaryLocation = locationIds[(index + 1) % locationIds.length]!;
        upsertBalance.run(itemId, secondaryLocation, transfer);
        const transferReason = `[${SAMPLE_VERSION}] 拠点間補充`;
        insertMovement.run(itemId, "transfer", transfer, primaryLocation, secondaryLocation, transferReason, operatorId, "2026-08-07T11:00:00Z", itemId, transferReason);
      }
    });

    const insertStocktake = database.prepare(`
      INSERT INTO stocktakes (location_id, status, created_by, completed_by, created_at, completed_at)
      SELECT ?, ?, ?, ?, ?, ?
      WHERE NOT EXISTS (SELECT 1 FROM stocktakes WHERE location_id = ? AND created_at = ?)
    `);
    const completedAt = "2026-07-31T18:00:00Z";
    insertStocktake.run(locationIds[2]!, "completed", operatorId, adminId, "2026-07-31T09:00:00Z", completedAt, locationIds[2]!, "2026-07-31T09:00:00Z");
    insertStocktake.run(locationIds[0]!, "counting", operatorId, null, "2026-08-09T09:00:00Z", null, locationIds[0]!, "2026-08-09T09:00:00Z");
    const stocktakes = database.prepare("SELECT id, location_id, status FROM stocktakes WHERE created_at IN (?, ?)")
      .all("2026-07-31T09:00:00Z", "2026-08-09T09:00:00Z") as Array<{ id: number; location_id: number; status: string }>;
    const insertStocktakeLine = database.prepare(`
      INSERT INTO stocktake_lines (stocktake_id, item_id, expected_quantity, counted_quantity)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(stocktake_id, item_id) DO UPDATE SET
        expected_quantity = excluded.expected_quantity,
        counted_quantity = excluded.counted_quantity
    `);
    for (const stocktake of stocktakes) {
      const matchingItems = itemIds.filter((_, index) => locationIds[index % locationIds.length] === Number(stocktake.location_id)).slice(0, 8);
      matchingItems.forEach((itemId, index) => {
        const balance = database.prepare("SELECT quantity FROM inventory_balances WHERE item_id = ? AND location_id = ?").get(itemId, stocktake.location_id) as { quantity: number };
        const counted = stocktake.status === "completed" ? Math.max(0, balance.quantity + (index === 0 ? -1 : 0)) : null;
        insertStocktakeLine.run(stocktake.id, itemId, balance.quantity, counted);
      });
    }

    const suppliers = [
      ["東都オフィスサプライ", "sales@toto-office.example / 03-0000-1001"],
      ["関西IT機器株式会社", "06-0000-2202"],
      ["北星ロジスティクス", "担当: 山本 / delivery@hokusei.example"],
      ["グリーン文具商会", "平日9:00〜17:00"],
    ] as const;
    const insertSupplier = database.prepare("INSERT INTO suppliers (name, contact, created_at) VALUES (?, ?, ?) ON CONFLICT(name) DO NOTHING");
    suppliers.forEach((supplier, index) => insertSupplier.run(supplier[0], supplier[1], `2026-04-${String(index + 1).padStart(2, "0")}T09:00:00Z`));
    const supplierIds = suppliers.map((supplier) => rowId(database.prepare("SELECT id FROM suppliers WHERE name = ?").get(supplier[0])));

    const purchaseSpecs = [
      { supplierId: supplierIds[0]!, status: "received", note: `[${SAMPLE_VERSION}] 7月定期発注`, created: "2026-07-01T09:00:00Z", ordered: "2026-07-02T09:00:00Z" },
      { supplierId: supplierIds[1]!, status: "partially_received", note: `[${SAMPLE_VERSION}] PC周辺機器追加`, created: "2026-08-01T09:00:00Z", ordered: "2026-08-02T09:00:00Z" },
      { supplierId: supplierIds[3]!, status: "draft", note: `[${SAMPLE_VERSION}] 9月文具補充案`, created: "2026-08-09T09:00:00Z", ordered: null },
    ] as const;
    const insertOrder = database.prepare(`
      INSERT INTO purchase_orders (supplier_id, status, note, created_by, created_at, ordered_at)
      SELECT ?, ?, ?, ?, ?, ?
      WHERE NOT EXISTS (SELECT 1 FROM purchase_orders WHERE note = ?)
    `);
    purchaseSpecs.forEach((order) => insertOrder.run(order.supplierId, order.status, order.note, operatorId, order.created, order.ordered, order.note));
    const orderIds = purchaseSpecs.map((order) => rowId(database.prepare("SELECT id FROM purchase_orders WHERE note = ?").get(order.note)));
    const insertOrderLine = database.prepare(`
      INSERT INTO purchase_order_lines (purchase_order_id, item_id, ordered_quantity, received_quantity)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(purchase_order_id, item_id) DO UPDATE SET
        ordered_quantity = excluded.ordered_quantity,
        received_quantity = excluded.received_quantity
    `);
    const orderLines = [
      [orderIds[0]!, itemIds[17]!, 100, 100],
      [orderIds[0]!, itemIds[18]!, 200, 200],
      [orderIds[1]!, itemIds[0]!, 10, 4],
      [orderIds[1]!, itemIds[4]!, 12, 6],
      [orderIds[2]!, itemIds[13]!, 80, 0],
      [orderIds[2]!, itemIds[15]!, 40, 0],
    ] as const;
    orderLines.forEach((line) => insertOrderLine.run(...line));

    const receiptSpecs = [
      { orderId: orderIds[0]!, itemId: itemIds[17]!, locationId: locationIds[1]!, quantity: 100, at: "2026-07-08T10:00:00Z" },
      { orderId: orderIds[0]!, itemId: itemIds[18]!, locationId: locationIds[1]!, quantity: 200, at: "2026-07-08T10:05:00Z" },
      { orderId: orderIds[1]!, itemId: itemIds[0]!, locationId: locationIds[2]!, quantity: 4, at: "2026-08-06T13:00:00Z" },
      { orderId: orderIds[1]!, itemId: itemIds[4]!, locationId: locationIds[2]!, quantity: 6, at: "2026-08-06T13:05:00Z" },
    ];
    const insertReceipt = database.prepare(`
      INSERT INTO purchase_receipts (purchase_order_line_id, location_id, quantity, received_by, created_at)
      SELECT ?, ?, ?, ?, ?
      WHERE NOT EXISTS (SELECT 1 FROM purchase_receipts WHERE purchase_order_line_id = ? AND created_at = ?)
    `);
    receiptSpecs.forEach((receipt) => {
      const lineId = rowId(database.prepare("SELECT id FROM purchase_order_lines WHERE purchase_order_id = ? AND item_id = ?").get(receipt.orderId, receipt.itemId));
      insertReceipt.run(lineId, receipt.locationId, receipt.quantity, operatorId, receipt.at, lineId, receipt.at);
    });

    const csvCreatedAt = "2026-08-08T16:00:00Z";
    database.prepare(`
      INSERT INTO csv_imports (import_type, status, payload, result, created_by, expires_at, committed_at, created_at)
      SELECT 'inventory', 'committed', ?, ?, ?, '2026-08-08T17:00:00Z', '2026-08-08T16:10:00Z', ?
      WHERE NOT EXISTS (SELECT 1 FROM csv_imports WHERE created_at = ? AND result LIKE ?)
    `).run(
      JSON.stringify([{ item_id: itemIds[0], location_id: locationIds[2], quantity: 18 }]),
      JSON.stringify({ marker: SAMPLE_VERSION, valid: 1, invalid: 0 }),
      operatorId,
      csvCreatedAt,
      csvCreatedAt,
      `%${SAMPLE_VERSION}%`,
    );

    const auditEntries = [
      [adminId, "approve_user", "user", String(operatorId), { marker: SAMPLE_VERSION, role: "operator" }, "2026-05-09T10:00:00Z"],
      [operatorId, "inventory_transfer", "location", String(locationIds[3]), { marker: SAMPLE_VERSION, item_count: 12 }, "2026-08-07T11:00:00Z"],
      [adminId, "complete_stocktake", "location", String(locationIds[2]), { marker: SAMPLE_VERSION }, completedAt],
      [operatorId, "csv_import_commit", "csv_import", "1", { marker: SAMPLE_VERSION, rows: 1 }, "2026-08-08T16:10:00Z"],
    ] as const;
    const insertAudit = database.prepare(`
      INSERT INTO audit_logs (actor_user_id, action, target_type, target_id, detail, created_at)
      SELECT ?, ?, ?, ?, ?, ?
      WHERE NOT EXISTS (SELECT 1 FROM audit_logs WHERE action = ? AND detail LIKE ?)
    `);
    auditEntries.forEach((entry) => insertAudit.run(entry[0], entry[1], entry[2], entry[3], JSON.stringify(entry[4]), entry[5], entry[1], `%${SAMPLE_VERSION}%`));

    database.exec("COMMIT");
    return countRows(database);
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
};
