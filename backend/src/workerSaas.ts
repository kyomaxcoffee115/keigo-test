import type { Hono } from "hono";

import { ApiError } from "./errors.js";
import {
  createWorkerCredential,
  randomWorkerHex,
  requireWorkerPermission,
  readWorkerCookie,
  validateWorkerPassword,
  verifyWorkerCredential,
  workerSessionCookie,
  workerSha256,
  WORKER_SESSION_SECONDS,
  type WorkerBindings,
} from "./workerAuth.js";

const TOKEN_HOURS = 24;
const TRIAL_DAYS = 14;
const RATE_LIMIT_PER_HOUR = 5;

const now = () => new Date().toISOString();
const future = (hours: number) =>
  new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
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
const bodyFor = async (request: Request) => {
  try {
    const value = await request.json();
    if (!value || typeof value !== "object" || Array.isArray(value))
      throw new Error();
    return value as Record<string, unknown>;
  } catch {
    throw new ApiError(
      400,
      "INVALID_JSON",
      "JSON形式のリクエスト本文を指定してください。",
    );
  }
};
const email = (value: string) => {
  const normalized = value.trim().toLowerCase();
  if (normalized.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized))
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      "メールアドレスが正しくありません。",
    );
  return normalized;
};
const tenantCode = (value: string) => {
  const normalized = value.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{1,30}$/.test(normalized))
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      "企業コードは英小文字・数字・ハイフンで2〜31文字にしてください。",
    );
  return normalized;
};
const platformCookie = (token: string, maxAge = WORKER_SESSION_SECONDS) =>
  `cinegu_platform_session=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
const readPlatformCookie = (header: string | undefined) =>
  header
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("cinegu_platform_session="))
    ?.slice("cinegu_platform_session=".length);

const rateLimit = async (database: D1Database, key: string) => {
  const from = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const existing = await database
    .prepare(
      "SELECT COUNT(*) AS count FROM signup_rate_limits WHERE rate_key=? AND requested_at>=?",
    )
    .bind(key, from)
    .first<{ count: number }>();
  if (Number(existing?.count ?? 0) >= RATE_LIMIT_PER_HOUR)
    throw new ApiError(
      429,
      "RATE_LIMITED",
      "しばらくしてから再度お試しください。",
    );
  await database
    .prepare("INSERT INTO signup_rate_limits (rate_key) VALUES (?)")
    .bind(key)
    .run();
};

const sendVerificationEmail = async (
  env: WorkerBindings,
  recipient: string,
  token: string,
  tenantName: string,
) => {
  if (!env.RESEND_API_KEY || !env.RESEND_FROM_EMAIL)
    throw new ApiError(
      503,
      "EMAIL_DELIVERY_UNAVAILABLE",
      "認証メールの送信設定がまだ完了していません。",
    );
  const base = (
    env.PUBLIC_APP_URL ?? "https://cinegu-equipment.y-murakami-969.workers.dev"
  ).replace(/\/$/, "");
  const verificationUrl = `${base}/?verify=${encodeURIComponent(token)}`;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: env.RESEND_FROM_EMAIL,
      to: [recipient],
      subject: `【CINEGU】${tenantName} の利用開始を確認してください`,
      text: `以下のURLを24時間以内に開いて、企業管理者メールアドレスを確認してください。\n${verificationUrl}`,
    }),
  });
  if (!response.ok)
    throw new ApiError(
      503,
      "EMAIL_DELIVERY_FAILED",
      "認証メールを送信できませんでした。",
    );
};

const createVerification = async (
  database: D1Database,
  tenantId: number,
  userId: number,
  purpose: "signup" | "invite",
) => {
  const token = randomWorkerHex(32);
  await database
    .prepare(
      "INSERT INTO tenant_email_verification_tokens (tenant_id,user_id,purpose,token_hash,expires_at) VALUES (?,?,?,?,?)",
    )
    .bind(
      tenantId,
      userId,
      purpose,
      await workerSha256(token),
      future(TOKEN_HOURS),
    )
    .run();
  return token;
};

const requirePlatformUser = async (
  database: D1Database,
  cookieHeader: string | undefined,
) => {
  const token = readPlatformCookie(cookieHeader);
  if (!token)
    throw new ApiError(
      401,
      "PLATFORM_UNAUTHENTICATED",
      "運営者ログインが必要です。",
    );
  const user = await database
    .prepare(
      `SELECT pu.id,pu.email,pu.display_name FROM platform_sessions ps
       JOIN platform_users pu ON pu.id=ps.platform_user_id
       WHERE ps.token_hash=? AND ps.expires_at>? AND ps.revoked_at IS NULL AND pu.status='active'`,
    )
    .bind(await workerSha256(token), now())
    .first<{ id: number; email: string; display_name: string }>();
  if (!user)
    throw new ApiError(
      401,
      "PLATFORM_UNAUTHENTICATED",
      "運営者ログインが必要です。",
    );
  return user;
};

export const registerWorkerSaasRoutes = (
  app: Hono<{ Bindings: WorkerBindings }>,
) => {
  app.post("/api/v1/public/tenants/sign-up", async (context) => {
    // メールを送れない状態で、ログイン不能な企業だけを作らない。
    if (!context.env.RESEND_API_KEY || !context.env.RESEND_FROM_EMAIL)
      throw new ApiError(
        503,
        "EMAIL_DELIVERY_UNAVAILABLE",
        "認証メールの送信設定がまだ完了していません。",
      );
    const body = await bodyFor(context.req.raw);
    const name = text(body, "tenant_name", 1, 120);
    const code = tenantCode(text(body, "tenant_code", 2, 31));
    const administratorEmail = email(text(body, "email", 3, 254));
    const displayName = text(body, "display_name", 1, 50);
    const password = validateWorkerPassword(body.password);
    const sourceIp = context.req.header("CF-Connecting-IP") ?? "unknown";
    await Promise.all([
      rateLimit(context.env.DB, `email:${administratorEmail}`),
      rateLimit(context.env.DB, `ip:${sourceIp}`),
    ]);
    const trialExpiresAt = new Date(
      Date.now() + TRIAL_DAYS * 86_400_000,
    ).toISOString();
    const credential = await createWorkerCredential(password);
    let tenantId: number;
    try {
      const tenant = await context.env.DB.prepare(
        "INSERT INTO tenants (tenant_code,name,status,trial_expires_at) VALUES (?,?,'trial',?) RETURNING id",
      )
        .bind(code, name, trialExpiresAt)
        .first<{ id: number }>();
      if (!tenant) throw new Error("tenant insert failed");
      tenantId = tenant.id;
      const user = await context.env.DB.prepare(
        "INSERT INTO users (tenant_id,user_id,email,display_name,password_hash,password_salt,password_algorithm,password_reset_required,status) VALUES (?,?,?,?,?,?,'pbkdf2_sha256',0,'active') RETURNING id",
      )
        .bind(
          tenantId,
          `${code}.${randomWorkerHex(6)}`,
          administratorEmail,
          displayName,
          credential.hash,
          credential.salt,
        )
        .first<{ id: number }>();
      if (!user) throw new Error("user insert failed");
      await context.env.DB.batch([
        context.env.DB.prepare(
          "UPDATE tenants SET created_by_user_id=?,updated_at=? WHERE id=?",
        ).bind(user.id, now(), tenantId),
        context.env.DB.prepare(
          "INSERT INTO user_roles (tenant_id,user_id,role_code) VALUES (?,?,'admin')",
        ).bind(tenantId, user.id),
      ]);
      const token = await createVerification(
        context.env.DB,
        tenantId,
        user.id,
        "signup",
      );
      await sendVerificationEmail(context.env, administratorEmail, token, name);
    } catch (cause) {
      if (cause instanceof ApiError) throw cause;
      throw new ApiError(
        409,
        "TENANT_OR_EMAIL_EXISTS",
        "企業コードまたはメールアドレスはすでに使用されています。",
      );
    }
    return context.json(
      {
        tenant_code: code,
        status: "verification_pending",
        trial_expires_at: trialExpiresAt,
      },
      201,
    );
  });

  app.post("/api/v1/public/email-verifications/confirm", async (context) => {
    const body = await bodyFor(context.req.raw);
    const token = text(body, "token", 32, 128);
    const record = await context.env.DB.prepare(
      `SELECT id,tenant_id,user_id,purpose FROM tenant_email_verification_tokens
       WHERE token_hash=? AND consumed_at IS NULL AND expires_at>?`,
    )
      .bind(await workerSha256(token), now())
      .first<{
        id: number;
        tenant_id: number;
        user_id: number;
        purpose: "signup" | "invite";
      }>();
    if (!record)
      throw new ApiError(
        400,
        "INVALID_VERIFICATION_TOKEN",
        "認証リンクが無効または期限切れです。",
      );
    const credential =
      record.purpose === "invite"
        ? await createWorkerCredential(body.password)
        : null;
    await context.env.DB.batch([
      context.env.DB.prepare(
        "UPDATE tenant_email_verification_tokens SET consumed_at=? WHERE id=?",
      ).bind(now(), record.id),
      context.env.DB.prepare(
        "UPDATE users SET email_verified_at=?, password_hash=COALESCE(?,password_hash), password_salt=COALESCE(?,password_salt), password_reset_required=CASE WHEN ? IS NULL THEN password_reset_required ELSE 0 END, updated_at=? WHERE id=? AND tenant_id=?",
      ).bind(
        now(),
        credential?.hash ?? null,
        credential?.salt ?? null,
        credential?.hash ?? null,
        now(),
        record.user_id,
        record.tenant_id,
      ),
      context.env.DB.prepare(
        "INSERT INTO audit_logs (tenant_id,actor_user_id,action,target_type,target_id,reason) VALUES (?,?,'verify_email','user',?,'email_verification')",
      ).bind(record.tenant_id, record.user_id, String(record.user_id)),
    ]);
    return context.json({ verified: true });
  });

  app.post("/api/v1/public/email-verifications/resend", async (context) => {
    if (!context.env.RESEND_API_KEY || !context.env.RESEND_FROM_EMAIL)
      throw new ApiError(
        503,
        "EMAIL_DELIVERY_UNAVAILABLE",
        "認証メールの送信設定がまだ完了していません。",
      );
    const body = await bodyFor(context.req.raw);
    const accountEmail = email(text(body, "email", 3, 254));
    const sourceIp = context.req.header("CF-Connecting-IP") ?? "unknown";
    await Promise.all([
      rateLimit(context.env.DB, `verify-email:${accountEmail}`),
      rateLimit(context.env.DB, `verify-ip:${sourceIp}`),
    ]);
    const target = await context.env.DB.prepare(
      "SELECT u.id,u.tenant_id,u.invitation_sent_at,t.name FROM users u JOIN tenants t ON t.id=u.tenant_id WHERE u.email=? AND u.email_verified_at IS NULL AND u.status='active'",
    )
      .bind(accountEmail)
      .first<{
        id: number;
        tenant_id: number;
        invitation_sent_at: string | null;
        name: string;
      }>();
    // アカウント列挙を防ぐため、存在しない場合も同じ応答を返す。
    if (target) {
      await context.env.DB.prepare(
        "UPDATE tenant_email_verification_tokens SET consumed_at=? WHERE user_id=? AND consumed_at IS NULL",
      )
        .bind(now(), target.id)
        .run();
      const token = await createVerification(
        context.env.DB,
        target.tenant_id,
        target.id,
        target.invitation_sent_at ? "invite" : "signup",
      );
      await sendVerificationEmail(
        context.env,
        accountEmail,
        token,
        target.name,
      );
    }
    return context.json({ accepted: true });
  });

  app.post("/api/v1/admin/invitations", async (context) => {
    const admin = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "users.manage",
    );
    if (!context.env.RESEND_API_KEY || !context.env.RESEND_FROM_EMAIL)
      throw new ApiError(
        503,
        "EMAIL_DELIVERY_UNAVAILABLE",
        "認証メールの送信設定がまだ完了していません。",
      );
    const body = await bodyFor(context.req.raw);
    const invitedEmail = email(text(body, "email", 3, 254));
    const displayName = text(body, "display_name", 1, 50);
    const role = text(body, "role", 1, 30);
    const existingUserId = Number(body.existing_user_id ?? 0);
    if (
      body.existing_user_id !== undefined &&
      (!Number.isSafeInteger(existingUserId) || existingUserId < 1)
    )
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "既存ユーザーIDが正しくありません。",
      );
    if (
      ![
        "admin",
        "asset_manager",
        "purchaser_approver",
        "user",
        "auditor",
      ].includes(role)
    )
      throw new ApiError(400, "VALIDATION_ERROR", "ロールが正しくありません。");
    const credential = await createWorkerCredential(randomWorkerHex(32));
    try {
      if (existingUserId) {
        const existing = await context.env.DB.prepare(
          "SELECT id,email_verified_at FROM users WHERE id=? AND tenant_id=? AND status='suspended' AND archived_at IS NULL",
        )
          .bind(existingUserId, admin.tenant.id)
          .first<{ id: number; email_verified_at: string | null }>();
        if (!existing)
          throw new ApiError(
            404,
            "USER_NOT_FOUND",
            "再招待できる停止中ユーザーが見つかりません。",
          );
        if (existing.email_verified_at)
          throw new ApiError(
            409,
            "USER_ALREADY_VERIFIED",
            "認証済みユーザーは通常の状態変更を使用してください。",
          );
        const changedAt = now();
        await context.env.DB.batch([
          context.env.DB.prepare(
            "UPDATE users SET email=?,display_name=?,password_hash=?,password_salt=?,password_algorithm='pbkdf2_sha256',password_reset_required=1,status='active',invitation_sent_at=?,updated_at=? WHERE id=? AND tenant_id=?",
          ).bind(
            invitedEmail,
            displayName,
            credential.hash,
            credential.salt,
            changedAt,
            changedAt,
            existingUserId,
            admin.tenant.id,
          ),
          context.env.DB.prepare(
            "DELETE FROM user_roles WHERE tenant_id=? AND user_id=?",
          ).bind(admin.tenant.id, existingUserId),
          context.env.DB.prepare(
            "INSERT INTO user_roles(tenant_id,user_id,role_code) VALUES (?,?,?)",
          ).bind(admin.tenant.id, existingUserId, role),
        ]);
        const token = await createVerification(
          context.env.DB,
          admin.tenant.id,
          existingUserId,
          "invite",
        );
        await sendVerificationEmail(
          context.env,
          invitedEmail,
          token,
          admin.tenant.name,
        );
        await context.env.DB.prepare(
          "INSERT INTO audit_logs (tenant_id,actor_user_id,action,target_type,target_id,reason) VALUES (?,?,?,?,?,'existing_user_email_invitation')",
        )
          .bind(
            admin.tenant.id,
            admin.id,
            "invite_user",
            "user",
            String(existingUserId),
          )
          .run();
        return context.json(
          { id: existingUserId, email: invitedEmail, status: "invited" },
          201,
        );
      }
      const created = await context.env.DB.prepare(
        "INSERT INTO users (tenant_id,user_id,email,display_name,password_hash,password_salt,password_algorithm,password_reset_required,status,invitation_sent_at) VALUES (?,?,?,?,?,?,'pbkdf2_sha256',1,'active',?) RETURNING id",
      )
        .bind(
          admin.tenant.id,
          `${admin.tenant.tenant_code}.${randomWorkerHex(6)}`,
          invitedEmail,
          displayName,
          credential.hash,
          credential.salt,
          now(),
        )
        .first<{ id: number }>();
      if (!created) throw new Error("invite insert failed");
      await context.env.DB.prepare(
        "INSERT INTO user_roles (tenant_id,user_id,role_code) VALUES (?,?,?)",
      )
        .bind(admin.tenant.id, created.id, role)
        .run();
      const token = await createVerification(
        context.env.DB,
        admin.tenant.id,
        created.id,
        "invite",
      );
      await sendVerificationEmail(
        context.env,
        invitedEmail,
        token,
        admin.tenant.name,
      );
      await context.env.DB.prepare(
        "INSERT INTO audit_logs (tenant_id,actor_user_id,action,target_type,target_id,reason) VALUES (?,?,?,?,?,'email_invitation')",
      )
        .bind(
          admin.tenant.id,
          admin.id,
          "invite_user",
          "user",
          String(created.id),
        )
        .run();
      return context.json(
        { id: created.id, email: invitedEmail, status: "invited" },
        201,
      );
    } catch (cause) {
      if (cause instanceof ApiError) throw cause;
      throw new ApiError(
        409,
        "EMAIL_ALREADY_EXISTS",
        "このメールアドレスはすでに使用されています。",
      );
    }
  });

  app.post("/api/v1/platform/bootstrap", async (context) => {
    if (
      !context.env.PLATFORM_BOOTSTRAP_TOKEN ||
      context.req.header("X-Platform-Bootstrap-Token") !==
        context.env.PLATFORM_BOOTSTRAP_TOKEN
    )
      throw new ApiError(404, "NOT_FOUND", "見つかりません。");
    const count = await context.env.DB.prepare(
      "SELECT COUNT(*) AS count FROM platform_users",
    ).first<{ count: number }>();
    if (Number(count?.count ?? 0) > 0)
      throw new ApiError(
        409,
        "PLATFORM_ALREADY_BOOTSTRAPPED",
        "運営者はすでに作成されています。",
      );
    const body = await bodyFor(context.req.raw);
    const credential = await createWorkerCredential(body.password);
    const created = await context.env.DB.prepare(
      "INSERT INTO platform_users (email,display_name,password_hash,password_salt) VALUES (?,?,?,?) RETURNING id,email,display_name",
    )
      .bind(
        email(text(body, "email", 3, 254)),
        text(body, "display_name", 1, 50),
        credential.hash,
        credential.salt,
      )
      .first<Record<string, unknown>>();
    return context.json({ user: created }, 201);
  });

  app.post("/api/v1/platform/auth/login", async (context) => {
    const body = await bodyFor(context.req.raw);
    const accountEmail = email(text(body, "email", 3, 254));
    const row = await context.env.DB.prepare(
      "SELECT id,password_hash,password_salt,status FROM platform_users WHERE email=?",
    )
      .bind(accountEmail)
      .first<Record<string, unknown>>();
    const valid = Boolean(
      row &&
        row.status === "active" &&
        (await verifyWorkerCredential(
          body.password,
          String(row.password_hash),
          String(row.password_salt),
        )),
    );
    if (!valid)
      throw new ApiError(
        401,
        "INVALID_CREDENTIALS",
        "メールアドレスまたはパスワードが正しくありません。",
      );
    const token = randomWorkerHex(32);
    await context.env.DB.prepare(
      "INSERT INTO platform_sessions (token_hash,platform_user_id,expires_at) VALUES (?,?,?)",
    )
      .bind(await workerSha256(token), Number(row!.id), future(12))
      .run();
    context.header("Set-Cookie", platformCookie(token));
    return context.json({ logged_in: true });
  });

  app.post("/api/v1/platform/auth/logout", async (context) => {
    const token = readPlatformCookie(context.req.header("Cookie"));
    if (token)
      await context.env.DB.prepare(
        "UPDATE platform_sessions SET revoked_at=? WHERE token_hash=? AND revoked_at IS NULL",
      )
        .bind(now(), await workerSha256(token))
        .run();
    context.header("Set-Cookie", platformCookie("", 0));
    return context.body(null, 204);
  });

  app.get("/api/v1/platform/auth/me", async (context) => {
    const user = await requirePlatformUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    return context.json({ user });
  });

  app.get("/api/v1/platform/tenants", async (context) => {
    await requirePlatformUser(context.env.DB, context.req.header("Cookie"));
    const stoppedAt = now();
    const expired = await context.env.DB.prepare(
      "SELECT id FROM tenants WHERE status='trial' AND trial_expires_at<=?",
    )
      .bind(stoppedAt)
      .all<{ id: number }>();
    if (expired.results?.length)
      await context.env.DB.batch([
        ...expired.results.map((tenant) =>
          context.env.DB.prepare(
            "UPDATE tenants SET status='suspended',updated_at=? WHERE id=? AND status='trial'",
          ).bind(stoppedAt, tenant.id),
        ),
        ...expired.results.map((tenant) =>
          context.env.DB.prepare(
            "UPDATE sessions SET revoked_at=? WHERE tenant_id=? AND revoked_at IS NULL",
          ).bind(stoppedAt, tenant.id),
        ),
      ]);
    const rows = await context.env.DB.prepare(
      `SELECT t.id,t.tenant_code,t.name,t.status,t.trial_expires_at,t.created_at,
        (SELECT COUNT(*) FROM users u WHERE u.tenant_id=t.id AND u.archived_at IS NULL) AS user_count,
        (SELECT COUNT(*) FROM assets a WHERE a.tenant_id=t.id AND a.archived_at IS NULL) AS asset_count
       FROM tenants t ORDER BY t.created_at DESC`,
    ).all();
    return context.json({ items: rows.results ?? [] });
  });

  app.patch("/api/v1/platform/tenants/:tenantId", async (context) => {
    await requirePlatformUser(context.env.DB, context.req.header("Cookie"));
    const tenantId = Number(context.req.param("tenantId"));
    if (!Number.isSafeInteger(tenantId) || tenantId < 1)
      throw new ApiError(400, "VALIDATION_ERROR", "企業IDが正しくありません。");
    const body = await bodyFor(context.req.raw);
    const status = body.status;
    // trial はセルフ登録時のみ設定する。既存企業を trial に戻すと
    // 試用期限の整合性を壊すため、運営者の状態変更では受け付けない。
    if (!["active", "suspended", "cancelled"].includes(String(status)))
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "契約状態が正しくありません。",
      );
    const result = await context.env.DB.prepare(
      "UPDATE tenants SET status=?,updated_at=? WHERE id=?",
    )
      .bind(status, now(), tenantId)
      .run();
    if (!result.meta.changes)
      throw new ApiError(404, "TENANT_NOT_FOUND", "企業が見つかりません。");
    if (status !== "active")
      await context.env.DB.prepare(
        "UPDATE sessions SET revoked_at=? WHERE tenant_id=? AND revoked_at IS NULL",
      )
        .bind(now(), tenantId)
        .run();
    return context.json({ id: tenantId, status });
  });
};
