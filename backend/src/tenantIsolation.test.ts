import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { type AppDatabase, openDatabase } from "./database.js";

describe("SaaS tenant database isolation", () => {
  let database: AppDatabase;

  beforeEach(() => {
    database = openDatabase(":memory:");
  });

  afterEach(() => database.close());

  it("allows tenant-scoped display codes and rejects cross-tenant relations", () => {
    const secondTenant = Number(
      database
        .prepare(
          "INSERT INTO tenants(tenant_code,name,status) VALUES ('example','Example Studio','active')",
        )
        .run().lastInsertRowid,
    );
    const categoryOne = Number(
      database
        .prepare("INSERT INTO categories(tenant_id,name) VALUES (1,'カメラ')")
        .run().lastInsertRowid,
    );
    const categoryTwo = Number(
      database
        .prepare("INSERT INTO categories(tenant_id,name) VALUES (?,'カメラ')")
        .run(secondTenant).lastInsertRowid,
    );
    const locationOne = Number(
      database
        .prepare(
          "INSERT INTO locations(tenant_id,location_code,name,location_type) VALUES (1,'HQ','本社','site')",
        )
        .run().lastInsertRowid,
    );
    const locationTwo = Number(
      database
        .prepare(
          "INSERT INTO locations(tenant_id,location_code,name,location_type) VALUES (?,'HQ','本社','site')",
        )
        .run(secondTenant).lastInsertRowid,
    );
    const assetOne = Number(
      database
        .prepare(
          "INSERT INTO assets(tenant_id,asset_code,name,manufacturer,model_number,category_id,location_id,qr_token) VALUES (1,'CG-000001','Camera A','ARRI','A',?,?,?)",
        )
        .run(categoryOne, locationOne, "11111111111111111111111111111111")
        .lastInsertRowid,
    );
    const assetTwo = Number(
      database
        .prepare(
          "INSERT INTO assets(tenant_id,asset_code,name,manufacturer,model_number,category_id,location_id,qr_token) VALUES (?,'CG-000001','Camera B','Sony','B',?,?,?)",
        )
        .run(
          secondTenant,
          categoryTwo,
          locationTwo,
          "22222222222222222222222222222222",
        ).lastInsertRowid,
    );

    expect(
      database
        .prepare(
          "SELECT name FROM assets WHERE tenant_id=? AND asset_code='CG-000001'",
        )
        .get(1),
    ).toMatchObject({ name: "Camera A" });
    expect(
      database
        .prepare(
          "SELECT name FROM assets WHERE tenant_id=? AND asset_code='CG-000001'",
        )
        .get(secondTenant),
    ).toMatchObject({ name: "Camera B" });
    expect(() =>
      database
        .prepare(
          "INSERT INTO asset_relations(tenant_id,parent_asset_id,child_asset_id) VALUES (1,?,?)",
        )
        .run(assetOne, assetTwo),
    ).toThrow(/FOREIGN KEY constraint failed/);
    expect(database.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  });
});
