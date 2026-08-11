import type { Hono } from "hono";

import { ApiError } from "./errors.js";

export interface WorkerBindings {
  DB: D1Database;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  PUBLIC_APP_URL?: string;
  PLATFORM_BOOTSTRAP_TOKEN?: string;
}

export interface WorkerTenant {
  id: number;
  tenant_code: string;
  name: string;
  status: "trial" | "active" | "suspended" | "cancelled";
  trial_expires_at: string | null;
}

export interface WorkerUser {
  id: number;
  user_id: string;
  email: string | null;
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
  tenant: WorkerTenant;
}

export const WORKER_SESSION_SECONDS = 60 * 60 * 12;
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
export const randomWorkerHex = (length: number) => {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
};
export const workerSha256 = async (value: string) =>
  bytesToHex(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", encoder.encode(value)),
    ),
  );
export const passwordHash = async (password: string, salt: string) => {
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
  const password = validateWorkerPassword(passwordValue);
  const salt = randomWorkerHex(16);
  return { salt, hash: await passwordHash(password, salt) };
};
export const constantTimeEqual = (left: string, right: string) => {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
};
export const readWorkerCookie = (header: string | undefined) =>
  header
    ?.split(";")
    .map((value) => value.trim())
    .find((value) => value.startsWith("cinegu_session="))
    ?.slice("cinegu_session=".length);
export const workerSessionCookie = (
  token: string,
  maxAge = WORKER_SESSION_SECONDS,
) =>
  `cinegu_session=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
export const validateWorkerPassword = (password: unknown) => {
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
export const verifyWorkerCredential = async (
  password: unknown,
  hash: string,
  salt: string,
) =>
  constantTimeEqual(
    await passwordHash(validateWorkerPassword(password), salt),
    hash,
  );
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

const tenantIsAvailable = (tenant: WorkerTenant) =>
  tenant.status === "active" ||
  (tenant.status === "trial" &&
    tenant.trial_expires_at !== null &&
    tenant.trial_expires_at > now());

export const requireAvailableTenant = (tenant: WorkerTenant) => {
  if (!tenantIsAvailable(tenant))
    throw new ApiError(
      403,
      "TENANT_INACTIVE",
      "この企業の利用は現在停止されています。",
    );
  return tenant;
};

export const userFor = async (
  database: D1Database,
  userId: number,
): Promise<WorkerUser> => {
  const user = await database
    .prepare(
      `SELECT u.id, u.user_id, u.email, u.display_name, u.password_reset_required,
        t.id AS tenant_id, t.tenant_code, t.name AS tenant_name, t.status AS tenant_status,
        t.trial_expires_at
       FROM users u JOIN tenants t ON t.id = u.tenant_id WHERE u.id = ?`,
    )
    .bind(userId)
    .first<{
      id: number;
      user_id: string;
      email: string | null;
      display_name: string;
      password_reset_required: number;
      tenant_id: number;
      tenant_code: string;
      tenant_name: string;
      tenant_status: WorkerTenant["status"];
      trial_expires_at: string | null;
    }>();
  if (!user) throw new ApiError(401, "UNAUTHENTICATED", "ログインが必要です。");
  const [roles, permissions, departments] = await database.batch([
    database
      .prepare(
        "SELECT role_code FROM user_roles WHERE user_id = ? AND tenant_id = ? ORDER BY role_code",
      )
      .bind(userId, user.tenant_id),
    database
      .prepare(
        `SELECT permission_code FROM (
          SELECT rp.permission_code FROM user_roles ur JOIN role_permissions rp ON rp.role_code = ur.role_code WHERE ur.user_id = ? AND ur.tenant_id = ?
          UNION SELECT up.permission_code FROM user_permissions up WHERE up.user_id = ? AND up.tenant_id = ?
        ) ORDER BY permission_code`,
      )
      .bind(userId, user.tenant_id, userId, user.tenant_id),
    database
      .prepare(
        `SELECT d.id, d.department_code, d.name, d.unit_type, ud.is_primary
         FROM user_departments ud JOIN departments d ON d.id = ud.department_id
         WHERE ud.user_id = ? AND d.tenant_id = ? AND d.archived_at IS NULL
         ORDER BY ud.is_primary DESC, d.name`,
      )
      .bind(userId, user.tenant_id),
  ]);
  return {
    id: user.id,
    user_id: user.user_id,
    email: user.email,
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
    tenant: {
      id: user.tenant_id,
      tenant_code: user.tenant_code,
      name: user.tenant_name,
      status: user.tenant_status,
      trial_expires_at: user.trial_expires_at,
    },
  };
};

export const currentWorkerUser = async (
  database: D1Database,
  cookieHeader: string | undefined,
) => {
  const token = readWorkerCookie(cookieHeader);
  if (!token) return undefined;
  const session = await database
    .prepare(
      `SELECT s.user_id,s.revoked_at,t.status AS tenant_status,t.trial_expires_at
       FROM sessions s JOIN users u ON u.id=s.user_id AND u.tenant_id=s.tenant_id
       JOIN tenants t ON t.id=s.tenant_id
       WHERE s.token_hash=? AND s.expires_at>?`,
    )
    .bind(await workerSha256(token), now())
    .first<{
      user_id: number;
      revoked_at: string | null;
      tenant_status: WorkerTenant["status"];
      trial_expires_at: string | null;
    }>();
  if (!session) return undefined;
  if (
    session.revoked_at !== null &&
    tenantIsAvailable({
      id: 0,
      tenant_code: "",
      name: "",
      status: session.tenant_status,
      trial_expires_at: session.trial_expires_at,
    })
  )
    return undefined;
  return userFor(database, session.user_id);
};

export const registerWorkerAuthRoutes = (
  app: Hono<{ Bindings: WorkerBindings }>,
) => {
  app.post("/api/v1/auth/login", async (context) => {
    const body = await readBody(context.req.raw);
    const identifier =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = validateWorkerPassword(body.password);
    if (!identifier)
      throw new ApiError(
        401,
        "INVALID_CREDENTIALS",
        "メールアドレスまたはパスワードが正しくありません。",
      );
    const row = await context.env.DB.prepare(
      `SELECT u.id, u.tenant_id, u.email, u.email_verified_at, u.password_hash, u.password_salt,
        u.password_algorithm, u.status, u.locked_until, u.failed_login_count,
        t.status AS tenant_status, t.trial_expires_at
       FROM users u JOIN tenants t ON t.id = u.tenant_id
       WHERE u.email = ? COLLATE NOCASE`,
    )
      .bind(identifier)
      .first<Record<string, unknown>>();
    const tenant = row
      ? {
          id: Number(row.tenant_id),
          tenant_code: "",
          name: "",
          status: String(row.tenant_status) as WorkerTenant["status"],
          trial_expires_at:
            row.trial_expires_at == null ? null : String(row.trial_expires_at),
        }
      : undefined;
    if (
      tenant?.status === "trial" &&
      tenant.trial_expires_at !== null &&
      tenant.trial_expires_at <= now()
    ) {
      const stoppedAt = now();
      await context.env.DB.batch([
        context.env.DB.prepare(
          "UPDATE tenants SET status='suspended',updated_at=? WHERE id=? AND status='trial'",
        ).bind(stoppedAt, tenant.id),
        context.env.DB.prepare(
          "UPDATE sessions SET revoked_at=? WHERE tenant_id=? AND revoked_at IS NULL",
        ).bind(stoppedAt, tenant.id),
      ]);
      tenant.status = "suspended";
    }
    const locked = row?.locked_until && String(row.locked_until) > now();
    const valid = Boolean(
      row &&
        row.status === "active" &&
        (!row.email || row.email_verified_at) &&
        tenant &&
        tenantIsAvailable(tenant) &&
        !locked &&
        row.password_algorithm === "pbkdf2_sha256" &&
        constantTimeEqual(
          await passwordHash(password, String(row.password_salt)),
          String(row.password_hash),
        ),
    );
    await context.env.DB.prepare(
      "INSERT INTO login_attempts (tenant_id, user_identifier, succeeded) VALUES (?, ?, ?)",
    )
      .bind(tenant?.id ?? null, identifier, valid ? 1 : 0)
      .run();
    if (!valid) {
      if (row) {
        const failedCount = Number(row.failed_login_count) + 1;
        const lockedUntil =
          failedCount >= MAX_FAILED_LOGINS
            ? new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString()
            : null;
        await context.env.DB.prepare(
          "UPDATE users SET failed_login_count = ?, locked_until = ?, updated_at = ? WHERE id = ? AND tenant_id = ?",
        )
          .bind(
            lockedUntil ? 0 : failedCount,
            lockedUntil,
            now(),
            Number(row.id),
            Number(row.tenant_id),
          )
          .run();
      }
      throw new ApiError(
        401,
        "INVALID_CREDENTIALS",
        "メールアドレスまたはパスワードが正しくありません。",
      );
    }
    const token = randomWorkerHex(32);
    const expiresAt = new Date(
      Date.now() + WORKER_SESSION_SECONDS * 1000,
    ).toISOString();
    await context.env.DB.batch([
      context.env.DB.prepare(
        "UPDATE users SET failed_login_count = 0, locked_until = NULL, last_login_at = ?, updated_at = ? WHERE id = ? AND tenant_id = ?",
      ).bind(now(), now(), Number(row!.id), Number(row!.tenant_id)),
      context.env.DB.prepare(
        "INSERT INTO sessions (token_hash, user_id, tenant_id, expires_at) VALUES (?, ?, ?, ?)",
      ).bind(
        await workerSha256(token),
        Number(row!.id),
        Number(row!.tenant_id),
        expiresAt,
      ),
    ]);
    context.header("Set-Cookie", workerSessionCookie(token));
    return context.json({
      user: await userFor(context.env.DB, Number(row!.id)),
    });
  });

  app.get("/api/v1/auth/me", async (context) => {
    const user = await requireWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    return context.json({ user });
  });

  app.post("/api/v1/auth/logout", async (context) => {
    const token = readWorkerCookie(context.req.header("Cookie"));
    if (token)
      await context.env.DB.prepare(
        "UPDATE sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL",
      )
        .bind(now(), await workerSha256(token))
        .run();
    context.header("Set-Cookie", workerSessionCookie("", 0));
    return context.body(null, 204);
  });

  app.post("/api/v1/auth/password", async (context) => {
    const user = await requireWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    const body = await readBody(context.req.raw);
    const currentPassword = validateWorkerPassword(body.current_password);
    const newPassword = validateWorkerPassword(body.new_password);
    const credential = await context.env.DB.prepare(
      "SELECT password_hash, password_salt, password_algorithm FROM users WHERE id = ? AND tenant_id = ?",
    )
      .bind(user.id, user.tenant.id)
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
    const salt = randomWorkerHex(16);
    const hash = await passwordHash(newPassword, salt);
    const changedAt = now();
    await context.env.DB.batch([
      context.env.DB.prepare(
        "UPDATE users SET password_hash = ?, password_salt = ?, password_algorithm = 'pbkdf2_sha256', password_reset_required = 0, updated_at = ? WHERE id = ? AND tenant_id = ?",
      ).bind(hash, salt, changedAt, user.id, user.tenant.id),
      context.env.DB.prepare(
        "UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND tenant_id = ? AND revoked_at IS NULL",
      ).bind(changedAt, user.id, user.tenant.id),
      context.env.DB.prepare(
        "INSERT INTO audit_logs (tenant_id, actor_user_id, action, target_type, target_id, reason) VALUES (?, ?, 'change_password', 'user', ?, 'password_reset')",
      ).bind(user.tenant.id, user.id, String(user.id)),
    ]);
    context.header("Set-Cookie", workerSessionCookie("", 0));
    return context.body(null, 204);
  });
};

export const requireWorkerUser = async (
  database: D1Database,
  cookieHeader: string | undefined,
) => {
  const user = await currentWorkerUser(database, cookieHeader);
  if (!user) throw new ApiError(401, "UNAUTHENTICATED", "ログインが必要です。");
  if (
    user.tenant.status === "trial" &&
    user.tenant.trial_expires_at !== null &&
    user.tenant.trial_expires_at <= now()
  ) {
    const stoppedAt = now();
    await database.batch([
      database
        .prepare(
          "UPDATE tenants SET status='suspended',updated_at=? WHERE id=? AND status='trial'",
        )
        .bind(stoppedAt, user.tenant.id),
      database
        .prepare(
          "UPDATE sessions SET revoked_at=? WHERE tenant_id=? AND revoked_at IS NULL",
        )
        .bind(stoppedAt, user.tenant.id),
    ]);
    user.tenant.status = "suspended";
  }
  requireAvailableTenant(user.tenant);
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
      `INSERT INTO audit_logs (tenant_id, actor_user_id, action, target_type, target_id, reason)
       SELECT tenant_id, ?, ?, ?, ?, ? FROM users WHERE id = ?`,
    )
    .bind(
      actorUserId,
      action,
      targetType,
      targetId === null ? null : String(targetId),
      reason ?? null,
      actorUserId,
    );
