import type { Hono } from "hono";

import { ApiError } from "./errors.js";

export interface WorkerBindings {
  DB: D1Database;
}

export interface WorkerUser {
  id: number;
  user_id: string;
  display_name: string;
  roles: string[];
  permissions: string[];
  departments: Array<{
    id: number;
    department_code: string;
    name: string;
    unit_type: string;
    is_primary: boolean;
  }>;
  password_reset_required: boolean;
}

const SESSION_SECONDS = 60 * 60 * 12;
// Cloudflare Workers Web Crypto accepts at most 100,000 PBKDF2 iterations.
const PBKDF2_ITERATIONS = 100_000;
const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;
const encoder = new TextEncoder();
const now = () => new Date().toISOString();
const bytesToHex = (bytes: Uint8Array) =>
  [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
const hexToBytes = (value: string) => {
  if (!/^[a-f0-9]+$/i.test(value) || value.length % 2 !== 0)
    throw new ApiError(
      401,
      "INVALID_CREDENTIALS",
      "認証情報が正しくありません。",
    );
  return Uint8Array.from(
    value.match(/.{2}/g)!.map((pair) => Number.parseInt(pair, 16)),
  );
};
const randomHex = (length: number) => {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
};
const sha256 = async (value: string) =>
  bytesToHex(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", encoder.encode(value)),
    ),
  );
const passwordHash = async (password: string, salt: string) => {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: hexToBytes(salt),
      iterations: PBKDF2_ITERATIONS,
    },
    key,
    256,
  );
  return bytesToHex(new Uint8Array(bits));
};
export const createWorkerCredential = async (passwordValue: unknown) => {
  const password = validatePassword(passwordValue);
  const salt = randomHex(16);
  return { salt, hash: await passwordHash(password, salt) };
};
const constantTimeEqual = (left: string, right: string) => {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
};
const readCookie = (header: string | undefined) =>
  header
    ?.split(";")
    .map((value) => value.trim())
    .find((value) => value.startsWith("cinegu_session="))
    ?.slice("cinegu_session=".length);
const sessionCookie = (token: string, maxAge = SESSION_SECONDS) =>
  `cinegu_session=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
const validatePassword = (password: unknown) => {
  if (
    typeof password !== "string" ||
    password.length < 12 ||
    password.length > 128
  )
    throw new ApiError(
      400,
      "INVALID_PASSWORD",
      "パスワードは12〜128文字で入力してください。",
    );
  return password;
};
const readBody = async (request: Request) => {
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

const userFor = async (
  database: D1Database,
  userId: number,
): Promise<WorkerUser> => {
  const user = await database
    .prepare(
      "SELECT id, user_id, display_name, password_reset_required FROM users WHERE id = ?",
    )
    .bind(userId)
    .first<{
      id: number;
      user_id: string;
      display_name: string;
      password_reset_required: number;
    }>();
  if (!user) throw new ApiError(401, "UNAUTHENTICATED", "ログインが必要です。");
  const [roles, permissions, departments] = await database.batch([
    database
      .prepare(
        "SELECT role_code FROM user_roles WHERE user_id = ? ORDER BY role_code",
      )
      .bind(userId),
    database
      .prepare(
        `SELECT permission_code FROM (
          SELECT rp.permission_code FROM user_roles ur JOIN role_permissions rp ON rp.role_code = ur.role_code WHERE ur.user_id = ?
          UNION SELECT up.permission_code FROM user_permissions up WHERE up.user_id = ?
        ) ORDER BY permission_code`,
      )
      .bind(userId, userId),
    database
      .prepare(
        `SELECT d.id, d.department_code, d.name, d.unit_type, ud.is_primary
         FROM user_departments ud JOIN departments d ON d.id = ud.department_id
         WHERE ud.user_id = ? AND d.archived_at IS NULL
         ORDER BY ud.is_primary DESC, d.name`,
      )
      .bind(userId),
  ]);
  return {
    id: user.id,
    user_id: user.user_id,
    display_name: user.display_name,
    roles: ((roles.results ?? []) as Array<Record<string, unknown>>).map(
      (row) => String(row.role_code),
    ),
    permissions: (
      (permissions.results ?? []) as Array<Record<string, unknown>>
    ).map((row) => String(row.permission_code)),
    departments: (
      (departments.results ?? []) as Array<Record<string, unknown>>
    ).map((row) => ({
      id: Number(row.id),
      department_code: String(row.department_code),
      name: String(row.name),
      unit_type: String(row.unit_type),
      is_primary: Boolean(row.is_primary),
    })),
    password_reset_required: Boolean(user.password_reset_required),
  };
};

export const currentWorkerUser = async (
  database: D1Database,
  cookieHeader: string | undefined,
) => {
  const token = readCookie(cookieHeader);
  if (!token) return undefined;
  const session = await database
    .prepare(
      "SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > ? AND revoked_at IS NULL",
    )
    .bind(await sha256(token), now())
    .first<{ user_id: number }>();
  return session ? userFor(database, session.user_id) : undefined;
};

export const registerWorkerAuthRoutes = (
  app: Hono<{ Bindings: WorkerBindings }>,
) => {
  app.post("/api/v1/auth/login", async (context) => {
    const body = await readBody(context.req.raw);
    const userId = typeof body.user_id === "string" ? body.user_id.trim() : "";
    const password = validatePassword(body.password);
    if (!userId)
      throw new ApiError(
        401,
        "INVALID_CREDENTIALS",
        "ユーザーIDまたはパスワードが正しくありません。",
      );
    const row = await context.env.DB.prepare(
      "SELECT id, password_hash, password_salt, password_algorithm, status, locked_until, failed_login_count FROM users WHERE user_id = ? COLLATE NOCASE",
    )
      .bind(userId)
      .first<Record<string, unknown>>();
    const locked = row?.locked_until && String(row.locked_until) > now();
    const valid = Boolean(
      row &&
        row.status === "active" &&
        !locked &&
        row.password_algorithm === "pbkdf2_sha256" &&
        constantTimeEqual(
          await passwordHash(password, String(row.password_salt)),
          String(row.password_hash),
        ),
    );
    await context.env.DB.prepare(
      "INSERT INTO login_attempts (user_identifier, succeeded) VALUES (?, ?)",
    )
      .bind(userId, valid ? 1 : 0)
      .run();
    if (!valid) {
      if (row) {
        const failedCount = Number(row.failed_login_count) + 1;
        const lockedUntil =
          failedCount >= MAX_FAILED_LOGINS
            ? new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString()
            : null;
        await context.env.DB.prepare(
          "UPDATE users SET failed_login_count = ?, locked_until = ?, updated_at = ? WHERE id = ?",
        )
          .bind(
            lockedUntil ? 0 : failedCount,
            lockedUntil,
            now(),
            Number(row.id),
          )
          .run();
      }
      throw new ApiError(
        401,
        "INVALID_CREDENTIALS",
        "ユーザーIDまたはパスワードが正しくありません。",
      );
    }
    const token = randomHex(32);
    const expiresAt = new Date(
      Date.now() + SESSION_SECONDS * 1000,
    ).toISOString();
    await context.env.DB.batch([
      context.env.DB.prepare(
        "UPDATE users SET failed_login_count = 0, locked_until = NULL, last_login_at = ?, updated_at = ? WHERE id = ?",
      ).bind(now(), now(), Number(row!.id)),
      context.env.DB.prepare(
        "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
      ).bind(await sha256(token), Number(row!.id), expiresAt),
    ]);
    context.header("Set-Cookie", sessionCookie(token));
    return context.json({
      user: await userFor(context.env.DB, Number(row!.id)),
    });
  });

  app.get("/api/v1/auth/me", async (context) => {
    const user = await currentWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    if (!user)
      throw new ApiError(401, "UNAUTHENTICATED", "ログインが必要です。");
    return context.json({ user });
  });

  app.post("/api/v1/auth/logout", async (context) => {
    const token = readCookie(context.req.header("Cookie"));
    if (token)
      await context.env.DB.prepare(
        "UPDATE sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL",
      )
        .bind(now(), await sha256(token))
        .run();
    context.header("Set-Cookie", sessionCookie("", 0));
    return context.body(null, 204);
  });

  app.post("/api/v1/auth/password", async (context) => {
    const user = await currentWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    if (!user)
      throw new ApiError(401, "UNAUTHENTICATED", "ログインが必要です。");
    const body = await readBody(context.req.raw);
    const currentPassword = validatePassword(body.current_password);
    const newPassword = validatePassword(body.new_password);
    const credential = await context.env.DB.prepare(
      "SELECT password_hash, password_salt, password_algorithm FROM users WHERE id = ?",
    )
      .bind(user.id)
      .first<Record<string, unknown>>();
    const verified = Boolean(
      credential &&
        credential.password_algorithm === "pbkdf2_sha256" &&
        constantTimeEqual(
          await passwordHash(currentPassword, String(credential.password_salt)),
          String(credential.password_hash),
        ),
    );
    if (!verified)
      throw new ApiError(
        401,
        "INVALID_CREDENTIALS",
        "現在のパスワードが正しくありません。",
      );
    const salt = randomHex(16);
    const hash = await passwordHash(newPassword, salt);
    const changedAt = now();
    await context.env.DB.batch([
      context.env.DB.prepare(
        "UPDATE users SET password_hash = ?, password_salt = ?, password_algorithm = 'pbkdf2_sha256', password_reset_required = 0, updated_at = ? WHERE id = ?",
      ).bind(hash, salt, changedAt, user.id),
      context.env.DB.prepare(
        "UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL",
      ).bind(changedAt, user.id),
      context.env.DB.prepare(
        "INSERT INTO audit_logs (actor_user_id, action, target_type, target_id, reason) VALUES (?, 'change_password', 'user', ?, 'password_reset')",
      ).bind(user.id, String(user.id)),
    ]);
    context.header("Set-Cookie", sessionCookie("", 0));
    return context.body(null, 204);
  });
};

export const requireWorkerUser = async (
  database: D1Database,
  cookieHeader: string | undefined,
) => {
  const user = await currentWorkerUser(database, cookieHeader);
  if (!user) throw new ApiError(401, "UNAUTHENTICATED", "ログインが必要です。");
  return user;
};

export const requireWorkerPermission = async (
  database: D1Database,
  cookieHeader: string | undefined,
  permission: string,
) => {
  const user = await requireWorkerUser(database, cookieHeader);
  if (!user.permissions.includes(permission))
    throw new ApiError(403, "FORBIDDEN", "この操作を行う権限がありません。");
  return user;
};

export const workerAudit = (
  database: D1Database,
  actorUserId: number | null,
  action: string,
  targetType: string,
  targetId: string | number | null,
  reason?: string,
) =>
  database
    .prepare(
      "INSERT INTO audit_logs (actor_user_id, action, target_type, target_id, reason) VALUES (?, ?, ?, ?, ?)",
    )
    .bind(
      actorUserId,
      action,
      targetType,
      targetId === null ? null : String(targetId),
      reason ?? null,
    );
