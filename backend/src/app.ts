import { cors } from "hono/cors";
import { Hono } from "hono";
import { mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";

import type { AppDatabase } from "./database.js";
import { ApiError, parsePositiveId } from "./errors.js";
import {
  createSession,
  deleteSession,
  hashPassword,
  invalidateUserSessions,
  publicUser,
  readCookie,
  recordAudit,
  requireRole,
  requireUser,
  sessionCookie,
  sessionUser,
  validateCredentials,
  verifyPassword,
} from "./auth.js";
import { csvObjects, csvText } from "./csv.js";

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
const AVATAR_KEYS = new Set(["cat", "dog", "rabbit", "fox", "bear", "penguin", "chicken"]);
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
  SELECT i.id, i.name, i.price, i.comment, i.created_at, i.is_favorite, i.location_id,
    COALESCE((SELECT SUM(b.quantity) FROM inventory_balances b WHERE b.item_id = i.id), 0) AS total_quantity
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
  database.prepare("SELECT 1 FROM locations WHERE id = ? AND archived_at IS NULL").get(locationId) !==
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
      credentials: true,
    }),
  );

  app.post("/api/auth/signup", async (context) => {
    const body = await parseJsonBody(context.req);
    validateCredentials(body.user_id, body.password, body.display_name);
    const userId = String(body.user_id).trim();
    if (database.prepare("SELECT 1 FROM users WHERE user_id = ? COLLATE NOCASE").get(userId))
      throw new ApiError(409, "そのユーザーIDはすでに申請されています。");
    const { hash, salt } = await hashPassword(String(body.password));
    const result = database.prepare("INSERT INTO users (user_id, display_name, password_hash, password_salt) VALUES (?, ?, ?, ?)")
      .run(userId, String(body.display_name).trim(), hash, salt);
    recordAudit(database, null, "signup", "user", Number(result.lastInsertRowid));
    return context.json({ message: "利用申請を受け付けました。管理者の承認後にログインできます。" }, 201);
  });

  app.post("/api/auth/login", async (context) => {
    const body = await parseJsonBody(context.req);
    if (typeof body.user_id !== "string" || typeof body.password !== "string")
      throw new ApiError(400, "ユーザーIDとパスワードを入力してください。");
    const row = database.prepare("SELECT * FROM users WHERE user_id = ? COLLATE NOCASE").get(body.user_id.trim()) as Record<string, unknown> | undefined;
    if (!row || !(await verifyPassword(body.password, String(row.password_salt), String(row.password_hash)))) {
      recordAudit(database, null, "login_failed", "user", undefined, { user_id: body.user_id.trim() });
      throw new ApiError(401, "ユーザーIDまたはパスワードが正しくありません。");
    }
    if (row.status !== "active") throw new ApiError(403, row.status === "pending" ? "このアカウントは承認待ちです。" : "このアカウントは利用できません。");
    const user = publicUser(row);
    const token = createSession(database, user.id);
    database.prepare("UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?").run(new Date().toISOString(), new Date().toISOString(), user.id);
    recordAudit(database, user.id, "login", "user", user.id);
    context.header("Set-Cookie", sessionCookie(token));
    return context.json({ user });
  });

  app.post("/api/auth/logout", (context) => {
    const user = sessionUser(database, context.req.header("Cookie"));
    deleteSession(database, readCookie(context.req.header("Cookie"), "cinekyu_session"));
    if (user) recordAudit(database, user.id, "logout", "user", user.id);
    context.header("Set-Cookie", sessionCookie("", 0));
    return context.body(null, 204);
  });

  app.get("/api/auth/me", (context) => context.json({ user: requireUser(database, context.req.header("Cookie")) }));

  app.patch("/api/auth/me/avatar", async (context) => {
    const user = requireUser(database, context.req.header("Cookie"));
    const body = await parseJsonBody(context.req);
    if (typeof body.avatar_key !== "string" || !AVATAR_KEYS.has(body.avatar_key)) {
      throw new ApiError(400, "動物アイコンが正しくありません。");
    }
    database.prepare("UPDATE users SET avatar_key = ?, updated_at = ? WHERE id = ?")
      .run(body.avatar_key, new Date().toISOString(), user.id);
    recordAudit(database, user.id, "change_avatar", "user", user.id, { avatar_key: body.avatar_key });
    const row = database.prepare("SELECT * FROM users WHERE id = ?").get(user.id) as Record<string, unknown>;
    return context.json({ user: publicUser(row) });
  });

  app.post("/api/auth/change-password", async (context) => {
    const user = requireUser(database, context.req.header("Cookie"));
    const body = await parseJsonBody(context.req);
    if (typeof body.current_password !== "string" || typeof body.new_password !== "string")
      throw new ApiError(400, "現在のパスワードと新しいパスワードを入力してください。");
    const row = database.prepare("SELECT password_hash, password_salt FROM users WHERE id = ?").get(user.id) as Record<string, unknown>;
    if (!(await verifyPassword(body.current_password, String(row.password_salt), String(row.password_hash))))
      throw new ApiError(401, "現在のパスワードが正しくありません。");
    validateCredentials(user.user_id, body.new_password);
    const { hash, salt } = await hashPassword(body.new_password);
    database.prepare("UPDATE users SET password_hash = ?, password_salt = ?, must_change_password = 0, updated_at = ? WHERE id = ?").run(hash, salt, new Date().toISOString(), user.id);
    invalidateUserSessions(database, user.id);
    const token = createSession(database, user.id);
    recordAudit(database, user.id, "change_password", "user", user.id);
    context.header("Set-Cookie", sessionCookie(token));
    return context.json({ message: "パスワードを変更しました。" });
  });

  app.use("/api/*", async (context, next) => {
    if (context.req.path.startsWith("/api/auth/")) return next();
    if (process.env.NODE_ENV === "test" || process.env.VITEST) return next();
    const origin = context.req.header("Origin");
    const allowedOrigin = process.env.FRONTEND_ORIGIN ?? "http://localhost:5173";
    if (!["GET", "HEAD", "OPTIONS"].includes(context.req.method) && origin && origin !== allowedOrigin)
      throw new ApiError(403, "許可されていない送信元です。");
    const user = requireUser(database, context.req.header("Cookie"));
    if (user.must_change_password)
      throw new ApiError(403, "パスワード変更後に操作を続けてください。");
    await next();
  });

  const operator = (context: { req: { header: (name: string) => string | undefined } }) =>
    requireRole(database, context.req.header("Cookie"), ["admin", "operator"]);
  const admin = (context: { req: { header: (name: string) => string | undefined } }) =>
    requireRole(database, context.req.header("Cookie"), ["admin"]);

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

    const where: string[] = ["i.archived_at IS NULL"];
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
    const actor = operator(context);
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
    recordAudit(database, actor.id, "create", "item", Number(result.lastInsertRowid));
    return context.json(getItem(database, Number(result.lastInsertRowid)), 201);
  });

  app.patch("/api/items/:id", async (context) => {
    const actor = operator(context);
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

    recordAudit(database, actor.id, "update", "item", itemId);

    return context.json(getItem(database, itemId));
  });

  app.delete("/api/items/:id", (context) => {
    const actor = operator(context);
    const itemId = parsePositiveId(context.req.param("id"), "品目ID");
    const hasHistory = database.prepare("SELECT 1 FROM stock_movements WHERE item_id = ? LIMIT 1").get(itemId);
    const result = hasHistory
      ? database.prepare("UPDATE items SET archived_at = ?, updated_at = ? WHERE id = ? AND archived_at IS NULL").run(new Date().toISOString(), new Date().toISOString(), itemId)
      : database.prepare("DELETE FROM items WHERE id = ?").run(itemId);
    if (result.changes === 0) {
      throw new ApiError(404, "対象の品目が見つかりませんでした。");
    }
    recordAudit(database, actor.id, hasHistory ? "archive" : "delete", "item", itemId);
    return context.body(null, 204);
  });

  app.get("/api/locations", (context) => {
    const locations = database
      .prepare(`${locationSelect} WHERE archived_at IS NULL ORDER BY name COLLATE NOCASE ASC, id ASC`)
      .all();
    return context.json(locations);
  });

  app.post("/api/locations", async (context) => {
    const actor = operator(context);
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
    recordAudit(database, actor.id, "create", "location", Number(result.lastInsertRowid));
    return context.json(location, 201);
  });

  app.patch("/api/locations/:id", async (context) => {
    const actor = operator(context);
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
    recordAudit(database, actor.id, "update", "location", locationId);
    return context.json(
      database.prepare(`${locationSelect} WHERE id = ?`).get(locationId),
    );
  });

  app.delete("/api/locations/:id", async (context) => {
    const actor = operator(context);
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
      const stockRows = database.prepare("SELECT item_id, quantity FROM inventory_balances WHERE location_id = ? AND quantity > 0").all(locationId) as Array<{ item_id: number; quantity: number }>;
      if (stockRows.length > 0 && targetLocationId === null) {
        throw new ApiError(400, "在庫が残っている場所は、移動先を指定してアーカイブしてください。");
      }
      if (targetLocationId !== null) {
        for (const stock of stockRows) {
          const quantity = stock.quantity;
          database.prepare("UPDATE inventory_balances SET quantity = 0, updated_at = ? WHERE item_id = ? AND location_id = ?").run(new Date().toISOString(), stock.item_id, locationId);
          database.prepare("INSERT INTO inventory_balances (item_id, location_id, quantity, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(item_id, location_id) DO UPDATE SET quantity = quantity + excluded.quantity, updated_at = excluded.updated_at").run(stock.item_id, targetLocationId, quantity, new Date().toISOString());
          database.prepare("INSERT INTO stock_movements (item_id, movement_type, quantity, from_location_id, to_location_id, reason, actor_user_id) VALUES (?, 'transfer', ?, ?, ?, ?, ?)").run(stock.item_id, quantity, locationId, targetLocationId, "場所アーカイブに伴う在庫移動", actor.id);
        }
      }
      const hasHistory = database.prepare("SELECT 1 FROM stock_movements WHERE from_location_id = ? OR to_location_id = ? LIMIT 1").get(locationId, locationId);
      if (hasHistory) database.prepare("UPDATE locations SET archived_at = ?, updated_at = ? WHERE id = ?").run(new Date().toISOString(), new Date().toISOString(), locationId);
      else database.prepare("DELETE FROM locations WHERE id = ?").run(locationId);
      database.exec("COMMIT");
      recordAudit(database, actor.id, hasHistory ? "archive" : "delete", "location", locationId);
      return context.json({ affected_item_count: affectedItemCount });
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  });

  app.get("/api/dashboard", (context) => {
    const user = requireUser(database, context.req.header("Cookie"));
    const scalar = (sql: string) => Number(database.prepare(sql).get()?.count ?? 0);
    const dashboard: Record<string, unknown> = {
      item_count: scalar("SELECT COUNT(*) AS count FROM items WHERE archived_at IS NULL"),
      inventory_quantity: scalar("SELECT COALESCE(SUM(quantity), 0) AS count FROM inventory_balances"),
      low_stock_count: scalar("SELECT COUNT(*) AS count FROM items i WHERE i.archived_at IS NULL AND i.reorder_point > 0 AND COALESCE((SELECT SUM(quantity) FROM inventory_balances b WHERE b.item_id = i.id), 0) <= i.reorder_point"),
      open_stocktake_count: scalar("SELECT COUNT(*) AS count FROM stocktakes WHERE status = 'counting'"),
      open_purchase_order_count: scalar("SELECT COUNT(*) AS count FROM purchase_orders WHERE status IN ('ordered', 'partially_received')"),
      recent_audits: database.prepare("SELECT a.*, u.display_name AS actor_name FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_user_id ORDER BY a.id DESC LIMIT 8").all(),
    };
    if (user.role === "admin") dashboard.pending_user_count = scalar("SELECT COUNT(*) AS count FROM users WHERE status = 'pending'");
    return context.json(dashboard);
  });

  app.get("/api/admin/users", (context) => {
    admin(context);
    return context.json(database.prepare("SELECT id, user_id, display_name, role, status, must_change_password, last_login_at, created_at FROM users ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, id ASC").all().map((row) => ({ ...row, must_change_password: Number((row as Record<string, unknown>).must_change_password) === 1 })));
  });

  app.patch("/api/admin/users/:id", async (context) => {
    const actor = admin(context);
    const userId = parsePositiveId(context.req.param("id"), "ユーザーID");
    const body = await parseJsonBody(context.req);
    const target = database.prepare("SELECT * FROM users WHERE id = ?").get(userId) as Record<string, unknown> | undefined;
    if (!target) throw new ApiError(404, "対象のアカウントが見つかりませんでした。");
    const status = String(body.status ?? target.status);
    const role = String(body.role ?? target.role);
    if (!["pending", "active", "suspended", "rejected"].includes(String(status))) throw new ApiError(400, "アカウント状態が正しくありません。");
    if (!["admin", "operator", "viewer"].includes(String(role))) throw new ApiError(400, "権限が正しくありません。");
    if (userId === actor.id && status !== "active") throw new ApiError(400, "自分自身を停止・却下することはできません。");
    database.prepare("UPDATE users SET status = ?, role = ?, updated_at = ? WHERE id = ?").run(status, role, new Date().toISOString(), userId);
    if (status !== "active") invalidateUserSessions(database, userId);
    recordAudit(database, actor.id, "update_account", "user", userId, { status, role });
    return context.json(publicUser(database.prepare("SELECT * FROM users WHERE id = ?").get(userId) as Record<string, unknown>));
  });

  app.post("/api/admin/users/:id/reset-password", async (context) => {
    const actor = admin(context);
    const userId = parsePositiveId(context.req.param("id"), "ユーザーID");
    const body = await parseJsonBody(context.req);
    const target = database.prepare("SELECT user_id FROM users WHERE id = ?").get(userId) as Record<string, unknown> | undefined;
    if (!target) throw new ApiError(404, "対象のアカウントが見つかりませんでした。");
    validateCredentials(target.user_id, body.temporary_password);
    const { hash, salt } = await hashPassword(String(body.temporary_password));
    database.prepare("UPDATE users SET password_hash = ?, password_salt = ?, must_change_password = 1, updated_at = ? WHERE id = ?").run(hash, salt, new Date().toISOString(), userId);
    invalidateUserSessions(database, userId);
    recordAudit(database, actor.id, "reset_password", "user", userId);
    return context.json({ message: "仮パスワードを設定しました。" });
  });

  app.get("/api/inventory", (context) => {
    const locationId = context.req.query("locationId");
    const params: number[] = [];
    let where = "WHERE i.archived_at IS NULL AND l.archived_at IS NULL";
    if (locationId !== undefined) { const id = parsePositiveId(locationId, "場所ID"); where += " AND b.location_id = ?"; params.push(id); }
    return context.json(database.prepare(`SELECT b.item_id, i.name AS item_name, i.price, i.reorder_point, b.location_id, l.name AS location_name, l.icon AS location_icon, b.quantity, b.updated_at FROM inventory_balances b JOIN items i ON i.id = b.item_id JOIN locations l ON l.id = b.location_id ${where} ORDER BY i.id ASC, l.name COLLATE NOCASE ASC`).all(...params));
  });

  app.get("/api/stock-movements", (context) => {
    const limit = Math.min(Number(context.req.query("limit") ?? 100), 200);
    return context.json(database.prepare(`SELECT m.*, i.name AS item_name, f.name AS from_location_name, t.name AS to_location_name, u.display_name AS actor_name FROM stock_movements m JOIN items i ON i.id = m.item_id LEFT JOIN locations f ON f.id = m.from_location_id LEFT JOIN locations t ON t.id = m.to_location_id LEFT JOIN users u ON u.id = m.actor_user_id ORDER BY m.id DESC LIMIT ?`).all(limit));
  });

  app.post("/api/stock-movements", async (context) => {
    const actor = operator(context);
    const body = await parseJsonBody(context.req);
    const itemId = parsePositiveId(String(body.item_id ?? ""), "品目ID");
    const quantity = Number(body.quantity);
    const type = String(body.movement_type);
    if (!["receipt", "issue", "transfer", "adjustment"].includes(type) || !Number.isSafeInteger(quantity) || quantity <= 0)
      throw new ApiError(400, "移動種別と数量が正しくありません。");
    const fromId = body.from_location_id === undefined || body.from_location_id === null ? null : parsePositiveId(String(body.from_location_id), "移動元場所ID");
    const toId = body.to_location_id === undefined || body.to_location_id === null ? null : parsePositiveId(String(body.to_location_id), "移動先場所ID");
    if (!database.prepare("SELECT 1 FROM items WHERE id = ? AND archived_at IS NULL").get(itemId)) throw new ApiError(404, "対象の品目が見つかりませんでした。");
    if ((type === "receipt" && !toId) || (type === "issue" && !fromId) || (type === "transfer" && (!fromId || !toId || fromId === toId)) || (type === "adjustment" && !fromId && !toId)) throw new ApiError(400, "移動元・移動先の指定が正しくありません。");
    for (const id of [fromId, toId]) if (id && !locationExists(database, id)) throw new ApiError(404, "対象の場所が見つかりませんでした。");
    database.exec("BEGIN IMMEDIATE");
    try {
      if (fromId) {
        const current = Number(database.prepare("SELECT quantity FROM inventory_balances WHERE item_id = ? AND location_id = ?").get(itemId, fromId)?.quantity ?? 0);
        if (current < quantity) throw new ApiError(400, "在庫数を超える出庫・移動はできません。");
        database.prepare("UPDATE inventory_balances SET quantity = quantity - ?, updated_at = ? WHERE item_id = ? AND location_id = ?").run(quantity, new Date().toISOString(), itemId, fromId);
      }
      if (toId) database.prepare("INSERT INTO inventory_balances (item_id, location_id, quantity, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(item_id, location_id) DO UPDATE SET quantity = quantity + excluded.quantity, updated_at = excluded.updated_at").run(itemId, toId, quantity, new Date().toISOString());
      const result = database.prepare("INSERT INTO stock_movements (item_id, movement_type, quantity, from_location_id, to_location_id, reason, actor_user_id) VALUES (?, ?, ?, ?, ?, ?, ?)").run(itemId, type, quantity, fromId, toId, typeof body.reason === "string" ? body.reason.trim().slice(0, 500) : "", actor.id);
      recordAudit(database, actor.id, "stock_movement", "stock_movement", Number(result.lastInsertRowid), { type, item_id: itemId, quantity });
      database.exec("COMMIT");
      return context.json({ id: Number(result.lastInsertRowid) }, 201);
    } catch (error) { database.exec("ROLLBACK"); throw error; }
  });

  app.get("/api/stocktakes", (context) => context.json(database.prepare(`SELECT s.*, l.name AS location_name, u.display_name AS created_by_name FROM stocktakes s JOIN locations l ON l.id = s.location_id LEFT JOIN users u ON u.id = s.created_by ORDER BY s.id DESC`).all()));

  app.post("/api/stocktakes", async (context) => {
    const actor = operator(context);
    const body = await parseJsonBody(context.req);
    const locationId = parsePositiveId(String(body.location_id ?? ""), "場所ID");
    if (!locationExists(database, locationId)) throw new ApiError(404, "対象の場所が見つかりませんでした。");
    database.exec("BEGIN IMMEDIATE");
    try {
      const result = database.prepare("INSERT INTO stocktakes (location_id, created_by) VALUES (?, ?)").run(locationId, actor.id);
      const stocktakeId = Number(result.lastInsertRowid);
      const balances = database.prepare("SELECT item_id, quantity FROM inventory_balances WHERE location_id = ?").all(locationId) as Array<{ item_id: number; quantity: number }>;
      const line = database.prepare("INSERT INTO stocktake_lines (stocktake_id, item_id, expected_quantity) VALUES (?, ?, ?)");
      for (const balance of balances) line.run(stocktakeId, balance.item_id, balance.quantity);
      recordAudit(database, actor.id, "create", "stocktake", stocktakeId, { location_id: locationId });
      database.exec("COMMIT");
      return context.json({ id: stocktakeId }, 201);
    } catch (error) { database.exec("ROLLBACK"); throw error; }
  });

  app.get("/api/stocktakes/:id", (context) => {
    const id = parsePositiveId(context.req.param("id"), "棚卸ID");
    const stocktake = database.prepare("SELECT s.*, l.name AS location_name FROM stocktakes s JOIN locations l ON l.id = s.location_id WHERE s.id = ?").get(id);
    if (!stocktake) throw new ApiError(404, "対象の棚卸が見つかりませんでした。");
    const lines = database.prepare("SELECT sl.*, i.name AS item_name FROM stocktake_lines sl JOIN items i ON i.id = sl.item_id WHERE sl.stocktake_id = ? ORDER BY i.id").all(id);
    return context.json({ ...(stocktake as Record<string, unknown>), lines });
  });

  app.patch("/api/stocktakes/:id", async (context) => {
    operator(context);
    const id = parsePositiveId(context.req.param("id"), "棚卸ID");
    const body = await parseJsonBody(context.req);
    if (!Array.isArray(body.lines)) throw new ApiError(400, "棚卸明細を指定してください。");
    const stocktake = database.prepare("SELECT status FROM stocktakes WHERE id = ?").get(id) as Record<string, unknown> | undefined;
    if (!stocktake) throw new ApiError(404, "対象の棚卸が見つかりませんでした。");
    if (stocktake.status !== "counting") throw new ApiError(400, "完了済みの棚卸は編集できません。");
    const update = database.prepare("UPDATE stocktake_lines SET counted_quantity = ? WHERE stocktake_id = ? AND item_id = ?");
    for (const line of body.lines) {
      if (!line || typeof line !== "object" || !Number.isSafeInteger((line as JsonObject).item_id) || !Number.isSafeInteger((line as JsonObject).counted_quantity) || Number((line as JsonObject).counted_quantity) < 0)
        throw new ApiError(400, "棚卸数量が正しくありません。");
      if (update.run(Number((line as JsonObject).counted_quantity), id, Number((line as JsonObject).item_id)).changes === 0) throw new ApiError(404, "対象の棚卸明細が見つかりませんでした。");
    }
    return context.json({ message: "棚卸数量を保存しました。" });
  });

  app.post("/api/stocktakes/:id/complete", (context) => {
    const actor = operator(context);
    const id = parsePositiveId(context.req.param("id"), "棚卸ID");
    database.exec("BEGIN IMMEDIATE");
    try {
      const stocktake = database.prepare("SELECT * FROM stocktakes WHERE id = ?").get(id) as Record<string, unknown> | undefined;
      if (!stocktake) throw new ApiError(404, "対象の棚卸が見つかりませんでした。");
      if (stocktake.status !== "counting") throw new ApiError(400, "この棚卸は確定できません。");
      const lines = database.prepare("SELECT item_id, expected_quantity, counted_quantity FROM stocktake_lines WHERE stocktake_id = ?").all(id) as Array<{ item_id: number; expected_quantity: number; counted_quantity: number | null }>;
      if (lines.some((line) => line.counted_quantity === null)) throw new ApiError(400, "すべての実数を入力してください。");
      for (const line of lines) {
        const expected = line.expected_quantity; const counted = Number(line.counted_quantity); const diff = counted - expected;
        if (!diff) continue;
        const stocktakeLocationId = Number(stocktake.location_id);
        database.prepare("INSERT INTO inventory_balances (item_id, location_id, quantity, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(item_id, location_id) DO UPDATE SET quantity = excluded.quantity, updated_at = excluded.updated_at").run(line.item_id, stocktakeLocationId, counted, new Date().toISOString());
        database.prepare("INSERT INTO stock_movements (item_id, movement_type, quantity, from_location_id, to_location_id, reason, actor_user_id) VALUES (?, 'stocktake', ?, ?, ?, ?, ?)").run(line.item_id, Math.abs(diff), diff < 0 ? stocktakeLocationId : null, diff > 0 ? stocktakeLocationId : null, `棚卸 #${id}`, actor.id);
      }
      database.prepare("UPDATE stocktakes SET status = 'completed', completed_by = ?, completed_at = ? WHERE id = ?").run(actor.id, new Date().toISOString(), id);
      recordAudit(database, actor.id, "complete", "stocktake", id);
      database.exec("COMMIT");
      return context.json({ message: "棚卸を確定しました。" });
    } catch (error) { database.exec("ROLLBACK"); throw error; }
  });

  app.get("/api/suppliers", (context) => context.json(database.prepare("SELECT * FROM suppliers ORDER BY name COLLATE NOCASE, id").all()));
  app.post("/api/suppliers", async (context) => {
    const actor = operator(context); const body = await parseJsonBody(context.req); const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name || name.length > 100 || (body.contact !== undefined && (typeof body.contact !== "string" || body.contact.length > 200))) throw new ApiError(400, "仕入先名または連絡先が正しくありません。");
    try { const result = database.prepare("INSERT INTO suppliers (name, contact) VALUES (?, ?)").run(name, typeof body.contact === "string" ? body.contact.trim() : ""); recordAudit(database, actor.id, "create", "supplier", Number(result.lastInsertRowid)); return context.json(database.prepare("SELECT * FROM suppliers WHERE id = ?").get(Number(result.lastInsertRowid)), 201); }
    catch { throw new ApiError(409, "同じ仕入先名がすでに登録されています。"); }
  });

  app.get("/api/purchase-orders", (context) => context.json(database.prepare("SELECT p.*, s.name AS supplier_name FROM purchase_orders p JOIN suppliers s ON s.id = p.supplier_id ORDER BY p.id DESC").all()));
  app.post("/api/purchase-orders", async (context) => {
    const actor = operator(context); const body = await parseJsonBody(context.req); const supplierId = parsePositiveId(String(body.supplier_id ?? ""), "仕入先ID");
    if (!database.prepare("SELECT 1 FROM suppliers WHERE id = ? AND is_active = 1").get(supplierId) || !Array.isArray(body.lines) || body.lines.length === 0) throw new ApiError(400, "仕入先または発注明細が正しくありません。");
    database.exec("BEGIN IMMEDIATE"); try {
      const result = database.prepare("INSERT INTO purchase_orders (supplier_id, note, created_by) VALUES (?, ?, ?)").run(supplierId, typeof body.note === "string" ? body.note.trim().slice(0, 500) : "", actor.id); const id = Number(result.lastInsertRowid);
      const insert = database.prepare("INSERT INTO purchase_order_lines (purchase_order_id, item_id, ordered_quantity) VALUES (?, ?, ?)"); const seen = new Set<number>();
      for (const raw of body.lines) { const line = raw as JsonObject; const itemId = parsePositiveId(String(line.item_id ?? ""), "品目ID"); const quantity = Number(line.quantity); if (!Number.isSafeInteger(quantity) || quantity <= 0 || seen.has(itemId) || !database.prepare("SELECT 1 FROM items WHERE id = ? AND archived_at IS NULL").get(itemId)) throw new ApiError(400, "発注明細が正しくありません。"); seen.add(itemId); insert.run(id, itemId, quantity); }
      recordAudit(database, actor.id, "create", "purchase_order", id); database.exec("COMMIT"); return context.json({ id }, 201);
    } catch (error) { database.exec("ROLLBACK"); throw error; }
  });

  app.post("/api/purchase-orders/:id/order", (context) => {
    const actor = operator(context); const id = parsePositiveId(context.req.param("id"), "発注ID");
    const result = database.prepare("UPDATE purchase_orders SET status = 'ordered', ordered_at = ? WHERE id = ? AND status = 'draft'").run(new Date().toISOString(), id);
    if (!result.changes) throw new ApiError(400, "下書き状態の発注だけを発注済みにできます。");
    recordAudit(database, actor.id, "order", "purchase_order", id); return context.json({ message: "発注済みにしました。" });
  });

  app.post("/api/purchase-orders/:id/receive", async (context) => {
    const actor = operator(context); const id = parsePositiveId(context.req.param("id"), "発注ID"); const body = await parseJsonBody(context.req);
    const lineId = parsePositiveId(String(body.purchase_order_line_id ?? ""), "発注明細ID"); const locationId = parsePositiveId(String(body.location_id ?? ""), "入荷先場所ID"); const quantity = Number(body.quantity);
    if (!Number.isSafeInteger(quantity) || quantity <= 0 || !locationExists(database, locationId)) throw new ApiError(400, "入荷数量または入荷先が正しくありません。");
    database.exec("BEGIN IMMEDIATE"); try {
      const line = database.prepare("SELECT l.item_id, l.ordered_quantity, l.received_quantity, p.status FROM purchase_order_lines l JOIN purchase_orders p ON p.id = l.purchase_order_id WHERE l.id = ? AND l.purchase_order_id = ?").get(lineId, id) as { item_id: number; ordered_quantity: number; received_quantity: number; status: string } | undefined;
      if (!line || !["ordered", "partially_received"].includes(line.status)) throw new ApiError(400, "この発注明細は入荷できません。");
      if (line.received_quantity + quantity > line.ordered_quantity) throw new ApiError(400, "発注数量を超えて入荷できません。");
      database.prepare("UPDATE purchase_order_lines SET received_quantity = received_quantity + ? WHERE id = ?").run(quantity, lineId);
      database.prepare("INSERT INTO purchase_receipts (purchase_order_line_id, location_id, quantity, received_by) VALUES (?, ?, ?, ?)").run(lineId, locationId, quantity, actor.id);
      database.prepare("INSERT INTO inventory_balances (item_id, location_id, quantity, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(item_id, location_id) DO UPDATE SET quantity = quantity + excluded.quantity, updated_at = excluded.updated_at").run(line.item_id, locationId, quantity, new Date().toISOString());
      database.prepare("INSERT INTO stock_movements (item_id, movement_type, quantity, to_location_id, reason, actor_user_id) VALUES (?, 'purchase_receipt', ?, ?, ?, ?)").run(line.item_id, quantity, locationId, `発注 #${id} 入荷`, actor.id);
      const outstanding = Number(database.prepare("SELECT COUNT(*) AS count FROM purchase_order_lines WHERE purchase_order_id = ? AND received_quantity < ordered_quantity").get(id)?.count ?? 0);
      database.prepare("UPDATE purchase_orders SET status = ? WHERE id = ?").run(outstanding === 0 ? "received" : "partially_received", id);
      recordAudit(database, actor.id, "receive", "purchase_order", id, { line_id: lineId, quantity }); database.exec("COMMIT"); return context.json({ message: "入荷を記録しました。" });
    } catch (error) { database.exec("ROLLBACK"); throw error; }
  });
  app.post("/api/purchase-orders/:id/cancel", (context) => {
    const actor = operator(context); const id = parsePositiveId(context.req.param("id"), "発注ID");
    const result = database.prepare("UPDATE purchase_orders SET status = 'cancelled' WHERE id = ? AND status IN ('draft', 'ordered')").run(id);
    if (!result.changes) throw new ApiError(400, "この発注はキャンセルできません。"); recordAudit(database, actor.id, "cancel", "purchase_order", id); return context.json({ message: "発注をキャンセルしました。" });
  });

  app.get("/api/audit-logs", (context) => {
    admin(context);
    return context.json(database.prepare("SELECT a.*, u.display_name AS actor_name FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_user_id ORDER BY a.id DESC LIMIT 300").all());
  });

  app.get("/api/csv/templates/:type", (context) => {
    const type = context.req.param("type");
    const headers = type === "items" ? ["id", "name", "price", "comment", "is_favorite", "reorder_point"] : type === "inventory" ? ["item_id", "item_name", "location_id", "location_name", "quantity"] : undefined;
    if (!headers) throw new ApiError(404, "CSV種別が見つかりませんでした。");
    context.header("Content-Type", "text/csv; charset=utf-8"); context.header("Content-Disposition", `attachment; filename=${type}-template.csv`); return context.body(csvText(headers, []));
  });
  app.get("/api/csv/exports/:type", (context) => {
    const type = context.req.param("type"); let headers: string[]; let rows: Array<Array<string | number | boolean | null>>;
    if (type === "items") { headers = ["id", "name", "price", "comment", "is_favorite", "reorder_point"]; rows = (database.prepare("SELECT id, name, price, comment, is_favorite, reorder_point FROM items WHERE archived_at IS NULL ORDER BY id").all() as Array<Record<string, unknown>>).map((row) => [Number(row.id), String(row.name), Number(row.price), String(row.comment), Number(row.is_favorite) === 1, Number(row.reorder_point)]); }
    else if (type === "inventory") { headers = ["item_id", "item_name", "location_id", "location_name", "quantity"]; rows = (database.prepare("SELECT b.item_id, i.name AS item_name, b.location_id, l.name AS location_name, b.quantity FROM inventory_balances b JOIN items i ON i.id=b.item_id JOIN locations l ON l.id=b.location_id WHERE i.archived_at IS NULL AND l.archived_at IS NULL ORDER BY b.item_id, b.location_id").all() as Array<Record<string, unknown>>).map((row) => [Number(row.item_id), String(row.item_name), Number(row.location_id), String(row.location_name), Number(row.quantity)]); }
    else throw new ApiError(404, "CSV種別が見つかりませんでした。");
    context.header("Content-Type", "text/csv; charset=utf-8"); context.header("Content-Disposition", `attachment; filename=${type}-${new Date().toISOString().slice(0, 10)}.csv`); return context.body(csvText(headers, rows));
  });
  app.post("/api/csv/imports/:type/preview", async (context) => {
    const actor = operator(context); const type = context.req.param("type");
    if (type !== "items" && type !== "inventory") throw new ApiError(404, "CSV種別が見つかりませんでした。");
    const form = await context.req.formData(); const file = form.get("file");
    if (!file || typeof file === "string" || file.size > 10 * 1024 * 1024) throw new ApiError(400, "10MB以下のCSVファイルを指定してください。");
    const headers = type === "items" ? ["id", "name", "price", "comment", "is_favorite", "reorder_point"] : ["item_id", "item_name", "location_id", "location_name", "quantity"];
    const rows = csvObjects(await file.text(), headers); const errors: string[] = []; const keys = new Set<string>(); let createCount = 0; let updateCount = 0;
    for (const row of rows) {
      const value = (key: string) => String(row[key] ?? "");
      const idValue = value("id"); const itemIdValue = value("item_id"); const locationIdValue = value("location_id");
      const key = type === "items" ? idValue : `${itemIdValue}:${locationIdValue}`;
      if (type === "items") {
        const name = value("name"); const price = value("price"); const reorderPoint = value("reorder_point"); const favorite = value("is_favorite"); const comment = value("comment");
        if (!name.trim() || name.trim().length > 100 || !/^\d+$/.test(price) || !/^\d+$/.test(reorderPoint) || !["true", "false", "0", "1"].includes(favorite) || comment.length > 500) errors.push(`${row.row_number}行目: 品目データが正しくありません。`);
        else if (idValue && (!/^\d+$/.test(idValue) || !database.prepare("SELECT 1 FROM items WHERE id = ?").get(Number(idValue)))) errors.push(`${row.row_number}行目: 更新対象の品目IDが見つかりません。`);
        else if (idValue) updateCount += 1; else createCount += 1;
      } else {
        const quantityValue = value("quantity");
        if (!/^\d+$/.test(itemIdValue) || !/^\d+$/.test(locationIdValue) || !/^\d+$/.test(quantityValue) || !database.prepare("SELECT 1 FROM items WHERE id = ? AND archived_at IS NULL").get(Number(itemIdValue)) || !locationExists(database, Number(locationIdValue))) errors.push(`${row.row_number}行目: 在庫データが正しくありません。`); else updateCount += 1;
      }
      if (key && keys.has(key)) errors.push(`${row.row_number}行目: 同じ更新キーが重複しています。`); keys.add(key);
    }
    if (errors.length) return context.json({ valid: false, errors, create_count: createCount, update_count: updateCount });
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString(); const result = { valid: true, errors: [], create_count: createCount, update_count: updateCount };
    const inserted = database.prepare("INSERT INTO csv_imports (import_type, payload, result, created_by, expires_at) VALUES (?, ?, ?, ?, ?)").run(type, JSON.stringify(rows), JSON.stringify(result), actor.id, expiresAt);
    return context.json({ import_id: Number(inserted.lastInsertRowid), ...result, expires_at: expiresAt });
  });
  app.post("/api/csv/imports/:id/commit", (context) => {
    const actor = operator(context); const id = parsePositiveId(context.req.param("id"), "取込ID");
    database.exec("BEGIN IMMEDIATE"); try {
      const entry = database.prepare("SELECT * FROM csv_imports WHERE id = ?").get(id) as Record<string, unknown> | undefined;
      if (!entry || entry.status !== "previewed" || String(entry.expires_at) <= new Date().toISOString()) throw new ApiError(400, "このプレビューは期限切れか、すでに確定済みです。");
      if (Number(entry.created_by) !== actor.id) throw new ApiError(403, "自分が作成したプレビューだけを確定できます。");
      const rows = JSON.parse(String(entry.payload)) as Array<Record<string, string>>;
      if (entry.import_type === "items") {
        for (const row of rows) {
          const name = row.name ?? "";
          const comment = row.comment ?? "";
          const favorite = row.is_favorite ?? "false";
          const reorderPoint = Number(row.reorder_point ?? "0");
          if (row.id) {
            const exists = database.prepare("SELECT 1 FROM items WHERE id = ? AND archived_at IS NULL").get(Number(row.id)); if (!exists) throw new ApiError(409, "プレビュー後に品目が変更されています。再度CSVを確認してください。");
            database.prepare("UPDATE items SET name = ?, price = ?, comment = ?, is_favorite = ?, reorder_point = ?, updated_at = ? WHERE id = ?").run(name.trim(), Number(row.price ?? "0"), comment.trim(), ["true", "1"].includes(favorite) ? 1 : 0, reorderPoint, new Date().toISOString(), Number(row.id));
          } else database.prepare("INSERT INTO items (name, price, comment, is_favorite, reorder_point) VALUES (?, ?, ?, ?, ?)").run(name.trim(), Number(row.price ?? "0"), comment.trim(), ["true", "1"].includes(favorite) ? 1 : 0, reorderPoint);
        }
      } else {
        for (const row of rows) {
          const itemId = Number(row.item_id ?? "0"); const locationId = Number(row.location_id ?? "0"); const next = Number(row.quantity ?? "0");
          const current = Number(database.prepare("SELECT quantity FROM inventory_balances WHERE item_id = ? AND location_id = ?").get(itemId, locationId)?.quantity ?? 0); const diff = next - current;
          if (!diff) continue;
          database.prepare("INSERT INTO inventory_balances (item_id, location_id, quantity, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(item_id, location_id) DO UPDATE SET quantity = excluded.quantity, updated_at = excluded.updated_at").run(itemId, locationId, next, new Date().toISOString());
          database.prepare("INSERT INTO stock_movements (item_id, movement_type, quantity, from_location_id, to_location_id, reason, actor_user_id) VALUES (?, 'csv_import', ?, ?, ?, ?, ?)").run(itemId, Math.abs(diff), diff < 0 ? locationId : null, diff > 0 ? locationId : null, `CSV取込 #${id}`, actor.id);
        }
      }
      database.prepare("UPDATE csv_imports SET status = 'committed', committed_at = ? WHERE id = ?").run(new Date().toISOString(), id);
      recordAudit(database, actor.id, "csv_import", String(entry.import_type), id, { rows: rows.length }); database.exec("COMMIT"); return context.json({ message: "CSVを取り込みました。", row_count: rows.length });
    } catch (error) { database.exec("ROLLBACK"); throw error; }
  });

  const backupDirectory = resolve(process.env.BACKUP_PATH ?? resolve(import.meta.dirname, "../data/backups"));
  app.get("/api/admin/backups", (context) => {
    admin(context); mkdirSync(backupDirectory, { recursive: true });
    return context.json(readdirSync(backupDirectory).filter((name) => /^items-\d{8}-\d{6}\.sqlite$/.test(name)).map((name) => ({ name, size: statSync(resolve(backupDirectory, name)).size })).sort((left, right) => right.name.localeCompare(left.name)));
  });
  app.post("/api/admin/backups", (context) => {
    const actor = admin(context); mkdirSync(backupDirectory, { recursive: true });
    const stamp = new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14); const name = `items-${stamp}.sqlite`; const path = resolve(backupDirectory, name);
    database.exec(`VACUUM INTO '${path.replaceAll("'", "''")}';`); recordAudit(database, actor.id, "create", "backup", name);
    return context.json({ name }, 201);
  });
  app.get("/api/admin/backups/:name/download", (context) => {
    admin(context); const name = context.req.param("name");
    if (!/^items-\d{8}-\d{6}\.sqlite$/.test(name)) throw new ApiError(404, "バックアップが見つかりませんでした。");
    const path = resolve(backupDirectory, name); if (dirname(path) !== backupDirectory) throw new ApiError(404, "バックアップが見つかりませんでした。");
    try { context.header("Content-Type", "application/vnd.sqlite3"); context.header("Content-Disposition", `attachment; filename=${name}`); return context.body(readFileSync(path)); }
    catch { throw new ApiError(404, "バックアップが見つかりませんでした。"); }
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
