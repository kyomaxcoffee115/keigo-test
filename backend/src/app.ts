import { Hono } from "hono";
import { cors } from "hono/cors";

import {
  audit,
  currentUser,
  hashPassword,
  login,
  logout,
  requireAnyRole,
  requireUser,
  validatePassword,
  verifyPassword,
  type RoleCode,
} from "./auth.js";
import type { AppDatabase } from "./database.js";
import { ApiError, errorResponse, positiveId } from "./errors.js";
import { registerWorkflowRoutes } from "./workflowRoutes.js";
import { registerProcurementRoutes } from "./procurementRoutes.js";
import { registerMaintenanceRoutes } from "./maintenanceRoutes.js";
import { registerOperationsRoutes } from "./operationsRoutes.js";

type JsonObject = Record<string, unknown>;

const jsonBody = async (request: {
  json: () => Promise<unknown>;
}): Promise<JsonObject> => {
  try {
    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new Error("invalid");
    return body as JsonObject;
  } catch {
    throw new ApiError(
      400,
      "INVALID_JSON",
      "JSON形式のリクエスト本文を指定してください。",
    );
  }
};

const stringValue = (
  body: JsonObject,
  key: string,
  min: number,
  max: number,
) => {
  const value = body[key];
  if (
    typeof value !== "string" ||
    value.trim().length < min ||
    value.trim().length > max
  )
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      `${key}を${min}〜${max}文字で入力してください。`,
      { [key]: "入力内容を確認してください。" },
    );
  return value.trim();
};

const optionalString = (body: JsonObject, key: string, max: number) => {
  const value = body[key];
  if (value === undefined || value === null) return null;
  if (typeof value !== "string" || value.trim().length > max)
    throw new ApiError(400, "VALIDATION_ERROR", `${key}が正しくありません。`);
  return value.trim() || null;
};

const locationId = (body: JsonObject) => {
  const value = body.location_id;
  if (!Number.isSafeInteger(value) || Number(value) < 1)
    throw new ApiError(400, "VALIDATION_ERROR", "場所を選択してください。", {
      location_id: "場所を選択してください。",
    });
  return Number(value);
};

const pageRequest = (
  value: string | undefined,
  fallback: number,
  max: number,
) => {
  const parsed = value === undefined ? fallback : Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > max)
    throw new ApiError(400, "INVALID_PAGE", "ページ番号が正しくありません。");
  return parsed;
};

const assetRow = (database: AppDatabase, id: number) =>
  database
    .prepare(
      `
  SELECT a.id, a.asset_code, a.name, a.short_name, a.manufacturer, a.model_number, a.serial_number,
    a.category_id, c.name AS category_name, a.category_source, a.status, a.location_id, l.name AS location_name,
    a.acquired_on, a.purchase_amount, a.warranty_expires_on, a.insurance_expires_on, a.next_inspection_on,
    a.notes, a.version, a.created_at, a.updated_at, a.archived_at
  FROM assets a
  LEFT JOIN categories c ON c.id = a.category_id
  LEFT JOIN locations l ON l.id = a.location_id
  WHERE a.id = ?`,
    )
    .get(id) as Record<string, unknown> | undefined;

const ensureLocation = (database: AppDatabase, id: number) => {
  if (
    !database
      .prepare(
        "SELECT 1 FROM locations WHERE id = ? AND is_active = 1 AND archived_at IS NULL",
      )
      .get(id)
  )
    throw new ApiError(
      404,
      "LOCATION_NOT_FOUND",
      "選択した場所が見つかりません。",
    );
};

const autoCategory = (
  database: AppDatabase,
  name: string,
  manufacturer: string,
  modelNumber: string,
) => {
  const rules = database
    .prepare(
      `SELECT r.category_id, r.field_name, r.pattern, r.match_type FROM classification_rules r JOIN categories c ON c.id = r.category_id WHERE r.is_active = 1 AND c.is_active = 1 AND c.archived_at IS NULL ORDER BY r.priority ASC, r.id ASC`,
    )
    .all() as Array<Record<string, unknown>>;
  for (const rule of rules) {
    const target =
      rule.field_name === "name"
        ? name
        : rule.field_name === "manufacturer"
          ? manufacturer
          : modelNumber;
    try {
      const matched =
        rule.match_type === "regex"
          ? new RegExp(String(rule.pattern), "i").test(target)
          : target
              .toLocaleLowerCase("ja")
              .includes(String(rule.pattern).toLocaleLowerCase("ja"));
      if (matched) return Number(rule.category_id);
    } catch {
      continue;
    }
  }
  return null;
};

const relatedAssetIds = (database: AppDatabase, assetIds: number[]) => {
  const seen = new Set(assetIds);
  const findRelations = database.prepare(
    "SELECT parent_asset_id, child_asset_id FROM asset_relations WHERE parent_asset_id = ? OR child_asset_id = ?",
  );
  const pending = [...assetIds];
  while (pending.length > 0) {
    const currentId = pending.pop()!;
    for (const row of findRelations.all(currentId, currentId) as Array<
      Record<string, unknown>
    >) {
      for (const id of [
        Number(row.parent_asset_id),
        Number(row.child_asset_id),
      ]) {
        if (!seen.has(id)) {
          seen.add(id);
          pending.push(id);
        }
      }
    }
  }
  return [...seen];
};

export const frontendOrigins = (configured = process.env.FRONTEND_ORIGIN) =>
  (configured ?? "http://localhost:5173,http://127.0.0.1:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

export const createApp = (database: AppDatabase) => {
  const app = new Hono();
  const allowedOrigins = frontendOrigins();
  app.use(
    "/api/*",
    cors({
      origin: (origin) =>
        allowedOrigins.includes(origin) ? origin : undefined,
      allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
      allowHeaders: ["Content-Type", "Idempotency-Key"],
      credentials: true,
    }),
  );
  app.use("/api/*", async (context, next) => {
    if (
      ["POST", "PATCH", "DELETE"].includes(context.req.method) &&
      process.env.NODE_ENV !== "test" &&
      !allowedOrigins.includes(context.req.header("Origin") ?? "")
    ) {
      throw new ApiError(403, "INVALID_ORIGIN", "許可されていない送信元です。");
    }
    await next();
  });
  app.onError(errorResponse);

  app.post("/api/v1/auth/login", async (context) => {
    const body = await jsonBody(context.req);
    const userId = stringValue(body, "user_id", 3, 50);
    const password = stringValue(body, "password", 12, 128);
    const result = await login(database, userId, password);
    audit(database, result.user.id, "login", "user", result.user.id);
    context.header("Set-Cookie", result.cookie);
    return context.json({ user: result.user });
  });
  app.post("/api/v1/auth/logout", (context) => {
    const user = currentUser(database, context.req.header("Cookie"));
    context.header(
      "Set-Cookie",
      logout(database, context.req.header("Cookie")),
    );
    if (user) audit(database, user.id, "logout", "user", user.id);
    return context.body(null, 204);
  });
  app.get("/api/v1/auth/me", (context) =>
    context.json({ user: requireUser(database, context.req.header("Cookie")) }),
  );
  app.patch("/api/v1/auth/profile", async (context) => {
    const user = requireUser(database, context.req.header("Cookie"));
    const body = await jsonBody(context.req);
    const displayName = stringValue(body, "display_name", 1, 50);
    const before = { display_name: user.display_name };
    database
      .prepare("UPDATE users SET display_name = ?, updated_at = ? WHERE id = ?")
      .run(displayName, new Date().toISOString(), user.id);
    audit(database, user.id, "update_own_profile", "user", user.id, before, {
      display_name: displayName,
    });
    return context.json({
      user: requireUser(database, context.req.header("Cookie")),
    });
  });
  app.post("/api/v1/auth/password", async (context) => {
    const user = requireUser(database, context.req.header("Cookie"));
    const body = await jsonBody(context.req);
    const currentPassword = stringValue(body, "current_password", 12, 128);
    const newPassword = stringValue(body, "new_password", 12, 128);
    validatePassword(newPassword);
    if (currentPassword === newPassword)
      throw new ApiError(
        400,
        "PASSWORD_UNCHANGED",
        "現在とは異なるパスワードを指定してください。",
      );
    const credentials = database
      .prepare("SELECT password_hash, password_salt FROM users WHERE id = ?")
      .get(user.id) as Record<string, unknown>;
    if (
      !(await verifyPassword(
        currentPassword,
        String(credentials.password_salt),
        String(credentials.password_hash),
      ))
    )
      throw new ApiError(
        401,
        "CURRENT_PASSWORD_INCORRECT",
        "現在のパスワードが正しくありません。",
      );
    const { hash, salt } = await hashPassword(newPassword);
    const changedAt = new Date().toISOString();
    database.exec("BEGIN IMMEDIATE");
    try {
      database
        .prepare(
          "UPDATE users SET password_hash = ?, password_salt = ?, updated_at = ? WHERE id = ?",
        )
        .run(hash, salt, changedAt, user.id);
      database
        .prepare(
          "UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL",
        )
        .run(changedAt, user.id);
      audit(database, user.id, "change_own_password", "user", user.id);
      database.exec("COMMIT");
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
    context.header(
      "Set-Cookie",
      logout(database, context.req.header("Cookie")),
    );
    return context.body(null, 204);
  });
  app.get("/api/v1/auth/access-requests", (context) => {
    const user = requireUser(database, context.req.header("Cookie"));
    const items = database
      .prepare(
        `SELECT id, request_type, requested_value, reason, status, review_reason, created_at, reviewed_at
         FROM access_requests WHERE requester_user_id = ? ORDER BY id DESC LIMIT 50`,
      )
      .all(user.id);
    return context.json({ items });
  });
  app.post("/api/v1/auth/access-requests", async (context) => {
    const user = requireUser(database, context.req.header("Cookie"));
    const body = await jsonBody(context.req);
    const requestType = stringValue(body, "request_type", 4, 20);
    if (requestType !== "role" && requestType !== "permission")
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "申請種別が正しくありません。",
      );
    const requestedValue = stringValue(body, "requested_value", 2, 100);
    const reason = stringValue(body, "reason", 1, 500);
    const targetExists =
      requestType === "role"
        ? database
            .prepare("SELECT 1 FROM roles WHERE code = ?")
            .get(requestedValue)
        : database
            .prepare("SELECT 1 FROM permissions WHERE code = ?")
            .get(requestedValue);
    if (!targetExists)
      throw new ApiError(
        400,
        "ACCESS_REQUEST_TARGET_NOT_FOUND",
        "指定したロールまたは権限が見つかりません。",
      );
    if (
      database
        .prepare(
          "SELECT 1 FROM access_requests WHERE requester_user_id = ? AND request_type = ? AND requested_value = ? AND status = 'pending'",
        )
        .get(user.id, requestType, requestedValue)
    )
      throw new ApiError(
        409,
        "ACCESS_REQUEST_ALREADY_PENDING",
        "同じ内容の申請がすでに審査待ちです。",
      );
    const result = database
      .prepare(
        "INSERT INTO access_requests (tenant_id,requester_user_id,request_type,requested_value,reason) VALUES (1,?,?,?,?)",
      )
      .run(user.id, requestType, requestedValue, reason);
    const item = database
      .prepare(
        "SELECT id, request_type, requested_value, reason, status, created_at FROM access_requests WHERE id = ?",
      )
      .get(result.lastInsertRowid);
    audit(
      database,
      user.id,
      "request_access_change",
      "access_request",
      Number(result.lastInsertRowid),
      undefined,
      item,
    );
    return context.json(item, 201);
  });
  app.get("/api/v1/my-reservations", (context) => {
    const user = requireUser(database, context.req.header("Cookie"));
    const items = database
      .prepare(
        `SELECT r.id, p.project_code, p.name AS project_name, r.destination, r.starts_at, r.ends_at, r.status,
        GROUP_CONCAT(a.asset_code) AS asset_codes
        FROM reservations r JOIN projects p ON p.id = r.project_id
        LEFT JOIN reservation_assets ra ON ra.reservation_id = r.id LEFT JOIN assets a ON a.id = ra.asset_id
        WHERE r.requester_user_id = ? AND r.status IN ('reserved', 'checked_out', 'overdue')
        GROUP BY r.id ORDER BY r.starts_at LIMIT 30`,
      )
      .all(user.id);
    return context.json({ items });
  });
  app.get("/api/v1/saved-searches", (context) => {
    const user = requireUser(database, context.req.header("Cookie"));
    const items = database
      .prepare(
        "SELECT id, name, filters_json, created_at, updated_at FROM saved_searches WHERE user_id = ? ORDER BY name COLLATE NOCASE",
      )
      .all(user.id)
      .map((row: Record<string, unknown>) => ({
        ...row,
        filters: JSON.parse(String(row.filters_json)) as Record<string, string>,
      }));
    return context.json({ items });
  });
  app.post("/api/v1/saved-searches", async (context) => {
    const user = requireUser(database, context.req.header("Cookie"));
    const body = await jsonBody(context.req);
    const name = stringValue(body, "name", 1, 100);
    const filters = body.filters;
    if (!filters || typeof filters !== "object" || Array.isArray(filters))
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "検索条件を指定してください。",
      );
    const source = filters as Record<string, unknown>;
    const query = typeof source.query === "string" ? source.query.trim() : "";
    const status = typeof source.status === "string" ? source.status : "";
    if (query.length > 100)
      throw new ApiError(400, "VALIDATION_ERROR", "検索語が長すぎます。");
    if (
      status &&
      ![
        "available",
        "checked_out",
        "maintenance",
        "damaged",
        "lost",
        "retired",
        "disposed",
      ].includes(status)
    )
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "状態の検索条件が正しくありません。",
      );
    const result = database
      .prepare(
        "INSERT INTO saved_searches (tenant_id,user_id,name,filters_json) VALUES (1,?,?,?)",
      )
      .run(user.id, name, JSON.stringify({ query, status }));
    const item = {
      id: Number(result.lastInsertRowid),
      name,
      filters: { query, status },
    };
    audit(
      database,
      user.id,
      "create_saved_search",
      "saved_search",
      item.id,
      undefined,
      item,
    );
    return context.json(item, 201);
  });
  app.delete("/api/v1/saved-searches/:searchId", (context) => {
    const user = requireUser(database, context.req.header("Cookie"));
    const id = positiveId(context.req.param("searchId"), "保存検索ID");
    const result = database
      .prepare("DELETE FROM saved_searches WHERE id = ? AND user_id = ?")
      .run(id, user.id);
    if (result.changes !== 1)
      throw new ApiError(
        404,
        "SAVED_SEARCH_NOT_FOUND",
        "保存検索が見つかりません。",
      );
    audit(database, user.id, "delete_saved_search", "saved_search", id);
    return context.body(null, 204);
  });

  app.get("/api/v1/admin/users", (context) => {
    requireAnyRole(database, context.req.header("Cookie"), ["admin"]);
    const rows = database
      .prepare(
        `SELECT u.id, u.user_id, u.display_name, u.status, u.last_login_at, u.created_at,
      GROUP_CONCAT(ur.role_code) AS role_codes FROM users u LEFT JOIN user_roles ur ON ur.user_id = u.id
      WHERE u.archived_at IS NULL GROUP BY u.id ORDER BY u.user_id COLLATE NOCASE`,
      )
      .all() as Array<Record<string, unknown>>;
    return context.json({
      items: rows.map((row) => {
        const userId = Number(row.id);
        return {
          ...row,
          roles: String(row.role_codes ?? "")
            .split(",")
            .filter(Boolean),
          departments: database
            .prepare(
              `SELECT d.id, d.department_code, d.name, d.unit_type, ud.is_primary
               FROM user_departments ud JOIN departments d ON d.id = ud.department_id
               WHERE ud.user_id = ? AND d.archived_at IS NULL ORDER BY ud.is_primary DESC, d.name`,
            )
            .all(userId),
        };
      }),
      page: 1,
      page_size: rows.length,
      total: rows.length,
      total_pages: 1,
    });
  });
  app.post("/api/v1/admin/users", async (context) => {
    const admin = requireAnyRole(database, context.req.header("Cookie"), [
      "admin",
    ]);
    const body = await jsonBody(context.req);
    const userId = stringValue(body, "user_id", 3, 50);
    if (!/^[A-Za-z0-9._-]+$/.test(userId))
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "user_idには英数字、ピリオド、ハイフン、アンダースコアだけを使用できます。",
      );
    const displayName = stringValue(body, "display_name", 1, 50);
    const password = stringValue(body, "password", 12, 128);
    const roleCode = body.role;
    const validRoles: RoleCode[] = [
      "admin",
      "asset_manager",
      "purchaser_approver",
      "user",
      "auditor",
    ];
    if (
      typeof roleCode !== "string" ||
      !validRoles.includes(roleCode as RoleCode)
    )
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "有効なロールを1つ指定してください。",
      );
    const { hash, salt } = await hashPassword(password);
    database.exec("BEGIN IMMEDIATE");
    try {
      const result = database
        .prepare(
          "INSERT INTO users (tenant_id,user_id,display_name,password_hash,password_salt) SELECT id,?,?,?,? FROM tenants WHERE tenant_code='cinegu'",
        )
        .run(userId, displayName, hash, salt);
      const id = Number(result.lastInsertRowid);
      database
        .prepare(
          "INSERT INTO user_roles (tenant_id,user_id,role_code) SELECT tenant_id,id,? FROM users WHERE id=?",
        )
        .run(roleCode, id);
      audit(database, admin.id, "create_user", "user", id, undefined, {
        user_id: userId,
        display_name: displayName,
        role: roleCode,
      });
      database.exec("COMMIT");
      return context.json(
        {
          id,
          user_id: userId,
          display_name: displayName,
          roles: [roleCode],
        },
        201,
      );
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  });
  app.patch("/api/v1/admin/users/:userId", (context) => {
    const admin = requireAnyRole(database, context.req.header("Cookie"), [
      "admin",
    ]);
    const userId = positiveId(context.req.param("userId"), "ユーザーID");
    const body = context.req.json().catch(() => {
      throw new ApiError(
        400,
        "INVALID_JSON",
        "JSON形式のリクエスト本文を指定してください。",
      );
    });
    return body.then((raw) => {
      if (!raw || typeof raw !== "object" || Array.isArray(raw))
        throw new ApiError(
          400,
          "INVALID_JSON",
          "JSON形式のリクエスト本文を指定してください。",
        );
      const update = raw as JsonObject;
      const target = database
        .prepare(
          "SELECT id, user_id, display_name, status FROM users WHERE id = ? AND archived_at IS NULL",
        )
        .get(userId) as Record<string, unknown> | undefined;
      if (!target)
        throw new ApiError(404, "USER_NOT_FOUND", "ユーザーが見つかりません。");
      const requestedStatus = update.status;
      if (requestedStatus !== "active" && requestedStatus !== "suspended")
        throw new ApiError(
          400,
          "VALIDATION_ERROR",
          "statusにはactiveまたはsuspendedを指定してください。",
        );
      if (userId === admin.id && requestedStatus === "suspended")
        throw new ApiError(
          409,
          "CANNOT_SUSPEND_SELF",
          "自分自身を停止することはできません。",
        );
      const isTargetAdmin = Boolean(
        database
          .prepare(
            "SELECT 1 FROM user_roles WHERE user_id = ? AND role_code = 'admin'",
          )
          .get(userId),
      );
      if (isTargetAdmin && requestedStatus === "suspended") {
        const activeAdmins = Number(
          (
            database
              .prepare(
                "SELECT COUNT(*) AS count FROM users u JOIN user_roles ur ON ur.user_id = u.id WHERE u.status = 'active' AND u.archived_at IS NULL AND ur.role_code = 'admin'",
              )
              .get() as { count: number }
          ).count,
        );
        if (activeAdmins <= 1)
          throw new ApiError(
            409,
            "LAST_ADMIN_REQUIRED",
            "最後の有効な管理者は停止できません。",
          );
      }
      if (String(target.status) === requestedStatus)
        return context.json({
          id: userId,
          status: requestedStatus,
          revoked_sessions: 0,
        });
      database.exec("BEGIN IMMEDIATE");
      try {
        database
          .prepare("UPDATE users SET status = ?, updated_at = ? WHERE id = ?")
          .run(requestedStatus, new Date().toISOString(), userId);
        const revoked =
          requestedStatus === "suspended"
            ? database
                .prepare(
                  "UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL",
                )
                .run(new Date().toISOString(), userId).changes
            : 0;
        const result = {
          id: userId,
          status: requestedStatus,
          revoked_sessions: Number(revoked),
        };
        audit(
          database,
          admin.id,
          "update_user_status",
          "user",
          userId,
          { status: target.status },
          result,
        );
        database.exec("COMMIT");
        return context.json(result);
      } catch (error) {
        database.exec("ROLLBACK");
        throw error;
      }
    });
  });
  app.patch("/api/v1/admin/users/:userId/departments", async (context) => {
    const admin = requireAnyRole(database, context.req.header("Cookie"), [
      "admin",
    ]);
    const userId = positiveId(context.req.param("userId"), "ユーザーID");
    if (
      !database
        .prepare("SELECT 1 FROM users WHERE id = ? AND archived_at IS NULL")
        .get(userId)
    )
      throw new ApiError(404, "USER_NOT_FOUND", "ユーザーが見つかりません。");
    const body = await jsonBody(context.req);
    if (
      !Array.isArray(body.department_ids) ||
      body.department_ids.some(
        (id) => !Number.isSafeInteger(id) || Number(id) < 1,
      )
    )
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "所属部門を正しく指定してください。",
      );
    const departmentIds = [
      ...new Set((body.department_ids as number[]).map(Number)),
    ];
    const primaryDepartmentId =
      body.primary_department_id === null ||
      body.primary_department_id === undefined
        ? null
        : Number(body.primary_department_id);
    if (
      primaryDepartmentId !== null &&
      !departmentIds.includes(primaryDepartmentId)
    )
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "主所属は所属部門から選択してください。",
      );
    if (departmentIds.length > 0) {
      const found = Number(
        (
          database
            .prepare(
              `SELECT COUNT(*) AS count FROM departments WHERE id IN (${departmentIds.map(() => "?").join(",")}) AND archived_at IS NULL`,
            )
            .get(...departmentIds) as { count: number }
        ).count,
      );
      if (found !== departmentIds.length)
        throw new ApiError(
          404,
          "DEPARTMENT_NOT_FOUND",
          "所属先に利用できない組織が含まれています。",
        );
    }
    const before = database
      .prepare(
        "SELECT department_id, is_primary FROM user_departments WHERE user_id = ? ORDER BY department_id",
      )
      .all(userId);
    database.exec("BEGIN IMMEDIATE");
    try {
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
      const after = database
        .prepare(
          "SELECT department_id, is_primary FROM user_departments WHERE user_id = ? ORDER BY department_id",
        )
        .all(userId);
      audit(
        database,
        admin.id,
        "update_user_departments",
        "user",
        userId,
        before,
        after,
      );
      database.exec("COMMIT");
      return context.json({ user_id: userId, departments: after });
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  });
  app.get("/api/v1/admin/access-requests", (context) => {
    requireAnyRole(database, context.req.header("Cookie"), ["admin"]);
    const items = database
      .prepare(
        `SELECT ar.id, ar.requester_user_id, u.user_id, u.display_name, ar.request_type,
        ar.requested_value, ar.reason, ar.status, ar.review_reason, ar.created_at, ar.reviewed_at
        FROM access_requests ar JOIN users u ON u.id = ar.requester_user_id
        ORDER BY ar.status = 'pending' DESC, ar.id DESC LIMIT 200`,
      )
      .all();
    return context.json({ items });
  });
  app.post(
    "/api/v1/admin/access-requests/:requestId/decision",
    async (context) => {
      const admin = requireAnyRole(database, context.req.header("Cookie"), [
        "admin",
      ]);
      const requestId = positiveId(context.req.param("requestId"), "申請ID");
      const body = await jsonBody(context.req);
      const decision = stringValue(body, "decision", 8, 8);
      if (decision !== "approved" && decision !== "rejected")
        throw new ApiError(
          400,
          "VALIDATION_ERROR",
          "審査結果が正しくありません。",
        );
      const reviewReason = stringValue(body, "review_reason", 1, 500);
      const request = database
        .prepare("SELECT * FROM access_requests WHERE id = ?")
        .get(requestId) as Record<string, unknown> | undefined;
      if (!request)
        throw new ApiError(
          404,
          "ACCESS_REQUEST_NOT_FOUND",
          "変更申請が見つかりません。",
        );
      if (request.status !== "pending")
        throw new ApiError(
          409,
          "ACCESS_REQUEST_ALREADY_REVIEWED",
          "この申請は審査済みです。",
        );
      const reviewedAt = new Date().toISOString();
      database.exec("BEGIN IMMEDIATE");
      try {
        if (decision === "approved") {
          if (request.request_type === "role") {
            database
              .prepare("DELETE FROM user_roles WHERE user_id = ?")
              .run(Number(request.requester_user_id));
            database
              .prepare(
                "INSERT INTO user_roles (tenant_id,user_id,role_code) SELECT tenant_id,id,? FROM users WHERE id=?",
              )
              .run(
                String(request.requested_value),
                Number(request.requester_user_id),
              );
          } else
            database
              .prepare(
                "INSERT OR IGNORE INTO user_permissions (user_id, permission_code, granted_by_user_id) VALUES (?, ?, ?)",
              )
              .run(
                Number(request.requester_user_id),
                String(request.requested_value),
                admin.id,
              );
        }
        database
          .prepare(
            "UPDATE access_requests SET status = ?, reviewed_by_user_id = ?, review_reason = ?, reviewed_at = ? WHERE id = ?",
          )
          .run(decision, admin.id, reviewReason, reviewedAt, requestId);
        audit(
          database,
          admin.id,
          "review_access_request",
          "access_request",
          requestId,
          request,
          {
            status: decision,
            review_reason: reviewReason,
          },
        );
        database.exec("COMMIT");
        return context.json({
          id: requestId,
          status: decision,
          reviewed_at: reviewedAt,
        });
      } catch (error) {
        database.exec("ROLLBACK");
        throw error;
      }
    },
  );
  app.get("/api/v1/admin/sessions", (context) => {
    requireAnyRole(database, context.req.header("Cookie"), ["admin"]);
    const rows = database
      .prepare(
        `SELECT s.id, s.user_id, u.user_id AS login_user_id, u.display_name, s.created_at, s.expires_at, s.revoked_at,
        CASE WHEN s.revoked_at IS NULL AND s.expires_at > ? THEN 1 ELSE 0 END AS is_active
      FROM sessions s JOIN users u ON u.id = s.user_id ORDER BY s.created_at DESC LIMIT 200`,
      )
      .all(new Date().toISOString());
    return context.json({
      items: rows,
      page: 1,
      page_size: rows.length,
      total: rows.length,
      total_pages: 1,
    });
  });
  app.delete("/api/v1/admin/sessions/:sessionId", (context) => {
    const admin = requireAnyRole(database, context.req.header("Cookie"), [
      "admin",
    ]);
    const sessionId = positiveId(
      context.req.param("sessionId"),
      "セッションID",
    );
    const result = database
      .prepare(
        "UPDATE sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL",
      )
      .run(new Date().toISOString(), sessionId);
    if (result.changes !== 1)
      throw new ApiError(
        404,
        "SESSION_NOT_FOUND",
        "有効なセッションが見つかりません。",
      );
    audit(database, admin.id, "revoke_session", "session", sessionId);
    return context.body(null, 204);
  });

  app.get("/api/v1/categories", (context) => {
    requireUser(database, context.req.header("Cookie"));
    return context.json({
      items: database
        .prepare(
          "SELECT id, name, display_order, is_active FROM categories WHERE archived_at IS NULL ORDER BY display_order, name",
        )
        .all(),
      page: 1,
      page_size: 100,
      total: Number(
        (
          database
            .prepare(
              "SELECT COUNT(*) AS count FROM categories WHERE archived_at IS NULL",
            )
            .get() as { count: number }
        ).count,
      ),
      total_pages: 1,
    });
  });
  app.post("/api/v1/categories", async (context) => {
    const user = requireAnyRole(database, context.req.header("Cookie"), [
      "admin",
      "asset_manager",
    ]);
    const body = await jsonBody(context.req);
    const name = stringValue(body, "name", 1, 50);
    const displayOrder =
      body.display_order === undefined ? 0 : Number(body.display_order);
    if (!Number.isSafeInteger(displayOrder))
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "display_orderが正しくありません。",
      );
    const result = database
      .prepare("INSERT INTO categories (name, display_order) VALUES (?, ?)")
      .run(name, displayOrder);
    audit(
      database,
      user.id,
      "create_category",
      "category",
      Number(result.lastInsertRowid),
    );
    return context.json(
      database
        .prepare(
          "SELECT id, name, display_order, is_active FROM categories WHERE id = ?",
        )
        .get(result.lastInsertRowid),
      201,
    );
  });
  app.get("/api/v1/classification-rules", (context) => {
    requireUser(database, context.req.header("Cookie"));
    const rows = database
      .prepare(
        "SELECT r.id, r.category_id, c.name AS category_name, r.field_name, r.pattern, r.match_type, r.priority, r.is_active FROM classification_rules r JOIN categories c ON c.id = r.category_id ORDER BY r.priority, r.id",
      )
      .all();
    return context.json({
      items: rows,
      page: 1,
      page_size: 100,
      total: rows.length,
      total_pages: 1,
    });
  });
  app.post("/api/v1/classification-rules", async (context) => {
    const user = requireAnyRole(database, context.req.header("Cookie"), [
      "admin",
      "asset_manager",
    ]);
    const body = await jsonBody(context.req);
    const categoryId = positiveId(String(body.category_id ?? ""), "カテゴリID");
    if (
      !database
        .prepare(
          "SELECT 1 FROM categories WHERE id = ? AND is_active = 1 AND archived_at IS NULL",
        )
        .get(categoryId)
    )
      throw new ApiError(
        404,
        "CATEGORY_NOT_FOUND",
        "カテゴリが見つかりません。",
      );
    const fieldName = stringValue(body, "field_name", 1, 20);
    if (!["name", "manufacturer", "model_number"].includes(fieldName))
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "分類対象フィールドが正しくありません。",
      );
    const matchType =
      body.match_type === undefined
        ? "contains"
        : stringValue(body, "match_type", 1, 20);
    if (!["contains", "regex"].includes(matchType))
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "一致方法が正しくありません。",
      );
    const pattern = stringValue(body, "pattern", 1, 200);
    if (matchType === "regex")
      try {
        new RegExp(pattern);
      } catch {
        throw new ApiError(
          400,
          "VALIDATION_ERROR",
          "正規表現が正しくありません。",
        );
      }
    const priority = Number(body.priority);
    if (!Number.isSafeInteger(priority))
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "priorityが正しくありません。",
      );
    const result = database
      .prepare(
        "INSERT INTO classification_rules (category_id, field_name, pattern, match_type, priority) VALUES (?, ?, ?, ?, ?)",
      )
      .run(categoryId, fieldName, pattern, matchType, priority);
    audit(
      database,
      user.id,
      "create_classification_rule",
      "classification_rule",
      Number(result.lastInsertRowid),
    );
    return context.json(
      database
        .prepare("SELECT * FROM classification_rules WHERE id = ?")
        .get(result.lastInsertRowid),
      201,
    );
  });
  app.post("/api/v1/asset-relations", async (context) => {
    const user = requireAnyRole(database, context.req.header("Cookie"), [
      "admin",
      "asset_manager",
    ]);
    const body = await jsonBody(context.req);
    const parentId = positiveId(String(body.parent_asset_id ?? ""), "親機材ID");
    const childId = positiveId(String(body.child_asset_id ?? ""), "子機材ID");
    if (parentId === childId)
      throw new ApiError(
        409,
        "ASSET_RELATION_CYCLE",
        "機材自身を付属品にはできません。",
      );
    if (!assetRow(database, parentId) || !assetRow(database, childId))
      throw new ApiError(404, "ASSET_NOT_FOUND", "機材が見つかりません。");
    const createsCycle = database
      .prepare(
        `WITH RECURSIVE descendants(id) AS (
      SELECT child_asset_id FROM asset_relations WHERE parent_asset_id = ?
      UNION ALL SELECT r.child_asset_id FROM asset_relations r JOIN descendants d ON r.parent_asset_id = d.id
    ) SELECT 1 FROM descendants WHERE id = ?`,
      )
      .get(childId, parentId);
    if (createsCycle)
      throw new ApiError(
        409,
        "ASSET_RELATION_CYCLE",
        "親子関係が循環するため登録できません。",
      );
    try {
      database
        .prepare(
          "INSERT INTO asset_relations (tenant_id,parent_asset_id,child_asset_id,created_by_user_id) VALUES (1,?,?,?)",
        )
        .run(parentId, childId, user.id);
    } catch {
      throw new ApiError(
        409,
        "ASSET_ALREADY_HAS_PARENT",
        "子機材にはすでに親機材が設定されています。",
      );
    }
    audit(
      database,
      user.id,
      "create_asset_relation",
      "asset_relation",
      `${parentId}:${childId}`,
    );
    return context.json(
      { parent_asset_id: parentId, child_asset_id: childId },
      201,
    );
  });

  app.get("/api/v1/labels/preview", (context) => {
    requireUser(database, context.req.header("Cookie"));
    const ids = (context.req.query("asset_ids") ?? "")
      .split(",")
      .map(Number)
      .filter((id) => Number.isSafeInteger(id) && id > 0);
    if (ids.length === 0 || ids.length > 100)
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "1〜100件の機材を選択してください。",
      );
    const rows = database
      .prepare(
        `SELECT id, asset_code, name, short_name FROM assets WHERE id IN (${ids.map(() => "?").join(",")}) AND archived_at IS NULL ORDER BY asset_code`,
      )
      .all(...ids) as Array<Record<string, unknown>>;
    if (rows.length !== new Set(ids).size)
      throw new ApiError(
        404,
        "ASSET_NOT_FOUND",
        "選択した機材の一部が見つかりません。",
      );
    const publicUrl = (
      process.env.PUBLIC_APP_URL ?? "http://localhost:5173"
    ).replace(/\/$/, "");
    return context.json({
      items: rows.map((row) => ({
        ...row,
        qr_url: `${publicUrl}/?asset=${encodeURIComponent(String(row.asset_code))}`,
      })),
    });
  });
  app.post("/api/v1/labels/print", async (context) => {
    const user = requireAnyRole(database, context.req.header("Cookie"), [
      "admin",
      "asset_manager",
    ]);
    const body = await jsonBody(context.req);
    const ids = body.asset_ids;
    if (
      !Array.isArray(ids) ||
      ids.length === 0 ||
      ids.length > 100 ||
      ids.some((id) => !Number.isSafeInteger(id) || Number(id) < 1)
    )
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "1〜100件の機材を選択してください。",
      );
    const uniqueIds = [...new Set(ids.map(Number))];
    const assets = database
      .prepare(
        `SELECT id, asset_code FROM assets WHERE id IN (${uniqueIds.map(() => "?").join(",")}) AND archived_at IS NULL`,
      )
      .all(...uniqueIds);
    if (assets.length !== uniqueIds.length)
      throw new ApiError(
        404,
        "ASSET_NOT_FOUND",
        "選択した機材の一部が見つかりません。",
      );
    database.exec("BEGIN IMMEDIATE");
    try {
      const insert = database.prepare(
        "INSERT INTO label_print_logs (tenant_id,asset_id,printed_by_user_id) VALUES (1,?,?)",
      );
      for (const id of uniqueIds) insert.run(id, user.id);
      audit(
        database,
        user.id,
        "print_asset_labels",
        "asset_label",
        uniqueIds.join(","),
        undefined,
        { asset_ids: uniqueIds },
      );
      database.exec("COMMIT");
      return context.json({ printed_asset_ids: uniqueIds }, 201);
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  });
  app.get("/api/v1/label-print-logs", (context) => {
    requireAnyRole(database, context.req.header("Cookie"), [
      "admin",
      "asset_manager",
      "auditor",
    ]);
    const rows = database
      .prepare(
        `SELECT lp.id, lp.asset_id, a.asset_code, a.name, lp.printed_by_user_id, u.display_name AS printed_by, lp.created_at
      FROM label_print_logs lp JOIN assets a ON a.id = lp.asset_id LEFT JOIN users u ON u.id = lp.printed_by_user_id ORDER BY lp.created_at DESC LIMIT 200`,
      )
      .all();
    return context.json({
      items: rows,
      page: 1,
      page_size: rows.length,
      total: rows.length,
      total_pages: 1,
    });
  });

  app.get("/api/v1/assets", (context) => {
    requireUser(database, context.req.header("Cookie"));
    const page = pageRequest(context.req.query("page"), 1, 100_000);
    const pageSize = pageRequest(context.req.query("page_size"), 30, 100);
    const query = context.req.query("query")?.trim() ?? "";
    const status = context.req.query("status");
    const categoryId = context.req.query("category_id");
    const sort = context.req.query("sort") ?? "asset_code_asc";
    const sortOrders: Record<string, string> = {
      asset_code_asc: "a.asset_code ASC",
      asset_code_desc: "a.asset_code DESC",
      name_asc: "a.name COLLATE NOCASE ASC, a.asset_code ASC",
      name_desc: "a.name COLLATE NOCASE DESC, a.asset_code ASC",
      category_asc:
        "COALESCE(c.name, '未分類') COLLATE NOCASE ASC, a.asset_code ASC",
      location_asc:
        "COALESCE(l.name, '場所未設定') COLLATE NOCASE ASC, a.asset_code ASC",
      status_asc: "a.status ASC, a.asset_code ASC",
    };
    const orderBy = sortOrders[sort];
    if (!orderBy)
      throw new ApiError(400, "VALIDATION_ERROR", "並び順が正しくありません。");
    const where: string[] = ["a.archived_at IS NULL"];
    const params: Array<string | number> = [];
    if (query) {
      where.push(
        "(a.asset_code LIKE ? OR a.name LIKE ? OR a.manufacturer LIKE ? OR a.model_number LIKE ? OR a.serial_number LIKE ?)",
      );
      params.push(...Array(5).fill(`%${query}%`));
    }
    if (status) {
      where.push("a.status = ?");
      params.push(status);
    }
    if (categoryId) {
      const parsedCategoryId = Number(categoryId);
      if (!Number.isSafeInteger(parsedCategoryId) || parsedCategoryId <= 0) {
        throw new ApiError(
          400,
          "VALIDATION_ERROR",
          "カテゴリが正しくありません。",
        );
      }
      where.push("a.category_id = ?");
      params.push(parsedCategoryId);
    }
    const clause = `WHERE ${where.join(" AND ")}`;
    const total = Number(
      (
        database
          .prepare(`SELECT COUNT(*) count FROM assets a ${clause}`)
          .get(...params) as { count: number }
      ).count,
    );
    const rows = database
      .prepare(
        `SELECT a.id, a.asset_code, a.name, a.manufacturer, a.model_number, a.serial_number, a.status,
        c.name AS category_name,
        a.location_id, l.name location_name, a.version, a.created_at,
        parent.asset_code AS parent_asset_code, parent.name AS parent_asset_name,
        (SELECT COUNT(*) FROM asset_relations children WHERE children.parent_asset_id = a.id) AS child_count
        FROM assets a LEFT JOIN locations l ON l.id = a.location_id
        LEFT JOIN categories c ON c.id = a.category_id
        LEFT JOIN asset_relations relation ON relation.child_asset_id = a.id
        LEFT JOIN assets parent ON parent.id = relation.parent_asset_id
        ${clause} ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
      )
      .all(...params, pageSize, (page - 1) * pageSize);
    return context.json({
      items: rows,
      page,
      page_size: pageSize,
      total,
      total_pages: Math.max(1, Math.ceil(total / pageSize)),
    });
  });
  app.post("/api/v1/assets", async (context) => {
    const user = requireAnyRole(database, context.req.header("Cookie"), [
      "admin",
      "asset_manager",
    ]);
    const body = await jsonBody(context.req);
    const name = stringValue(body, "name", 1, 100);
    const manufacturer = stringValue(body, "manufacturer", 1, 100);
    const modelNumber = stringValue(body, "model_number", 1, 100);
    const serialNumber = optionalString(body, "serial_number", 100);
    const selectedLocationId = locationId(body);
    ensureLocation(database, selectedLocationId);
    const categoryId = autoCategory(database, name, manufacturer, modelNumber);
    database.exec("BEGIN IMMEDIATE");
    try {
      const result = database
        .prepare(
          "INSERT INTO assets (tenant_id,asset_code, name, short_name, manufacturer, model_number, serial_number, category_id, category_source, location_id, notes) VALUES (1,?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .run(
          "PENDING",
          name,
          optionalString(body, "short_name", 40) ?? "",
          manufacturer,
          modelNumber,
          serialNumber,
          categoryId,
          categoryId === null ? "unclassified" : "rule",
          selectedLocationId,
          optionalString(body, "notes", 2000) ?? "",
        );
      const id = Number(result.lastInsertRowid);
      const assetCode = `CG-${String(id).padStart(6, "0")}`;
      database
        .prepare("UPDATE assets SET asset_code = ? WHERE id = ?")
        .run(assetCode, id);
      const asset = assetRow(database, id)!;
      audit(database, user.id, "create_asset", "asset", id, undefined, asset);
      database.exec("COMMIT");
      return context.json(asset, 201);
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  });
  app.get("/api/v1/assets/by-code/:assetCode", (context) => {
    requireUser(database, context.req.header("Cookie"));
    const code = context.req.param("assetCode").trim().toUpperCase();
    if (!/^CG-[0-9]{6,}$/.test(code))
      throw new ApiError(
        400,
        "INVALID_ASSET_CODE",
        "機材IDが正しくありません。",
      );
    const found = database
      .prepare(
        "SELECT id FROM assets WHERE asset_code = ? AND archived_at IS NULL",
      )
      .get(code) as { id: number } | undefined;
    if (!found)
      throw new ApiError(404, "ASSET_NOT_FOUND", "機材が見つかりません。");
    const asset = assetRow(database, found.id)!;
    const children = database
      .prepare(
        "SELECT a.id, a.asset_code, a.name, a.status FROM asset_relations r JOIN assets a ON a.id = r.child_asset_id WHERE r.parent_asset_id = ? AND a.archived_at IS NULL ORDER BY a.asset_code",
      )
      .all(found.id);
    const parent = database
      .prepare(
        "SELECT a.id, a.asset_code, a.name, a.status FROM asset_relations r JOIN assets a ON a.id = r.parent_asset_id WHERE r.child_asset_id = ? AND a.archived_at IS NULL",
      )
      .get(found.id);
    const timeline = database
      .prepare(
        "SELECT movement_type, from_location_id, to_location_id, external_destination, reason, created_at FROM asset_movements WHERE asset_id = ? ORDER BY created_at DESC LIMIT 100",
      )
      .all(found.id);
    return context.json({
      ...asset,
      parent: parent ?? null,
      children,
      timeline,
    });
  });
  app.get("/api/v1/assets/:assetId", (context) => {
    requireUser(database, context.req.header("Cookie"));
    const asset = assetRow(
      database,
      positiveId(context.req.param("assetId"), "機材ID"),
    );
    if (!asset)
      throw new ApiError(404, "ASSET_NOT_FOUND", "機材が見つかりません。");
    const children = database
      .prepare(
        "SELECT a.id, a.asset_code, a.name, a.status FROM asset_relations r JOIN assets a ON a.id = r.child_asset_id WHERE r.parent_asset_id = ? AND a.archived_at IS NULL ORDER BY a.asset_code",
      )
      .all(Number(asset.id));
    const parent = database
      .prepare(
        "SELECT a.id, a.asset_code, a.name, a.status FROM asset_relations r JOIN assets a ON a.id = r.parent_asset_id WHERE r.child_asset_id = ? AND a.archived_at IS NULL",
      )
      .get(Number(asset.id));
    const timeline = database
      .prepare(
        "SELECT movement_type, from_location_id, to_location_id, external_destination, reason, created_at FROM asset_movements WHERE asset_id = ? ORDER BY created_at DESC LIMIT 100",
      )
      .all(Number(asset.id));
    return context.json({
      ...asset,
      parent: parent ?? null,
      children,
      timeline,
    });
  });
  app.patch("/api/v1/assets/:assetId", async (context) => {
    const user = requireAnyRole(database, context.req.header("Cookie"), [
      "admin",
      "asset_manager",
    ]);
    const id = positiveId(context.req.param("assetId"), "機材ID");
    const before = assetRow(database, id);
    if (!before || before.archived_at)
      throw new ApiError(404, "ASSET_NOT_FOUND", "機材が見つかりません。");
    const body = await jsonBody(context.req);
    if (
      !Number.isSafeInteger(body.version) ||
      Number(body.version) !== Number(before.version)
    )
      throw new ApiError(
        409,
        "VERSION_CONFLICT",
        "他の利用者が機材を更新しました。再読み込みしてください。",
      );
    const reason = stringValue(body, "change_reason", 1, 300);
    const name = stringValue(body, "name", 1, 100);
    const manufacturer = stringValue(body, "manufacturer", 1, 100);
    const modelNumber = stringValue(body, "model_number", 1, 100);
    const selectedLocationId = locationId(body);
    ensureLocation(database, selectedLocationId);
    const serialNumber = optionalString(body, "serial_number", 100);
    const result = database
      .prepare(
        "UPDATE assets SET name = ?, manufacturer = ?, model_number = ?, serial_number = ?, location_id = ?, short_name = ?, notes = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?",
      )
      .run(
        name,
        manufacturer,
        modelNumber,
        serialNumber,
        selectedLocationId,
        optionalString(body, "short_name", 40) ?? "",
        optionalString(body, "notes", 2000) ?? "",
        new Date().toISOString(),
        id,
        Number(body.version),
      );
    if (result.changes !== 1)
      throw new ApiError(
        409,
        "VERSION_CONFLICT",
        "他の利用者が機材を更新しました。再読み込みしてください。",
      );
    const after = assetRow(database, id)!;
    audit(
      database,
      user.id,
      "update_asset",
      "asset",
      id,
      before,
      after,
      reason,
    );
    return context.json(after);
  });

  app.get("/api/v1/locations", (context) => {
    requireUser(database, context.req.header("Cookie"));
    return context.json(
      database
        .prepare(
          "SELECT id, location_code, name, location_type, parent_id, is_active, version FROM locations WHERE archived_at IS NULL ORDER BY location_code",
        )
        .all(),
    );
  });
  app.post("/api/v1/locations", async (context) => {
    const user = requireAnyRole(database, context.req.header("Cookie"), [
      "admin",
      "asset_manager",
    ]);
    const body = await jsonBody(context.req);
    const name = stringValue(body, "name", 1, 100);
    const code = stringValue(body, "location_code", 2, 30).toUpperCase();
    const type = stringValue(body, "location_type", 1, 20);
    if (
      ![
        "site",
        "building",
        "floor",
        "room",
        "warehouse",
        "shelf",
        "external",
      ].includes(type)
    )
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "場所種別が正しくありません。",
      );
    const parentId =
      body.parent_id === null || body.parent_id === undefined
        ? null
        : Number(body.parent_id);
    if (parentId !== null) ensureLocation(database, parentId);
    const result = database
      .prepare(
        "INSERT INTO locations (location_code, name, location_type, parent_id) VALUES (?, ?, ?, ?)",
      )
      .run(code, name, type, parentId);
    const id = Number(result.lastInsertRowid);
    audit(database, user.id, "create_location", "location", id);
    return context.json(
      database.prepare("SELECT * FROM locations WHERE id = ?").get(id),
      201,
    );
  });

  app.post("/api/v1/movements", async (context) => {
    const user = requireAnyRole(database, context.req.header("Cookie"), [
      "admin",
      "asset_manager",
    ]);
    const idempotencyKey = context.req.header("Idempotency-Key");
    if (!idempotencyKey || idempotencyKey.length < 16)
      throw new ApiError(
        400,
        "IDEMPOTENCY_REQUIRED",
        "Idempotency-Keyを指定してください。",
      );
    const body = await jsonBody(context.req);
    const assetIds = body.asset_ids;
    if (
      !Array.isArray(assetIds) ||
      assetIds.length === 0 ||
      assetIds.some((id) => !Number.isSafeInteger(id) || Number(id) < 1)
    )
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "移動する機材を選択してください。",
      );
    const toLocationId = locationId(body);
    ensureLocation(database, toLocationId);
    const reason = optionalString(body, "reason", 300) ?? "";
    const prior = database
      .prepare(
        "SELECT response_status, response_body FROM idempotency_records WHERE idempotency_key = ?",
      )
      .get(idempotencyKey) as
      | { response_status: number; response_body: string }
      | undefined;
    if (prior)
      return context.json(
        JSON.parse(prior.response_body),
        prior.response_status as 201,
      );
    const result = {
      moved_asset_ids: assetIds.map(Number),
      to_location_id: toLocationId,
    };
    database.exec("BEGIN IMMEDIATE");
    try {
      for (const assetId of result.moved_asset_ids) {
        const asset = assetRow(database, assetId);
        if (!asset || asset.archived_at)
          throw new ApiError(404, "ASSET_NOT_FOUND", "機材が見つかりません。");
        if (!["available", "damaged"].includes(String(asset.status)))
          throw new ApiError(
            409,
            "INVALID_ASSET_STATE",
            "この状態の機材は恒久移動できません。",
          );
        database
          .prepare(
            "UPDATE assets SET location_id = ?, version = version + 1, updated_at = ? WHERE id = ?",
          )
          .run(toLocationId, new Date().toISOString(), assetId);
        database
          .prepare(
            "INSERT INTO asset_movements (tenant_id,asset_id,movement_type,from_location_id,to_location_id,reason,actor_user_id) VALUES (1,?,'permanent_move',?,?,?,?)",
          )
          .run(
            assetId,
            Number(asset.location_id),
            toLocationId,
            reason,
            user.id,
          );
        audit(
          database,
          user.id,
          "move_asset",
          "asset",
          assetId,
          { location_id: Number(asset.location_id) },
          { location_id: toLocationId },
          reason,
        );
      }
      database
        .prepare(
          "INSERT INTO idempotency_records (tenant_id,idempotency_key,user_id,request_hash,response_status,response_body) VALUES (1,?,?,?,?,?)",
        )
        .run(
          idempotencyKey,
          user.id,
          JSON.stringify(body),
          201,
          JSON.stringify(result),
        );
      database.exec("COMMIT");
      return context.json(result, 201);
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  });

  app.get("/api/v1/projects", (context) => {
    requireUser(database, context.req.header("Cookie"));
    const rows = database
      .prepare(
        "SELECT id, project_code, name, shooting_location, starts_at, ends_at, owner_user_id, notes, version FROM projects ORDER BY starts_at DESC LIMIT 200",
      )
      .all();
    return context.json({
      items: rows,
      page: 1,
      page_size: rows.length,
      total: rows.length,
      total_pages: 1,
    });
  });
  app.post("/api/v1/projects", async (context) => {
    const user = requireUser(database, context.req.header("Cookie"));
    const body = await jsonBody(context.req);
    const name = stringValue(body, "name", 1, 100);
    const startsAt = stringValue(body, "starts_at", 20, 40);
    const endsAt = stringValue(body, "ends_at", 20, 40);
    if (
      Number.isNaN(Date.parse(startsAt)) ||
      Number.isNaN(Date.parse(endsAt)) ||
      startsAt >= endsAt
    )
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "案件期間が正しくありません。",
      );
    const jst = new Date(new Date(startsAt).getTime() + 9 * 60 * 60 * 1000);
    const calendarYear = jst.getUTCFullYear();
    const fiscalYear =
      jst.getUTCMonth() + 1 >= 4 ? calendarYear : calendarYear - 1;
    const prefix = `PJ-${fiscalYear}-`;
    database.exec("BEGIN IMMEDIATE");
    try {
      const row = database
        .prepare(
          "SELECT MAX(CAST(substr(project_code, 9) AS INTEGER)) AS sequence FROM projects WHERE tenant_id=1 AND project_code LIKE ?",
        )
        .get(`${prefix}%`) as { sequence: number | null };
      const projectCode = `${prefix}${String((row.sequence ?? 0) + 1).padStart(4, "0")}`;
      const result = database
        .prepare(
          "INSERT INTO projects (tenant_id,project_code, name, shooting_location, starts_at, ends_at, owner_user_id, notes) VALUES (1,?, ?, ?, ?, ?, ?, ?)",
        )
        .run(
          projectCode,
          name,
          optionalString(body, "shooting_location", 200) ?? "",
          startsAt,
          endsAt,
          user.id,
          optionalString(body, "notes", 2000) ?? "",
        );
      const id = Number(result.lastInsertRowid);
      audit(database, user.id, "create_project", "project", id, undefined, {
        project_code: projectCode,
      });
      const created = database
        .prepare("SELECT * FROM projects WHERE id = ?")
        .get(id);
      database.exec("COMMIT");
      return context.json(created, 201);
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  });
  app.get("/api/v1/reservations", (context) => {
    requireUser(database, context.req.header("Cookie"));
    const rows = database
      .prepare(
        `SELECT r.id, r.project_id, p.project_code, p.name AS project_name, r.requester_user_id, r.destination, r.starts_at, r.ends_at, r.status, r.notes, r.version,
      COUNT(ra.asset_id) AS asset_count, GROUP_CONCAT(a.asset_code) AS asset_codes
      FROM reservations r JOIN projects p ON p.id = r.project_id
      LEFT JOIN reservation_assets ra ON ra.reservation_id = r.id LEFT JOIN assets a ON a.id = ra.asset_id
      GROUP BY r.id ORDER BY r.starts_at DESC LIMIT 200`,
      )
      .all();
    return context.json({
      items: rows,
      page: 1,
      page_size: rows.length,
      total: rows.length,
      total_pages: 1,
    });
  });
  app.get("/api/v1/reservations/:reservationId/assets", (context) => {
    requireUser(database, context.req.header("Cookie"));
    const reservationId = positiveId(
      context.req.param("reservationId"),
      "予約ID",
    );
    if (
      !database
        .prepare("SELECT 1 FROM reservations WHERE id = ?")
        .get(reservationId)
    )
      throw new ApiError(
        404,
        "RESERVATION_NOT_FOUND",
        "予約が見つかりません。",
      );
    const items = database
      .prepare(
        `SELECT a.id, a.asset_code, a.name, a.manufacturer, a.model_number, a.status,
        ra.checked_out_at, ra.returned_at
        FROM reservation_assets ra JOIN assets a ON a.id = ra.asset_id
        WHERE ra.reservation_id = ? ORDER BY a.asset_code`,
      )
      .all(reservationId);
    return context.json({ items });
  });
  app.post("/api/v1/reservations", async (context) => {
    const user = requireUser(database, context.req.header("Cookie"));
    const body = await jsonBody(context.req);
    const projectId = positiveId(String(body.project_id ?? ""), "案件ID");
    if (!database.prepare("SELECT 1 FROM projects WHERE id = ?").get(projectId))
      throw new ApiError(404, "PROJECT_NOT_FOUND", "案件が見つかりません。");
    const destination = stringValue(body, "destination", 1, 200);
    const startsAt = stringValue(body, "starts_at", 20, 40);
    const endsAt = stringValue(body, "ends_at", 20, 40);
    if (
      Number.isNaN(Date.parse(startsAt)) ||
      Number.isNaN(Date.parse(endsAt)) ||
      startsAt >= endsAt
    )
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "予約期間が正しくありません。",
      );
    const selectedIds = body.asset_ids;
    if (
      !Array.isArray(selectedIds) ||
      selectedIds.length === 0 ||
      selectedIds.some((id) => !Number.isSafeInteger(id) || Number(id) < 1)
    )
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "予約する機材を選択してください。",
      );
    const assetIds = relatedAssetIds(database, [
      ...new Set(selectedIds.map(Number)),
    ]);
    const validAssets = database
      .prepare(
        `SELECT id FROM assets WHERE id IN (${assetIds.map(() => "?").join(",")}) AND archived_at IS NULL AND status = 'available'`,
      )
      .all(...assetIds);
    if (validAssets.length !== assetIds.length)
      throw new ApiError(
        409,
        "ASSET_UNAVAILABLE",
        "予約できない機材、または付属品が含まれています。",
      );
    const conflict = database
      .prepare(
        `SELECT r.id FROM reservations r JOIN reservation_assets ra ON ra.reservation_id = r.id
      WHERE r.status IN ('reserved', 'checked_out', 'overdue') AND r.starts_at < ? AND r.ends_at > ?
      AND ra.asset_id IN (${assetIds.map(() => "?").join(",")}) LIMIT 1`,
      )
      .get(endsAt, startsAt, ...assetIds);
    if (conflict)
      throw new ApiError(
        409,
        "RESERVATION_CONFLICT",
        "親機材、付属品、または対象機材に期間が重複する予約があります。",
      );
    database.exec("BEGIN IMMEDIATE");
    try {
      const result = database
        .prepare(
          "INSERT INTO reservations (tenant_id,project_id,requester_user_id,destination,starts_at,ends_at,status,notes) VALUES (1,?,?,?,?,?,'reserved',?)",
        )
        .run(
          projectId,
          user.id,
          destination,
          startsAt,
          endsAt,
          optionalString(body, "notes", 2000) ?? "",
        );
      const id = Number(result.lastInsertRowid);
      const addAsset = database.prepare(
        "INSERT INTO reservation_assets (tenant_id,reservation_id,asset_id) VALUES (1,?,?)",
      );
      for (const assetId of assetIds) addAsset.run(id, assetId);
      audit(
        database,
        user.id,
        "create_reservation",
        "reservation",
        id,
        undefined,
        { asset_ids: assetIds },
      );
      database.exec("COMMIT");
      return context.json(
        {
          id,
          project_id: projectId,
          asset_ids: assetIds,
          destination,
          starts_at: startsAt,
          ends_at: endsAt,
          status: "reserved",
        },
        201,
      );
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  });
  app.post("/api/v1/reservations/:reservationId/cancel", async (context) => {
    const user = requireUser(database, context.req.header("Cookie"));
    const id = positiveId(context.req.param("reservationId"), "予約ID");
    const reservation = database
      .prepare(
        "SELECT id, requester_user_id, starts_at, status, version FROM reservations WHERE id = ?",
      )
      .get(id) as Record<string, unknown> | undefined;
    if (!reservation)
      throw new ApiError(
        404,
        "RESERVATION_NOT_FOUND",
        "予約が見つかりません。",
      );
    if (
      user.id !== Number(reservation.requester_user_id) &&
      !user.roles.some((role) => ["admin", "asset_manager"].includes(role))
    )
      throw new ApiError(
        403,
        "FORBIDDEN",
        "他の利用者の予約を取り消す権限がありません。",
      );
    const body = await jsonBody(context.req);
    if (
      !Number.isSafeInteger(body.version) ||
      Number(body.version) !== Number(reservation.version)
    )
      throw new ApiError(
        409,
        "VERSION_CONFLICT",
        "予約が更新されています。再読み込みしてください。",
      );
    if (reservation.status !== "reserved")
      throw new ApiError(
        409,
        "INVALID_RESERVATION_STATE",
        "予約済みの予約だけ取り消せます。",
      );
    if (String(reservation.starts_at) <= new Date().toISOString())
      throw new ApiError(
        409,
        "RESERVATION_ALREADY_STARTED",
        "開始済みの予約は取り消せません。",
      );
    const reason = stringValue(body, "reason", 1, 300);
    const result = database
      .prepare(
        "UPDATE reservations SET status = 'cancelled', version = version + 1 WHERE id = ? AND version = ?",
      )
      .run(id, Number(body.version));
    if (result.changes !== 1)
      throw new ApiError(
        409,
        "VERSION_CONFLICT",
        "予約が更新されています。再読み込みしてください。",
      );
    audit(
      database,
      user.id,
      "cancel_reservation",
      "reservation",
      id,
      { status: reservation.status },
      { status: "cancelled" },
      reason,
    );
    return context.json({
      id,
      status: "cancelled",
      version: Number(reservation.version) + 1,
    });
  });

  registerWorkflowRoutes(app, database);
  registerProcurementRoutes(app, database);
  registerMaintenanceRoutes(app, database);
  registerOperationsRoutes(app, database);
  return app;
};
