import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { verifyPassword } from "./auth.js";
import { openDatabase, type AppDatabase } from "./database.js";
import { SAMPLE_PASSWORD, seedOperationalData } from "./operationalSeed.js";

let database: AppDatabase;

beforeEach(() => {
  database = openDatabase(":memory:");
});

afterEach(() => database.close());

describe("seedOperationalData", () => {
  it("稼働中を想定した関連データを一括投入する", async () => {
    const counts = await seedOperationalData(database);

    expect(counts).toEqual({
      users: 4,
      locations: 6,
      items: 50,
      inventoryBalances: 62,
      stockMovements: 162,
      stocktakes: 2,
      suppliers: 4,
      purchaseOrders: 3,
      auditLogs: 4,
    });
    expect(
      database.prepare("SELECT COUNT(*) count FROM stocktake_lines").get(),
    ).toMatchObject({ count: 16 });
    expect(
      database.prepare("SELECT COUNT(*) count FROM purchase_order_lines").get(),
    ).toMatchObject({ count: 6 });
    expect(
      database.prepare("SELECT COUNT(*) count FROM purchase_receipts").get(),
    ).toMatchObject({ count: 4 });
    expect(
      database.prepare("SELECT COUNT(*) count FROM csv_imports").get(),
    ).toMatchObject({ count: 1 });
    expect(database.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  });

  it("再実行してもサンプルデータを重複させない", async () => {
    const first = await seedOperationalData(database);
    const second = await seedOperationalData(database);

    expect(second).toEqual(first);
  });

  it("デモユーザーは共通パスワードでログインでき、役割とアイコンが異なる", async () => {
    await seedOperationalData(database);
    const users = database
      .prepare(
        "SELECT user_id, role, status, avatar_key, password_hash, password_salt FROM users ORDER BY user_id",
      )
      .all() as Array<Record<string, unknown>>;

    expect(users.map(({ user_id, role, status, avatar_key }) => ({ user_id, role, status, avatar_key }))).toEqual([
      { user_id: "demo_admin", role: "admin", status: "active", avatar_key: "cat" },
      { user_id: "demo_operator", role: "operator", status: "active", avatar_key: "chicken" },
      { user_id: "demo_pending", role: "viewer", status: "pending", avatar_key: "rabbit" },
      { user_id: "demo_viewer", role: "viewer", status: "active", avatar_key: "penguin" },
    ]);
    expect(
      await verifyPassword(
        SAMPLE_PASSWORD,
        String(users[0]?.password_salt),
        String(users[0]?.password_hash),
      ),
    ).toBe(true);
  });
});
