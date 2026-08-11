import {
  createHash,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";

import type { AppDatabase } from "./database.js";
import { ApiError } from "./errors.js";

const scrypt = promisify(scryptCallback);
const SESSION_SECONDS = 60 * 60 * 12;
const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;

export type RoleCode =
  | "admin"
  | "asset_manager"
  | "purchaser_approver"
  | "user"
  | "auditor";
export interface CurrentUser {
  id: number;
  user_id: string;
  display_name: string;
  roles: RoleCode[];
  permissions: string[];
  departments: Array<{
    id: number;
    department_code: string;
    name: string;
    unit_type: string;
    is_primary: boolean;
  }>;
}

const now = () => new Date().toISOString();
const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");
const cookieName = "cinegu_session";

export const createSession = (database: AppDatabase, userId: number) => {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_SECONDS * 1000).toISOString();
  database
    .prepare(
      "INSERT INTO sessions (tenant_id,token_hash,user_id,expires_at) VALUES (1,?,?,?)",
    )
    .run(hashToken(token), userId, expiresAt);
  return token;
};

export const validatePassword = (password: string) => {
  if (password.length < 12 || password.length > 128)
    throw new ApiError(
      400,
      "INVALID_PASSWORD",
      "パスワードは12〜128文字で入力してください。",
    );
};

export const hashPassword = async (
  password: string,
  salt = randomBytes(16).toString("hex"),
) => ({
  salt,
  hash: ((await scrypt(password, salt, 64)) as Buffer).toString("hex"),
});

export const verifyPassword = async (
  password: string,
  salt: string,
  expectedHash: string,
) => {
  const actual = (await scrypt(password, salt, 64)) as Buffer;
  const expected = Buffer.from(expectedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
};

const readCookie = (header: string | undefined) =>
  header
    ?.split(";")
    .map((value) => value.trim())
    .find((value) => value.startsWith(`${cookieName}=`))
    ?.slice(cookieName.length + 1);

const cookie = (token: string, maxAge = SESSION_SECONDS) =>
  `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${process.env.NODE_ENV === "production" ? "; Secure" : ""}`;

const rolesFor = (database: AppDatabase, userId: number): RoleCode[] =>
  database
    .prepare(
      "SELECT role_code FROM user_roles WHERE user_id = ? ORDER BY role_code",
    )
    .all(userId)
    .map((row: Record<string, unknown>) => String(row.role_code) as RoleCode);

const permissionsFor = (database: AppDatabase, userId: number): string[] =>
  database
    .prepare(
      `SELECT permission_code FROM (
         SELECT rp.permission_code FROM user_roles ur
         JOIN role_permissions rp ON rp.role_code = ur.role_code WHERE ur.user_id = ?
         UNION
         SELECT up.permission_code FROM user_permissions up WHERE up.user_id = ?
       ) ORDER BY permission_code`,
    )
    .all(userId, userId)
    .map((row: Record<string, unknown>) => String(row.permission_code));

const departmentsFor = (database: AppDatabase, userId: number) =>
  database
    .prepare(
      `SELECT d.id, d.department_code, d.name, d.unit_type, ud.is_primary
       FROM user_departments ud JOIN departments d ON d.id = ud.department_id
       WHERE ud.user_id = ? AND d.archived_at IS NULL
       ORDER BY ud.is_primary DESC, d.name`,
    )
    .all(userId)
    .map((row: Record<string, unknown>) => ({
      id: Number(row.id),
      department_code: String(row.department_code),
      name: String(row.name),
      unit_type: String(row.unit_type),
      is_primary: Boolean(row.is_primary),
    }));

const serializeUser = (
  database: AppDatabase,
  row: Record<string, unknown>,
): CurrentUser => ({
  id: Number(row.id),
  user_id: String(row.user_id),
  display_name: String(row.display_name),
  roles: rolesFor(database, Number(row.id)),
  permissions: permissionsFor(database, Number(row.id)),
  departments: departmentsFor(database, Number(row.id)),
});

export const currentUser = (
  database: AppDatabase,
  cookieHeader: string | undefined,
): CurrentUser | undefined => {
  const token = readCookie(cookieHeader);
  if (!token) return undefined;
  const row = database
    .prepare(
      `SELECT u.id, u.user_id, u.display_name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ? AND s.revoked_at IS NULL AND u.status = 'active'`,
    )
    .get(hashToken(token), now()) as Record<string, unknown> | undefined;
  return row ? serializeUser(database, row) : undefined;
};

export const requireUser = (
  database: AppDatabase,
  cookieHeader: string | undefined,
) => {
  const user = currentUser(database, cookieHeader);
  if (!user) throw new ApiError(401, "UNAUTHENTICATED", "ログインが必要です。");
  return user;
};

export const requireAnyRole = (
  database: AppDatabase,
  cookieHeader: string | undefined,
  roles: RoleCode[],
) => {
  const user = requireUser(database, cookieHeader);
  if (!user.roles.some((role) => roles.includes(role)))
    throw new ApiError(403, "FORBIDDEN", "この操作を行う権限がありません。");
  return user;
};

export const requirePermission = (
  database: AppDatabase,
  cookieHeader: string | undefined,
  permission: string,
) => {
  const user = requireUser(database, cookieHeader);
  if (!user.permissions.includes(permission))
    throw new ApiError(403, "FORBIDDEN", "この操作を行う権限がありません。");
  return user;
};

export const login = async (
  database: AppDatabase,
  userId: string,
  password: string,
) => {
  const normalized = userId.trim();
  const row = database
    .prepare("SELECT * FROM users WHERE user_id = ? COLLATE NOCASE")
    .get(normalized) as Record<string, unknown> | undefined;
  const locked = row?.locked_until && String(row.locked_until) > now();
  const valid = Boolean(
    row &&
      !locked &&
      row.status === "active" &&
      (await verifyPassword(
        password,
        String(row.password_salt),
        String(row.password_hash),
      )),
  );
  database
    .prepare(
      "INSERT INTO login_attempts (user_identifier, succeeded) VALUES (?, ?)",
    )
    .run(normalized, valid ? 1 : 0);
  if (!valid) {
    if (row) {
      const failed = Number(row.failed_login_count) + 1;
      const lockedUntil =
        failed >= MAX_FAILED_LOGINS
          ? new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString()
          : null;
      database
        .prepare(
          "UPDATE users SET failed_login_count = ?, locked_until = ?, updated_at = ? WHERE id = ?",
        )
        .run(lockedUntil ? 0 : failed, lockedUntil, now(), Number(row.id));
    }
    throw new ApiError(
      401,
      "INVALID_CREDENTIALS",
      "ユーザーIDまたはパスワードが正しくありません。",
    );
  }
  database
    .prepare(
      "UPDATE users SET failed_login_count = 0, locked_until = NULL, last_login_at = ?, updated_at = ? WHERE id = ?",
    )
    .run(now(), now(), Number(row!.id));
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_SECONDS * 1000).toISOString();
  database
    .prepare(
      "INSERT INTO sessions (tenant_id,token_hash,user_id,expires_at) VALUES (1,?,?,?)",
    )
    .run(hashToken(token), Number(row!.id), expiresAt);
  return { user: serializeUser(database, row!), cookie: cookie(token) };
};

export const logout = (
  database: AppDatabase,
  cookieHeader: string | undefined,
) => {
  const token = readCookie(cookieHeader);
  if (token)
    database
      .prepare(
        "UPDATE sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL",
      )
      .run(now(), hashToken(token));
  return cookie("", 0);
};

export const audit = (
  database: AppDatabase,
  actorUserId: number | null,
  action: string,
  targetType: string,
  targetId: string | number | null,
  beforeData?: unknown,
  afterData?: unknown,
  reason?: string,
) => {
  database
    .prepare(
      "INSERT INTO audit_logs (tenant_id,actor_user_id,action,target_type,target_id,before_data,after_data,reason) VALUES (1,?,?,?,?,?,?,?)",
    )
    .run(
      actorUserId,
      action,
      targetType,
      targetId === null ? null : String(targetId),
      beforeData === undefined ? null : JSON.stringify(beforeData),
      afterData === undefined ? null : JSON.stringify(afterData),
      reason ?? null,
    );
};
