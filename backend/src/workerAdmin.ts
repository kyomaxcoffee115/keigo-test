import type { Hono } from "hono";
import { ApiError } from "./errors.js";
import {
  createWorkerCredential,
  requireWorkerPermission,
  requireWorkerUser,
  workerAudit,
  type WorkerBindings,
} from "./workerAuth.js";

const bodyFor = async (request: Request) => {
  try {
    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new Error();
    return body as Record<string, unknown>;
  } catch {
    throw new ApiError(
      400,
      "INVALID_JSON",
      "JSON形式のリクエスト本文を指定してください。",
    );
  }
};
const text = (
  body: Record<string, unknown>,
  key: string,
  min: number,
  max: number,
) => {
  const value = typeof body[key] === "string" ? body[key].trim() : "";
  if (value.length < min || value.length > max)
    throw new ApiError(400, "VALIDATION_ERROR", `${key}が正しくありません。`);
  return value;
};
const id = (value: unknown) => {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1)
    throw new ApiError(400, "VALIDATION_ERROR", "IDが正しくありません。");
  return parsed;
};
const validRoles = [
  "admin",
  "asset_manager",
  "purchaser_approver",
  "user",
  "auditor",
];

export const registerWorkerAdminRoutes = (
  app: Hono<{ Bindings: WorkerBindings }>,
) => {
  app.patch("/api/v1/auth/profile", async (context) => {
    const user = await requireWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    const body = await bodyFor(context.req.raw);
    const displayName = text(body, "display_name", 1, 50);
    await context.env.DB.batch([
      context.env.DB.prepare(
        "UPDATE users SET display_name=?, updated_at=? WHERE id=?",
      ).bind(displayName, new Date().toISOString(), user.id),
      workerAudit(context.env.DB, user.id, "update_profile", "user", user.id),
    ]);
    return context.json({ user: { ...user, display_name: displayName } });
  });
  app.get("/api/v1/auth/access-requests", async (context) => {
    const user = await requireWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    const rows = await context.env.DB.prepare(
      "SELECT id,request_type,requested_value,reason,status,review_reason,created_at,reviewed_at FROM access_requests WHERE requester_user_id=? ORDER BY id DESC",
    )
      .bind(user.id)
      .all();
    return context.json({ items: rows.results ?? [] });
  });
  app.post("/api/v1/auth/access-requests", async (context) => {
    const user = await requireWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    const body = await bodyFor(context.req.raw);
    const requestType = text(body, "request_type", 4, 20);
    const requested = text(body, "requested_value", 1, 100);
    const reason = text(body, "reason", 1, 500);
    if (
      !["role", "permission"].includes(requestType) ||
      (requestType === "role" && !validRoles.includes(requested))
    )
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "変更希望が正しくありません。",
      );
    const created = await context.env.DB.prepare(
      "INSERT INTO access_requests (requester_user_id,request_type,requested_value,reason) VALUES (?,?,?,?) RETURNING id,status,created_at",
    )
      .bind(user.id, requestType, requested, reason)
      .first<Record<string, unknown>>();
    return context.json(
      {
        ...created,
        request_type: requestType,
        requested_value: requested,
        reason,
      },
      201,
    );
  });
  app.get("/api/v1/admin/users", async (context) => {
    await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "users.manage",
    );
    const rows = await context.env.DB.prepare(
      "SELECT u.id,u.user_id,u.display_name,u.status,u.last_login_at,u.created_at,ur.role_code FROM users u LEFT JOIN user_roles ur ON ur.user_id=u.id WHERE u.archived_at IS NULL ORDER BY u.user_id COLLATE NOCASE",
    ).all<Record<string, unknown>>();
    const items = await Promise.all(
      (rows.results ?? []).map(async (row) => ({
        ...row,
        roles: row.role_code ? [String(row.role_code)] : [],
        departments:
          (
            await context.env.DB.prepare(
              "SELECT d.id,d.department_code,d.name,d.unit_type,ud.is_primary FROM user_departments ud JOIN departments d ON d.id=ud.department_id WHERE ud.user_id=? AND d.archived_at IS NULL ORDER BY ud.is_primary DESC,d.name",
            )
              .bind(Number(row.id))
              .all()
          ).results ?? [],
      })),
    );
    return context.json({
      items,
      page: 1,
      page_size: items.length,
      total: items.length,
      total_pages: 1,
    });
  });
  app.post("/api/v1/admin/users", async (context) => {
    const admin = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "users.manage",
    );
    const body = await bodyFor(context.req.raw);
    const userId = text(body, "user_id", 3, 50);
    const displayName = text(body, "display_name", 1, 50);
    const role = text(body, "role", 1, 30);
    if (!/^[A-Za-z0-9._-]+$/.test(userId) || !validRoles.includes(role))
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "ユーザーIDまたはロールが正しくありません。",
      );
    const credential = await createWorkerCredential(body.password);
    try {
      await context.env.DB.batch([
        context.env.DB.prepare(
          "INSERT INTO users (user_id,display_name,password_hash,password_salt,password_algorithm,password_reset_required) VALUES (?,?,?,?,'pbkdf2_sha256',1)",
        ).bind(userId, displayName, credential.hash, credential.salt),
        context.env.DB.prepare(
          "INSERT INTO user_roles (user_id,role_code) SELECT id,? FROM users WHERE user_id=?",
        ).bind(role, userId),
        workerAudit(context.env.DB, admin.id, "create_user", "user", userId),
      ]);
    } catch {
      throw new ApiError(
        409,
        "USER_ID_EXISTS",
        "ユーザーIDはすでに使用されています。",
      );
    }
    const created = await context.env.DB.prepare(
      "SELECT id,user_id,display_name FROM users WHERE user_id=?",
    )
      .bind(userId)
      .first<Record<string, unknown>>();
    return context.json({ ...created, roles: [role] }, 201);
  });
  app.patch("/api/v1/admin/users/:userId", async (context) => {
    const admin = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "users.manage",
    );
    const userId = id(context.req.param("userId"));
    const body = await bodyFor(context.req.raw);
    const status = body.status;
    if (status !== "active" && status !== "suspended")
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "statusにはactiveまたはsuspendedを指定してください。",
      );
    if (userId === admin.id && status === "suspended")
      throw new ApiError(
        409,
        "CANNOT_SUSPEND_SELF",
        "自分自身を停止することはできません。",
      );
    const target = await context.env.DB.prepare(
      "SELECT status FROM users WHERE id=? AND archived_at IS NULL",
    )
      .bind(userId)
      .first<{ status: string }>();
    if (!target)
      throw new ApiError(404, "USER_NOT_FOUND", "ユーザーが見つかりません。");
    const now = new Date().toISOString();
    const results = await context.env.DB.batch([
      context.env.DB.prepare(
        "UPDATE users SET status=?,updated_at=? WHERE id=?",
      ).bind(status, now, userId),
      context.env.DB.prepare(
        "UPDATE sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL AND ?='suspended'",
      ).bind(now, userId, status),
      workerAudit(
        context.env.DB,
        admin.id,
        "update_user_status",
        "user",
        userId,
      ),
    ]);
    return context.json({
      id: userId,
      status,
      revoked_sessions: Number(results[1]?.meta.changes ?? 0),
    });
  });
  app.get("/api/v1/admin/sessions", async (context) => {
    await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "users.manage",
    );
    const rows = await context.env.DB.prepare(
      "SELECT s.id,s.user_id,u.user_id AS login_user_id,u.display_name,s.created_at,s.expires_at,s.revoked_at,CASE WHEN s.revoked_at IS NULL AND s.expires_at>? THEN 1 ELSE 0 END AS is_active FROM sessions s JOIN users u ON u.id=s.user_id ORDER BY s.created_at DESC LIMIT 200",
    )
      .bind(new Date().toISOString())
      .all();
    const items = rows.results ?? [];
    return context.json({
      items,
      page: 1,
      page_size: items.length,
      total: items.length,
      total_pages: 1,
    });
  });
  app.delete("/api/v1/admin/sessions/:sessionId", async (context) => {
    const admin = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "users.manage",
    );
    const sessionId = id(context.req.param("sessionId"));
    const result = await context.env.DB.prepare(
      "UPDATE sessions SET revoked_at=? WHERE id=? AND revoked_at IS NULL",
    )
      .bind(new Date().toISOString(), sessionId)
      .run();
    if (!result.meta.changes)
      throw new ApiError(
        404,
        "SESSION_NOT_FOUND",
        "有効なセッションが見つかりません。",
      );
    await workerAudit(
      context.env.DB,
      admin.id,
      "revoke_session",
      "session",
      sessionId,
    ).run();
    return context.body(null, 204);
  });
  app.patch("/api/v1/admin/users/:userId/departments", async (context) => {
    const admin = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "users.manage",
    );
    const userId = id(context.req.param("userId"));
    const body = await bodyFor(context.req.raw);
    if (
      !Array.isArray(body.department_ids) ||
      body.department_ids.some(
        (value) => !Number.isSafeInteger(value) || Number(value) < 1,
      )
    )
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "所属部門を正しく指定してください。",
      );
    const ids = [...new Set(body.department_ids.map(Number))];
    const primary =
      body.primary_department_id == null
        ? null
        : id(body.primary_department_id);
    if (primary && !ids.includes(primary))
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "主所属は所属部門から選択してください。",
      );
    if (ids.length) {
      const rows = await context.env.DB.prepare(
        `SELECT id FROM departments WHERE id IN (${ids.map(() => "?").join(",")}) AND archived_at IS NULL`,
      )
        .bind(...ids)
        .all();
      if ((rows.results?.length ?? 0) !== ids.length)
        throw new ApiError(
          404,
          "DEPARTMENT_NOT_FOUND",
          "所属先に利用できない組織が含まれています。",
        );
    }
    await context.env.DB.batch([
      context.env.DB.prepare(
        "DELETE FROM user_departments WHERE user_id=?",
      ).bind(userId),
      ...ids.map((departmentId) =>
        context.env.DB.prepare(
          "INSERT INTO user_departments (user_id,department_id,is_primary) VALUES (?,?,?)",
        ).bind(userId, departmentId, departmentId === primary ? 1 : 0),
      ),
      workerAudit(
        context.env.DB,
        admin.id,
        "update_user_departments",
        "user",
        userId,
      ),
    ]);
    return context.json({
      user_id: userId,
      department_ids: ids,
      primary_department_id: primary,
    });
  });
  app.get("/api/v1/admin/access-requests", async (context) => {
    await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "users.manage",
    );
    const rows = await context.env.DB.prepare(
      "SELECT ar.id,ar.requester_user_id,u.user_id,u.display_name,ar.request_type,ar.requested_value,ar.reason,ar.status,ar.review_reason,ar.created_at,ar.reviewed_at FROM access_requests ar JOIN users u ON u.id=ar.requester_user_id ORDER BY ar.status='pending' DESC,ar.id DESC LIMIT 200",
    ).all();
    return context.json({ items: rows.results ?? [] });
  });
  app.post(
    "/api/v1/admin/access-requests/:requestId/decision",
    async (context) => {
      const admin = await requireWorkerPermission(
        context.env.DB,
        context.req.header("Cookie"),
        "users.manage",
      );
      const requestId = id(context.req.param("requestId"));
      const body = await bodyFor(context.req.raw);
      const decision = text(body, "decision", 8, 8);
      const reason = text(body, "review_reason", 1, 500);
      if (!["approved", "rejected"].includes(decision))
        throw new ApiError(
          400,
          "VALIDATION_ERROR",
          "審査結果が正しくありません。",
        );
      const request = await context.env.DB.prepare(
        "SELECT requester_user_id,request_type,requested_value,status FROM access_requests WHERE id=?",
      )
        .bind(requestId)
        .first<Record<string, unknown>>();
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
      const statements: D1PreparedStatement[] = [];
      if (decision === "approved") {
        if (request.request_type === "role")
          statements.push(
            context.env.DB.prepare(
              "DELETE FROM user_roles WHERE user_id=?",
            ).bind(Number(request.requester_user_id)),
            context.env.DB.prepare(
              "INSERT INTO user_roles (user_id,role_code) VALUES (?,?)",
            ).bind(
              Number(request.requester_user_id),
              String(request.requested_value),
            ),
          );
        else
          statements.push(
            context.env.DB.prepare(
              "INSERT OR IGNORE INTO user_permissions (user_id,permission_code,granted_by_user_id) VALUES (?,?,?)",
            ).bind(
              Number(request.requester_user_id),
              String(request.requested_value),
              admin.id,
            ),
          );
      }
      statements.push(
        context.env.DB.prepare(
          "UPDATE access_requests SET status=?,reviewed_by_user_id=?,review_reason=?,reviewed_at=? WHERE id=?",
        ).bind(decision, admin.id, reason, new Date().toISOString(), requestId),
        workerAudit(
          context.env.DB,
          admin.id,
          "review_access_request",
          "access_request",
          requestId,
          reason,
        ),
      );
      await context.env.DB.batch(statements);
      return context.json({ id: requestId, status: decision });
    },
  );
};
