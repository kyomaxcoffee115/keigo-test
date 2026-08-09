import { cors } from "hono/cors";
import { Hono } from "hono";

import type { AppDatabase } from "./database.js";
import { ApiError, parsePositiveId } from "./errors.js";

type JsonObject = Record<string, unknown>;
type SortKey = "id" | "createdAt" | "name" | "price" | "location";
type SortOrder = "asc" | "desc";

const LOCATION_GENRES = new Set([
  "office",
  "warehouse",
  "shelf",
  "store",
  "other",
]);
const LOCATION_ICONS = new Set(["office", "box", "shelf", "store", "pin"]);
const locationSelect =
  "SELECT id, name, genre, icon, created_at FROM locations";

const SORT_EXPRESSIONS: Record<SortKey, string> = {
  id: "i.id",
  createdAt: "i.created_at",
  name: "i.name COLLATE NOCASE",
  price: "i.price",
  location: "COALESCE(l.name, '未設定') COLLATE NOCASE",
};

const itemSelect = `
  SELECT i.id, i.name, i.price, i.comment, i.created_at, i.is_favorite, i.location_id
  FROM items i
  LEFT JOIN locations l ON l.id = i.location_id
`;

const serializeItem = (row: Record<string, unknown> | undefined) => {
  if (!row) return undefined;
  return { ...row, is_favorite: row.is_favorite === 1 };
};

const parseJsonBody = async (request: {
  json: () => Promise<unknown>;
}): Promise<JsonObject> => {
  try {
    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new Error("invalid body");
    return body as JsonObject;
  } catch {
    throw new ApiError(400, "JSON形式のリクエスト本文を指定してください。");
  }
};

const locationExists = (database: AppDatabase, locationId: number): boolean =>
  database.prepare("SELECT 1 FROM locations WHERE id = ?").get(locationId) !==
  undefined;

const getItem = (database: AppDatabase, itemId: number) =>
  serializeItem(database.prepare(`${itemSelect} WHERE i.id = ?`).get(itemId));

const ensureItemExists = (database: AppDatabase, itemId: number) => {
  if (!getItem(database, itemId))
    throw new ApiError(404, "対象の品目が見つかりませんでした。");
};

const readLocationId = (body: JsonObject): number | null => {
  const value = "location_id" in body ? body.location_id : body.locationId;
  if (value === null) return null;
  if (!Number.isSafeInteger(value) || Number(value) <= 0) {
    throw new ApiError(400, "場所IDが正しくありません。");
  }
  return Number(value);
};

const readLocationAppearance = (body: JsonObject) => {
  const genre = body.genre ?? "other";
  const icon = body.icon ?? "pin";
  if (typeof genre !== "string" || !LOCATION_GENRES.has(genre)) {
    throw new ApiError(400, "場所ジャンルが正しくありません。");
  }
  if (typeof icon !== "string" || !LOCATION_ICONS.has(icon)) {
    throw new ApiError(400, "場所アイコンが正しくありません。");
  }
  return { genre, icon };
};

const escapeLike = (value: string) => value.replace(/[\\%_]/g, "\\$&");

export const createApp = (database: AppDatabase) => {
  const app = new Hono();

  app.use(
    "/api/*",
    cors({
      origin: process.env.FRONTEND_ORIGIN ?? "http://localhost:5173",
      allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
      allowHeaders: ["Content-Type"],
    }),
  );

  app.get("/api/items", (context) => {
    const sortValue = context.req.query("sort") ?? "id";
    const orderValue = context.req.query("order") ?? "asc";
    const locationValue = context.req.query("locationId");
    const favoriteValue = context.req.query("favorite");
    const searchValue = context.req.query("search")?.trim() ?? "";
    const pageValue = context.req.query("page");
    const pageSizeValue = context.req.query("pageSize");

    if (!(sortValue in SORT_EXPRESSIONS)) {
      throw new ApiError(400, "並べ替え項目が正しくありません。");
    }
    if (orderValue !== "asc" && orderValue !== "desc") {
      throw new ApiError(400, "並べ替え順が正しくありません。");
    }
    if (favoriteValue !== undefined && favoriteValue !== "true") {
      throw new ApiError(400, "お気に入り絞り込みの値が正しくありません。");
    }
    if (searchValue.length > 100) {
      throw new ApiError(
        400,
        "検索キーワードは100文字以内で入力してください。",
      );
    }

    const paginationRequested =
      pageValue !== undefined || pageSizeValue !== undefined;
    const page = pageValue === undefined ? 1 : Number(pageValue);
    const pageSize = pageSizeValue === undefined ? 10 : Number(pageSizeValue);
    if (!Number.isSafeInteger(page) || page < 1) {
      throw new ApiError(400, "ページ番号が正しくありません。");
    }
    if (pageSize !== 10 && pageSize !== 30) {
      throw new ApiError(400, "表示件数は10件または30件を指定してください。");
    }

    const where: string[] = [];
    const parameters: Array<string | number> = [];
    if (locationValue === "unset") {
      where.push("i.location_id IS NULL");
    } else if (locationValue !== undefined) {
      const locationId = parsePositiveId(locationValue, "場所ID");
      if (!locationExists(database, locationId)) {
        throw new ApiError(404, "選択した場所が見つかりませんでした。");
      }
      where.push("i.location_id = ?");
      parameters.push(locationId);
    }
    if (favoriteValue === "true") where.push("i.is_favorite = 1");
    if (searchValue) {
      where.push("(i.name LIKE ? ESCAPE '\\' OR i.comment LIKE ? ESCAPE '\\')");
      const pattern = `%${escapeLike(searchValue)}%`;
      parameters.push(pattern, pattern);
    }

    const sortKey = sortValue as SortKey;
    const sortOrder = orderValue as SortOrder;
    const whereClause = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
    const paginationClause = paginationRequested ? "LIMIT ? OFFSET ?" : "";
    const queryParameters = paginationRequested
      ? [...parameters, pageSize, (page - 1) * pageSize]
      : parameters;
    const sql = `${itemSelect}
      ${whereClause}
      ORDER BY ${SORT_EXPRESSIONS[sortKey]} ${sortOrder.toUpperCase()}, i.id ASC
      ${paginationClause}`;
    const items = database
      .prepare(sql)
      .all(...queryParameters)
      .map(serializeItem);
    if (!paginationRequested) return context.json(items);

    const total = Number(
      database
        .prepare(`SELECT COUNT(*) AS count FROM items i ${whereClause}`)
        .get(...parameters)?.count ?? 0,
    );
    return context.json({
      items,
      total,
      page,
      page_size: pageSize,
      total_pages: Math.max(1, Math.ceil(total / pageSize)),
    });
  });

  app.post("/api/items", async (context) => {
    const body = await parseJsonBody(context.req);
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const comment = body.comment === undefined ? "" : body.comment;

    if (!name || name.length > 100) {
      throw new ApiError(400, "品目名は1〜100文字で入力してください。");
    }
    if (!Number.isSafeInteger(body.price) || Number(body.price) < 0) {
      throw new ApiError(400, "金額は0以上の整数で入力してください。");
    }
    if (typeof comment !== "string" || comment.length > 500) {
      throw new ApiError(400, "コメントは500文字以内で入力してください。");
    }

    const hasLocation = "location_id" in body || "locationId" in body;
    const locationId = hasLocation ? readLocationId(body) : null;
    if (locationId !== null && !locationExists(database, locationId)) {
      throw new ApiError(404, "選択した場所が見つかりませんでした。");
    }

    const result = database
      .prepare(
        "INSERT INTO items (name, price, comment, location_id) VALUES (?, ?, ?, ?)",
      )
      .run(name, Number(body.price), comment.trim(), locationId);
    return context.json(getItem(database, Number(result.lastInsertRowid)), 201);
  });

  app.patch("/api/items/:id", async (context) => {
    const itemId = parsePositiveId(context.req.param("id"), "品目ID");
    const body = await parseJsonBody(context.req);
    ensureItemExists(database, itemId);

    const hasFavorite = "is_favorite" in body || "isFavorite" in body;
    const hasLocation = "location_id" in body || "locationId" in body;
    if (!hasFavorite && !hasLocation) {
      throw new ApiError(400, "変更する項目を指定してください。");
    }

    const favorite = hasFavorite
      ? "is_favorite" in body
        ? body.is_favorite
        : body.isFavorite
      : undefined;
    if (hasFavorite && typeof favorite !== "boolean") {
      throw new ApiError(400, "お気に入りの値が正しくありません。");
    }

    let locationId: number | null | undefined;
    if (hasLocation) {
      locationId = readLocationId(body);
      if (locationId !== null && !locationExists(database, locationId)) {
        throw new ApiError(404, "選択した場所が見つかりませんでした。");
      }
    }

    if (typeof favorite === "boolean") {
      database
        .prepare("UPDATE items SET is_favorite = ? WHERE id = ?")
        .run(favorite ? 1 : 0, itemId);
    }
    if (locationId !== undefined) {
      database
        .prepare("UPDATE items SET location_id = ? WHERE id = ?")
        .run(locationId, itemId);
    }

    return context.json(getItem(database, itemId));
  });

  app.delete("/api/items/:id", (context) => {
    const itemId = parsePositiveId(context.req.param("id"), "品目ID");
    const result = database
      .prepare("DELETE FROM items WHERE id = ?")
      .run(itemId);
    if (result.changes === 0) {
      throw new ApiError(404, "対象の品目が見つかりませんでした。");
    }
    return context.body(null, 204);
  });

  app.get("/api/locations", (context) => {
    const locations = database
      .prepare(`${locationSelect} ORDER BY name COLLATE NOCASE ASC, id ASC`)
      .all();
    return context.json(locations);
  });

  app.post("/api/locations", async (context) => {
    const body = await parseJsonBody(context.req);
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name || name.length > 50) {
      throw new ApiError(400, "場所名は1〜50文字で入力してください。");
    }
    const { genre, icon } = readLocationAppearance(body);
    if (
      database
        .prepare("SELECT 1 FROM locations WHERE name = ? COLLATE NOCASE")
        .get(name)
    ) {
      throw new ApiError(400, "同じ名前の場所がすでに登録されています。");
    }

    const result = database
      .prepare("INSERT INTO locations (name, genre, icon) VALUES (?, ?, ?)")
      .run(name, genre, icon);
    const location = database
      .prepare(`${locationSelect} WHERE id = ?`)
      .get(Number(result.lastInsertRowid));
    return context.json(location, 201);
  });

  app.patch("/api/locations/:id", async (context) => {
    const locationId = parsePositiveId(context.req.param("id"), "場所ID");
    const body = await parseJsonBody(context.req);
    if (!locationExists(database, locationId)) {
      throw new ApiError(404, "対象の場所が見つかりませんでした。");
    }

    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name || name.length > 50) {
      throw new ApiError(400, "場所名は1〜50文字で入力してください。");
    }
    const { genre, icon } = readLocationAppearance(body);
    if (
      database
        .prepare(
          "SELECT 1 FROM locations WHERE name = ? COLLATE NOCASE AND id <> ?",
        )
        .get(name, locationId)
    ) {
      throw new ApiError(400, "同じ名前の場所がすでに登録されています。");
    }

    database
      .prepare(
        "UPDATE locations SET name = ?, genre = ?, icon = ? WHERE id = ?",
      )
      .run(name, genre, icon, locationId);
    return context.json(
      database.prepare(`${locationSelect} WHERE id = ?`).get(locationId),
    );
  });

  app.delete("/api/locations/:id", async (context) => {
    const locationId = parsePositiveId(context.req.param("id"), "場所ID");
    const body = await parseJsonBody(context.req);
    if (body.action !== "unset" && body.action !== "move") {
      throw new ApiError(400, "削除時の品目の扱いを指定してください。");
    }

    database.exec("BEGIN IMMEDIATE");
    try {
      if (!locationExists(database, locationId)) {
        throw new ApiError(404, "対象の場所が見つかりませんでした。");
      }

      let targetLocationId: number | null = null;
      if (body.action === "move") {
        targetLocationId = parsePositiveId(
          String(body.target_location_id ?? ""),
          "移動先の場所ID",
        );
        if (targetLocationId === locationId) {
          throw new ApiError(
            400,
            "削除する場所と異なる移動先を選択してください。",
          );
        }
        if (!locationExists(database, targetLocationId)) {
          throw new ApiError(404, "移動先の場所が見つかりませんでした。");
        }
      }

      const affectedItemCount = Number(
        database
          .prepare("SELECT COUNT(*) AS count FROM items WHERE location_id = ?")
          .get(locationId)?.count ?? 0,
      );
      database
        .prepare("UPDATE items SET location_id = ? WHERE location_id = ?")
        .run(targetLocationId, locationId);
      database.prepare("DELETE FROM locations WHERE id = ?").run(locationId);
      database.exec("COMMIT");
      return context.json({ affected_item_count: affectedItemCount });
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  });

  app.notFound((context) =>
    context.json({ error: "APIが見つかりませんでした。" }, 404),
  );
  app.onError((error, context) => {
    if (error instanceof ApiError)
      return context.json({ error: error.message }, error.status);
    console.error(error);
    return context.json({ error: "サーバーでエラーが発生しました。" }, 500);
  });

  return app;
};
