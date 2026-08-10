import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { openDatabase, type AppDatabase } from "./database.js";
import { seedDatabase } from "./seed.js";

let database: AppDatabase;

beforeEach(() => {
  database = openDatabase(":memory:");
});

afterEach(() => database.close());

describe("seedDatabase", () => {
  it("スキーママイグレーションの適用履歴を保存する", () => {
    expect(
      database.prepare("SELECT version FROM schema_migrations").all(),
    ).toEqual([
      { version: 1 },
      { version: 2 },
      { version: 3 },
      { version: 4 },
      { version: 5 },
    ]);
  });

  it("50品目と3場所を投入して再実行時は重複させない", () => {
    expect(seedDatabase(database)).toEqual({
      seeded: true,
      itemCount: 50,
      locationCount: 3,
    });
    expect(seedDatabase(database)).toEqual({
      seeded: false,
      itemCount: 50,
      locationCount: 3,
    });
    expect(
      database.prepare("SELECT COUNT(*) AS count FROM items").get(),
    ).toMatchObject({ count: 50 });
  });

  it("先頭8品目に既存の場所とお気に入りを引き継ぐ", () => {
    seedDatabase(database);
    expect(
      database
        .prepare("SELECT is_favorite, location_id FROM items WHERE id = 1")
        .get(),
    ).toMatchObject({
      is_favorite: 1,
      location_id: 1,
    });
    expect(
      database
        .prepare("SELECT is_favorite, location_id FROM items WHERE id = 8")
        .get(),
    ).toMatchObject({
      is_favorite: 0,
      location_id: null,
    });
    expect(
      database
        .prepare("SELECT is_favorite, location_id FROM items WHERE id = 9")
        .get(),
    ).toMatchObject({
      is_favorite: 0,
      location_id: null,
    });
  });

  it("初期場所にジャンルとアイコンを設定する", () => {
    seedDatabase(database);
    expect(
      database.prepare("SELECT genre, icon FROM locations WHERE id = 1").get(),
    ).toMatchObject({ genre: "warehouse", icon: "box" });
  });

  it("場所設定済みの初期品目を開始在庫1として登録する", () => {
    seedDatabase(database);
    expect(
      database.prepare("SELECT quantity FROM inventory_balances WHERE item_id = 1 AND location_id = 1").get(),
    ).toMatchObject({ quantity: 1 });
  });

});
