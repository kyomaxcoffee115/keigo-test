import { randomBytes, scrypt as scryptCallback, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";

import type { AppDatabase } from "./database.js";
import { ApiError } from "./errors.js";

const scrypt = promisify(scryptCallback);
const SESSION_COOKIE = "cinekyu_session";
const SESSION_HOURS = 12;

export type Role = "admin" | "operator" | "viewer";
export interface AuthUser {
  id: number;
  user_id: string;
  display_name: string;
  role: Role;
  status: string;
  must_change_password: boolean;
  avatar_key: string;
}

const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");
const now = () => new Date().toISOString();

export const validateCredentials = (userId: unknown, password: unknown, displayName?: unknown) => {
  if (typeof userId !== "string" || !/^[A-Za-z0-9._-]{3,50}$/.test(userId))
    throw new ApiError(400, "ユーザーIDは英数字と . _ - を使い、3〜50文字で入力してください。");
  if (typeof password !== "string" || password.length < 12 || password.length > 128)
    throw new ApiError(400, "パスワードは12〜128文字で入力してください。");
  if (displayName !== undefined && (typeof displayName !== "string" || !displayName.trim() || displayName.trim().length > 50))
    throw new ApiError(400, "表示名は1〜50文字で入力してください。");
};

export const hashPassword = async (password: string, salt = randomBytes(16).toString("hex")) => ({
  salt,
  hash: (await scrypt(password, salt, 64) as Buffer).toString("hex"),
});

export const verifyPassword = async (password: string, salt: string, storedHash: string) => {
  const actual = await scrypt(password, salt, 64) as Buffer;
  const expected = Buffer.from(storedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
};

export const publicUser = (row: Record<string, unknown>): AuthUser => ({
  id: Number(row.id),
  user_id: String(row.user_id),
  display_name: String(row.display_name),
  role: row.role as Role,
  status: String(row.status),
  must_change_password: Number(row.must_change_password) === 1,
  avatar_key: String(row.avatar_key ?? "cat"),
});

export const readCookie = (header: string | undefined, name: string) =>
  header?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`))?.slice(name.length + 1);

export const sessionCookie = (token: string, maxAge = SESSION_HOURS * 60 * 60) =>
  `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${process.env.NODE_ENV === "production" ? "; Secure" : ""}`;

export const createSession = (database: AppDatabase, userId: number) => {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_HOURS * 60 * 60 * 1000).toISOString();
  database.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)").run(tokenHash(token), userId, expiresAt);
  return token;
};

export const deleteSession = (database: AppDatabase, token: string | undefined) => {
  if (token) database.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash(token));
};

export const sessionUser = (database: AppDatabase, cookieHeader: string | undefined): AuthUser | undefined => {
  const token = readCookie(cookieHeader, SESSION_COOKIE);
  if (!token) return undefined;
  const row = database.prepare(`
    SELECT u.id, u.user_id, u.display_name, u.role, u.status, u.must_change_password, u.avatar_key
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ? AND u.status = 'active'
  `).get(tokenHash(token), now()) as Record<string, unknown> | undefined;
  return row ? publicUser(row) : undefined;
};

export const invalidateUserSessions = (database: AppDatabase, userId: number) =>
  database.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);

export const requireUser = (database: AppDatabase, cookieHeader: string | undefined): AuthUser => {
  const user = sessionUser(database, cookieHeader);
  if (!user) throw new ApiError(401, "ログインが必要です。");
  return user;
};

export const requireRole = (database: AppDatabase, cookieHeader: string | undefined, roles: Role[]) => {
  const user = requireUser(database, cookieHeader);
  if (!roles.includes(user.role)) throw new ApiError(403, "この操作を行う権限がありません。");
  return user;
};

export const recordAudit = (database: AppDatabase, actorUserId: number | null, action: string, targetType: string, targetId?: string | number, detail: Record<string, unknown> = {}) => {
  database.prepare("INSERT INTO audit_logs (actor_user_id, action, target_type, target_id, detail) VALUES (?, ?, ?, ?, ?)")
    .run(actorUserId, action, targetType, targetId === undefined ? null : String(targetId), JSON.stringify(detail));
};

export { SESSION_COOKIE };
