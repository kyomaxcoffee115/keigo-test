import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createApp } from "./app.js";
import { createSession } from "./auth.js";
import { openDatabase, type AppDatabase } from "./database.js";

let database: AppDatabase;
let sessionToken: string;

beforeEach(() => {
  database = openDatabase(":memory:");
  database.prepare("INSERT INTO users (user_id, display_name, password_hash, password_salt, role, status) VALUES ('tester', 'テスト管理者', 'x', 'x', 'admin', 'active')").run();
  sessionToken = createSession(database, 1);
});

afterEach(() => database.close());

const request = (path: string, init?: RequestInit) => {
  const headers = new Headers(init?.headers);
  headers.set("Cookie", `cinekyu_session=${sessionToken}`);
  return createApp(database).request(path, { ...init, headers });
};
const jsonRequest = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

const addLocation = (name = "倉庫") => {
  const result = database
    .prepare("INSERT INTO locations (name) VALUES (?)")
    .run(name);
  return Number(result.lastInsertRowid);
};

const addItem = (values: {
  name: string;
  price: number;
  createdAt: string;
  locationId?: number | null;
}) =>
  database
    .prepare(
      "INSERT INTO items (name, price, created_at, location_id) VALUES (?, ?, ?, ?)",
    )
    .run(
      values.name,
      values.price,
      values.createdAt,
      values.locationId ?? null,
    );

describe("user avatar API", () => {
  it("選んだ動物アイコンを保存し、セッション情報に反映する", async () => {
    const response = await request(
      "/api/auth/me/avatar",
      jsonRequest("PATCH", { avatar_key: "penguin" }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      user: { id: 1, avatar_key: "penguin" },
    });
    expect(await (await request("/api/auth/me")).json()).toMatchObject({
      user: { avatar_key: "penguin" },
    });
  });

  it("一覧にない動物アイコンを拒否する", async () => {
    const response = await request(
      "/api/auth/me/avatar",
      jsonRequest("PATCH", { avatar_key: "dragon" }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: expect.stringContaining("動物アイコン"),
    });
  });

  it("にわとりアイコンを保存できる", async () => {
    const response = await request(
      "/api/auth/me/avatar",
      jsonRequest("PATCH", { avatar_key: "chicken" }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      user: { avatar_key: "chicken" },
    });
  });
});

describe("items API", () => {
  it("品目を登録してsnake_caseで返す", async () => {
    const locationId = addLocation();
    const response = await request(
      "/api/items",
      jsonRequest("POST", {
        name: " マウス ",
        price: 2500,
        comment: "",
        locationId,
      }),
    );

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      id: 1,
      name: "マウス",
      price: 2500,
      comment: "",
      is_favorite: false,
      location_id: locationId,
    });
  });

  it.each([
    [{ name: "", price: 1, comment: "" }, "品目名"],
    [{ name: "a".repeat(101), price: 1, comment: "" }, "品目名"],
    [{ name: "品目", price: -1, comment: "" }, "金額"],
    [{ name: "品目", price: 1.5, comment: "" }, "金額"],
    [{ name: "品目", price: 1, comment: "a".repeat(501) }, "コメント"],
  ])("不正な登録値を拒否する", async (body, errorPart) => {
    const response = await request("/api/items", jsonRequest("POST", body));
    expect(response.status).toBe(400);
    expect((await response.json()) as { error: string }).toMatchObject({
      error: expect.stringContaining(errorPart),
    });
  });

  it("存在しない場所を拒否する", async () => {
    const response = await request(
      "/api/items",
      jsonRequest("POST", {
        name: "品目",
        price: 1,
        comment: "",
        locationId: 999,
      }),
    );
    expect(response.status).toBe(404);
  });

  it("全キーで昇順と降順にソートし、同値時はID順にする", async () => {
    const officeId = addLocation("オフィス");
    const warehouseId = addLocation("倉庫");
    addItem({
      name: "マウス",
      price: 200,
      createdAt: "2026-03-01T00:00:00Z",
      locationId: warehouseId,
    });
    addItem({
      name: "キーボード",
      price: 100,
      createdAt: "2026-02-01T00:00:00Z",
    });
    addItem({
      name: "モニタ",
      price: 200,
      createdAt: "2026-01-01T00:00:00Z",
      locationId: officeId,
    });

    const expectations: Array<[string, number[], number[]]> = [
      ["id", [1, 2, 3], [3, 2, 1]],
      ["createdAt", [3, 2, 1], [1, 2, 3]],
      ["name", [2, 1, 3], [3, 1, 2]],
      ["price", [2, 1, 3], [1, 3, 2]],
      ["location", [3, 1, 2], [2, 1, 3]],
    ];
    for (const [sort, ascending, descending] of expectations) {
      const asc = (await (
        await request(`/api/items?sort=${sort}&order=asc`)
      ).json()) as Array<{
        id: number;
      }>;
      const desc = (await (
        await request(`/api/items?sort=${sort}&order=desc`)
      ).json()) as Array<{
        id: number;
      }>;
      expect(asc.map((item) => item.id)).toEqual(ascending);
      expect(desc.map((item) => item.id)).toEqual(descending);
    }
  });

  it("クエリ省略時はID昇順で取得する", async () => {
    addItem({
      name: "最初",
      price: 1,
      createdAt: "2026-03-01T00:00:00Z",
    });
    addItem({
      name: "次",
      price: 1,
      createdAt: "2026-01-01T00:00:00Z",
    });

    const items = (await (await request("/api/items")).json()) as Array<{
      id: number;
    }>;
    expect(items.map((item) => item.id)).toEqual([1, 2]);
  });

  it("お気に入りとキーワードで絞り込み、10件ずつページングする", async () => {
    for (let id = 1; id <= 12; id += 1) {
      addItem({
        name: id % 2 === 0 ? `対象品目${id}` : `通常品目${id}`,
        price: id,
        createdAt: `2026-01-${String(id).padStart(2, "0")}T00:00:00Z`,
      });
      if (id % 2 === 0) {
        database
          .prepare("UPDATE items SET is_favorite = 1 WHERE id = ?")
          .run(id);
      }
    }

    const response = await request(
      "/api/items?favorite=true&search=対象&page=1&pageSize=10",
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      total: 6,
      page: 1,
      page_size: 10,
      total_pages: 1,
      items: expect.arrayContaining([expect.objectContaining({ id: 2 })]),
    });
    expect((await request("/api/items?page=2&pageSize=10")).status).toBe(200);
    expect(
      await (await request("/api/items?page=1&pageSize=30")).json(),
    ).toMatchObject({ page_size: 30, total: 12 });
    expect((await request("/api/items?page=1&pageSize=20")).status).toBe(400);
  });

  it("品目を1件削除し、存在しない品目は404を返す", async () => {
    addItem({
      name: "削除対象",
      price: 1,
      createdAt: "2026-01-01T00:00:00Z",
    });

    expect((await request("/api/items/1", { method: "DELETE" })).status).toBe(
      204,
    );
    expect(
      database.prepare("SELECT 1 FROM items WHERE id = 1").get(),
    ).toBeUndefined();
    expect((await request("/api/items/1", { method: "DELETE" })).status).toBe(
      404,
    );
  });

  it("場所と未設定で絞り込み、不正なクエリを拒否する", async () => {
    const locationId = addLocation();
    addItem({
      name: "設定済み",
      price: 1,
      createdAt: "2026-01-01T00:00:00Z",
      locationId,
    });
    addItem({ name: "未設定", price: 1, createdAt: "2026-01-02T00:00:00Z" });

    expect(
      (
        (await (
          await request(`/api/items?locationId=${locationId}`)
        ).json()) as unknown[]
      ).length,
    ).toBe(1);
    expect(
      (
        (await (
          await request("/api/items?locationId=unset")
        ).json()) as unknown[]
      ).length,
    ).toBe(1);
    expect((await request("/api/items?sort=invalid")).status).toBe(400);
    expect((await request("/api/items?order=sideways")).status).toBe(400);
    expect((await request("/api/items?locationId=999")).status).toBe(404);
  });

  it("お気に入りと場所を変更・解除する", async () => {
    const locationId = addLocation();
    addItem({ name: "品目", price: 1, createdAt: "2026-01-01T00:00:00Z" });

    const favoriteResponse = await request(
      "/api/items/1",
      jsonRequest("PATCH", { is_favorite: true }),
    );
    expect(await favoriteResponse.json()).toMatchObject({ is_favorite: true });

    const locationResponse = await request(
      "/api/items/1",
      jsonRequest("PATCH", { location_id: locationId }),
    );
    expect(await locationResponse.json()).toMatchObject({
      location_id: locationId,
    });

    const unsetResponse = await request(
      "/api/items/1",
      jsonRequest("PATCH", { location_id: null }),
    );
    expect(await unsetResponse.json()).toMatchObject({ location_id: null });
    expect(
      (
        await request(
          "/api/items/999",
          jsonRequest("PATCH", { is_favorite: true }),
        )
      ).status,
    ).toBe(404);
  });
});

describe("locations API", () => {
  it("場所を登録し、重複名を拒否する", async () => {
    const created = await request(
      "/api/locations",
      jsonRequest("POST", { name: " 倉庫 " }),
    );
    expect(created.status).toBe(201);
    expect(await created.json()).toMatchObject({ name: "倉庫" });

    const duplicate = await request(
      "/api/locations",
      jsonRequest("POST", { name: "倉庫" }),
    );
    expect(duplicate.status).toBe(400);
  });

  it("場所の名前・ジャンル・アイコンを変更する", async () => {
    const locationId = addLocation();
    const response = await request(
      `/api/locations/${locationId}`,
      jsonRequest("PATCH", {
        name: "本社オフィス",
        genre: "office",
        icon: "office",
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      id: locationId,
      name: "本社オフィス",
      genre: "office",
      icon: "office",
    });
    expect(
      (
        await request(
          `/api/locations/${locationId}`,
          jsonRequest("PATCH", {
            name: "本社オフィス",
            genre: "invalid",
            icon: "office",
          }),
        )
      ).status,
    ).toBe(400);
  });

  it("場所削除時に品目を未設定にする", async () => {
    const locationId = addLocation();
    addItem({
      name: "品目",
      price: 1,
      createdAt: "2026-01-01T00:00:00Z",
      locationId,
    });

    const response = await request(
      `/api/locations/${locationId}`,
      jsonRequest("DELETE", { action: "unset" }),
    );
    expect(await response.json()).toEqual({ affected_item_count: 1 });
    expect(
      database.prepare("SELECT location_id FROM items WHERE id = 1").get(),
    ).toMatchObject({ location_id: null });
  });

  it("場所削除時に品目を一括移動する", async () => {
    const sourceId = addLocation("移動元");
    const targetId = addLocation("移動先");
    addItem({
      name: "品目",
      price: 1,
      createdAt: "2026-01-01T00:00:00Z",
      locationId: sourceId,
    });

    const response = await request(
      `/api/locations/${sourceId}`,
      jsonRequest("DELETE", { action: "move", target_location_id: targetId }),
    );
    expect(response.status).toBe(200);
    expect(
      database.prepare("SELECT location_id FROM items WHERE id = 1").get(),
    ).toMatchObject({
      location_id: targetId,
    });
  });

  it("同じ場所への移動を拒否して変更をロールバックする", async () => {
    const locationId = addLocation();
    addItem({
      name: "品目",
      price: 1,
      createdAt: "2026-01-01T00:00:00Z",
      locationId,
    });

    const response = await request(
      `/api/locations/${locationId}`,
      jsonRequest("DELETE", { action: "move", target_location_id: locationId }),
    );
    expect(response.status).toBe(400);
    expect(
      database.prepare("SELECT 1 FROM locations WHERE id = ?").get(locationId),
    ).toBeDefined();
    expect(
      database.prepare("SELECT location_id FROM items WHERE id = 1").get(),
    ).toMatchObject({
      location_id: locationId,
    });
  });
});
