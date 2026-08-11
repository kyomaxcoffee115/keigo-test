import type { Hono } from "hono";

import { ApiError } from "./errors.js";
import {
  requireWorkerUser,
  workerAudit,
  type WorkerBindings,
  type WorkerUser,
} from "./workerAuth.js";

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

const text = (
  body: Record<string, unknown>,
  key: string,
  minimum: number,
  maximum: number,
) => {
  const value = typeof body[key] === "string" ? body[key].trim() : "";
  if (value.length < minimum || value.length > maximum)
    throw new ApiError(400, "VALIDATION_ERROR", `${key}が正しくありません。`);
  return value;
};

const positiveId = (value: unknown, label: string) => {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1)
    throw new ApiError(400, "VALIDATION_ERROR", `${label}が正しくありません。`);
  return id;
};

const hasRole = (user: WorkerUser, roles: string[]) =>
  user.roles.some((role) => roles.includes(role));

const idempotencyKey = (value: string | undefined) => {
  if (!value || value.length < 16 || value.length > 128)
    throw new ApiError(
      400,
      "IDEMPOTENCY_REQUIRED",
      "16〜128文字のIdempotency-Keyを指定してください。",
    );
  return value;
};

const assetCodes = (body: Record<string, unknown>) => {
  if (
    !Array.isArray(body.asset_codes) ||
    body.asset_codes.length === 0 ||
    body.asset_codes.some(
      (code) => typeof code !== "string" || !/^CG-[0-9]{6,}$/.test(code),
    )
  )
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      "asset_codesに機材IDを指定してください。",
    );
  return [...new Set(body.asset_codes as string[])];
};

const existingIdempotency = async (
  database: D1Database,
  tenantId: number,
  key: string,
  body: Record<string, unknown>,
) => {
  const row = await database
    .prepare(
      "SELECT request_hash, response_status, response_body FROM idempotency_records WHERE idempotency_key = ? AND tenant_id = ?",
    )
    .bind(key, tenantId)
    .first<{
      request_hash: string;
      response_status: number;
      response_body: string;
    }>();
  if (!row) return undefined;
  if (row.request_hash !== JSON.stringify(body))
    throw new ApiError(
      409,
      "IDEMPOTENCY_CONFLICT",
      "同じIdempotency-Keyが異なる操作に使用されています。",
    );
  return { status: row.response_status, body: JSON.parse(row.response_body) };
};

const relatedAssetIds = async (
  database: D1Database,
  tenantId: number,
  selectedIds: number[],
) => {
  const relations = await database
    .prepare(
      "SELECT parent_asset_id, child_asset_id FROM asset_relations WHERE tenant_id = ?",
    )
    .bind(tenantId)
    .all<{ parent_asset_id: number; child_asset_id: number }>();
  const neighbours = new Map<number, number[]>();
  for (const relation of relations.results ?? []) {
    neighbours.set(relation.parent_asset_id, [
      ...(neighbours.get(relation.parent_asset_id) ?? []),
      relation.child_asset_id,
    ]);
    neighbours.set(relation.child_asset_id, [
      ...(neighbours.get(relation.child_asset_id) ?? []),
      relation.parent_asset_id,
    ]);
  }
  const seen = new Set(selectedIds);
  const pending = [...selectedIds];
  while (pending.length) {
    const current = pending.pop();
    if (current === undefined) continue;
    for (const neighbour of neighbours.get(current) ?? []) {
      if (!seen.has(neighbour)) {
        seen.add(neighbour);
        pending.push(neighbour);
      }
    }
  }
  return [...seen];
};

export const registerWorkerReservationRoutes = (
  app: Hono<{ Bindings: WorkerBindings }>,
) => {
  app.get("/api/v1/projects", async (context) => {
    const user = await requireWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    const rows = await context.env.DB.prepare(
      `SELECT id, project_code, name, shooting_location, starts_at, ends_at,
       owner_user_id, notes, version FROM projects WHERE tenant_id = ? ORDER BY starts_at DESC LIMIT 200`,
    )
      .bind(user.tenant.id)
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
  app.post("/api/v1/projects", async (context) => {
    const user = await requireWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    const body = await readBody(context.req.raw);
    const name = text(body, "name", 1, 100);
    const startsAt = text(body, "starts_at", 20, 40);
    const endsAt = text(body, "ends_at", 20, 40);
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
    const jst = new Date(new Date(startsAt).getTime() + 9 * 3600000);
    const year =
      jst.getUTCMonth() + 1 >= 4
        ? jst.getUTCFullYear()
        : jst.getUTCFullYear() - 1;
    const prefix = `PJ-${year}-`;
    const last = await context.env.DB.prepare(
      "SELECT MAX(CAST(substr(project_code,9) AS INTEGER)) AS sequence FROM projects WHERE tenant_id = ? AND project_code LIKE ?",
    )
      .bind(user.tenant.id, `${prefix}%`)
      .first<{ sequence: number | null }>();
    const code = `${prefix}${String((last?.sequence ?? 0) + 1).padStart(4, "0")}`;
    const created = await context.env.DB.prepare(
      "INSERT INTO projects (tenant_id,project_code,name,shooting_location,starts_at,ends_at,owner_user_id,notes) VALUES (?,?,?,?,?,?,?,?) RETURNING *",
    )
      .bind(
        user.tenant.id,
        code,
        name,
        typeof body.shooting_location === "string"
          ? body.shooting_location.trim()
          : "",
        startsAt,
        endsAt,
        user.id,
        typeof body.notes === "string" ? body.notes.trim() : "",
      )
      .first<Record<string, unknown>>();
    if (!created)
      throw new ApiError(
        500,
        "PROJECT_CREATE_FAILED",
        "案件を作成できませんでした。",
      );
    await workerAudit(
      context.env.DB,
      user.id,
      "create_project",
      "project",
      Number(created.id),
    ).run();
    return context.json(created, 201);
  });

  app.get("/api/v1/reservations", async (context) => {
    const user = await requireWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    const rows = await context.env.DB.prepare(
      `SELECT r.id, r.project_id, p.project_code, p.name AS project_name,
        r.requester_user_id, r.destination, r.starts_at, r.ends_at, r.status, r.notes, r.version,
        COUNT(ra.asset_id) AS asset_count, GROUP_CONCAT(a.asset_code) AS asset_codes
       FROM reservations r JOIN projects p ON p.id = r.project_id AND p.tenant_id = r.tenant_id
       LEFT JOIN reservation_assets ra ON ra.reservation_id = r.id AND ra.tenant_id = r.tenant_id
       LEFT JOIN assets a ON a.id = ra.asset_id AND a.tenant_id = r.tenant_id
       WHERE r.tenant_id = ? GROUP BY r.id ORDER BY r.starts_at DESC LIMIT 200`,
    )
      .bind(user.tenant.id)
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

  app.get("/api/v1/reservations/:reservationId/assets", async (context) => {
    const user = await requireWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    const reservationId = positiveId(
      context.req.param("reservationId"),
      "予約ID",
    );
    const items = await context.env.DB.prepare(
      `SELECT a.id, a.asset_code, a.name, a.manufacturer, a.model_number, a.status,
       ra.checked_out_at, ra.returned_at
       FROM reservation_assets ra JOIN assets a ON a.id = ra.asset_id
       WHERE ra.reservation_id = ? AND ra.tenant_id = ? AND a.tenant_id = ? ORDER BY a.asset_code`,
    )
      .bind(reservationId, user.tenant.id, user.tenant.id)
      .all();
    const exists = await context.env.DB.prepare(
      "SELECT 1 FROM reservations WHERE id = ? AND tenant_id = ?",
    )
      .bind(reservationId, user.tenant.id)
      .first();
    if (!exists)
      throw new ApiError(
        404,
        "RESERVATION_NOT_FOUND",
        "予約が見つかりません。",
      );
    return context.json({ items: items.results ?? [] });
  });

  app.post("/api/v1/reservations", async (context) => {
    const user = await requireWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    const body = await readBody(context.req.raw);
    const projectId = positiveId(body.project_id, "案件ID");
    const destination = text(body, "destination", 1, 200);
    const startsAt = text(body, "starts_at", 20, 40);
    const endsAt = text(body, "ends_at", 20, 40);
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
    if (
      !Array.isArray(body.asset_ids) ||
      body.asset_ids.length === 0 ||
      body.asset_ids.some((id) => !Number.isSafeInteger(id) || Number(id) < 1)
    )
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "予約する機材を選択してください。",
      );
    const selectedIds = [...new Set(body.asset_ids.map(Number))];
    const assetIds = await relatedAssetIds(
      context.env.DB,
      user.tenant.id,
      selectedIds,
    );
    const placeholders = assetIds.map(() => "?").join(", ");
    const [project, assets, conflict] = await context.env.DB.batch([
      context.env.DB.prepare(
        "SELECT 1 FROM projects WHERE id = ? AND tenant_id = ?",
      ).bind(projectId, user.tenant.id),
      context.env.DB.prepare(
        `SELECT id FROM assets WHERE id IN (${placeholders}) AND tenant_id = ? AND archived_at IS NULL AND status = 'available'`,
      ).bind(...assetIds, user.tenant.id),
      context.env.DB.prepare(
        `SELECT r.id FROM reservations r JOIN reservation_assets ra ON ra.reservation_id = r.id
         WHERE r.tenant_id = ? AND ra.tenant_id = ? AND r.status IN ('reserved', 'checked_out', 'overdue') AND r.starts_at < ? AND r.ends_at > ?
           AND ra.asset_id IN (${placeholders}) LIMIT 1`,
      ).bind(user.tenant.id, user.tenant.id, endsAt, startsAt, ...assetIds),
    ]);
    if (!project.results?.length)
      throw new ApiError(404, "PROJECT_NOT_FOUND", "案件が見つかりません。");
    if ((assets.results?.length ?? 0) !== assetIds.length)
      throw new ApiError(
        409,
        "ASSET_UNAVAILABLE",
        "予約できない機材、または付属品が含まれています。",
      );
    if (conflict.results?.length)
      throw new ApiError(
        409,
        "RESERVATION_CONFLICT",
        "親機材、付属品、または対象機材に期間が重複する予約があります。",
      );
    const requestToken = crypto.randomUUID();
    const notes =
      typeof body.notes === "string" ? text(body, "notes", 0, 2000) : "";
    const statements: D1PreparedStatement[] = [
      context.env.DB.prepare(
        `INSERT INTO reservations (tenant_id, project_id, requester_user_id, destination, starts_at, ends_at, status, notes, request_token)
         VALUES (?, ?, ?, ?, ?, ?, 'reserved', ?, ?)`,
      ).bind(
        user.tenant.id,
        projectId,
        user.id,
        destination,
        startsAt,
        endsAt,
        notes,
        requestToken,
      ),
    ];
    for (const assetId of assetIds)
      statements.push(
        context.env.DB.prepare(
          `INSERT INTO reservation_assets (tenant_id, reservation_id, asset_id)
           SELECT ?, id, ? FROM reservations WHERE request_token = ? AND tenant_id = ?`,
        ).bind(user.tenant.id, assetId, requestToken, user.tenant.id),
      );
    statements.push(
      workerAudit(
        context.env.DB,
        user.id,
        "create_reservation",
        "reservation",
        requestToken,
      ),
    );
    await context.env.DB.batch(statements);
    const created = await context.env.DB.prepare(
      "SELECT id FROM reservations WHERE request_token = ? AND tenant_id = ?",
    )
      .bind(requestToken, user.tenant.id)
      .first<{ id: number }>();
    if (!created)
      throw new ApiError(
        500,
        "RESERVATION_CREATE_FAILED",
        "予約を作成できませんでした。",
      );
    return context.json(
      {
        id: created.id,
        project_id: projectId,
        asset_ids: assetIds,
        destination,
        starts_at: startsAt,
        ends_at: endsAt,
        status: "reserved",
      },
      201,
    );
  });

  app.post("/api/v1/reservations/:reservationId/cancel", async (context) => {
    const user = await requireWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    const reservationId = positiveId(
      context.req.param("reservationId"),
      "予約ID",
    );
    const body = await readBody(context.req.raw);
    const reservation = await context.env.DB.prepare(
      "SELECT id, requester_user_id, starts_at, status, version FROM reservations WHERE id = ? AND tenant_id = ?",
    )
      .bind(reservationId, user.tenant.id)
      .first<Record<string, unknown>>();
    if (!reservation)
      throw new ApiError(
        404,
        "RESERVATION_NOT_FOUND",
        "予約が見つかりません。",
      );
    if (
      user.id !== Number(reservation.requester_user_id) &&
      !hasRole(user, ["admin", "asset_manager"])
    )
      throw new ApiError(
        403,
        "FORBIDDEN",
        "他の利用者の予約を取り消す権限がありません。",
      );
    if (positiveId(body.version, "version") !== Number(reservation.version))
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
    const reason = text(body, "reason", 1, 300);
    const result = await context.env.DB.prepare(
      "UPDATE reservations SET status = 'cancelled', version = version + 1 WHERE id = ? AND tenant_id = ? AND version = ?",
    )
      .bind(reservationId, user.tenant.id, Number(reservation.version))
      .run();
    if (result.meta.changes !== 1)
      throw new ApiError(
        409,
        "VERSION_CONFLICT",
        "予約が更新されています。再読み込みしてください。",
      );
    await workerAudit(
      context.env.DB,
      user.id,
      "cancel_reservation",
      "reservation",
      reservationId,
      reason,
    ).run();
    return context.json({
      id: reservationId,
      status: "cancelled",
      version: Number(reservation.version) + 1,
    });
  });

  app.post("/api/v1/checkouts", async (context) => {
    const user = await requireWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    const body = await readBody(context.req.raw);
    const key = idempotencyKey(context.req.header("Idempotency-Key"));
    const prior = await existingIdempotency(
      context.env.DB,
      user.tenant.id,
      key,
      body,
    );
    if (prior) return context.json(prior.body, prior.status as 201);
    const reservationId = positiveId(body.reservation_id, "予約ID");
    const reservation = await context.env.DB.prepare(
      "SELECT requester_user_id, destination, status FROM reservations WHERE id = ? AND tenant_id = ?",
    )
      .bind(reservationId, user.tenant.id)
      .first<Record<string, unknown>>();
    if (!reservation)
      throw new ApiError(
        404,
        "RESERVATION_NOT_FOUND",
        "予約が見つかりません。",
      );
    if (
      user.id !== Number(reservation.requester_user_id) &&
      !hasRole(user, ["admin", "asset_manager"])
    )
      throw new ApiError(
        403,
        "FORBIDDEN",
        "この予約を持出確定する権限がありません。",
      );
    if (!["reserved", "checked_out"].includes(String(reservation.status)))
      throw new ApiError(
        409,
        "INVALID_RESERVATION_STATE",
        "予約済みまたは一部持出中の予約だけ持出確定できます。",
      );
    const codes = assetCodes(body);
    const marks = codes.map(() => "?").join(", ");
    const [plannedResult, assetsResult] = await context.env.DB.batch([
      context.env.DB.prepare(
        `SELECT a.asset_code FROM reservation_assets ra JOIN assets a ON a.id = ra.asset_id
         WHERE ra.reservation_id = ? AND ra.tenant_id = ? AND a.tenant_id = ? AND ra.checked_out_at IS NULL`,
      ).bind(reservationId, user.tenant.id, user.tenant.id),
      context.env.DB.prepare(
        `SELECT id, asset_code, status, location_id FROM assets WHERE asset_code IN (${marks}) AND tenant_id = ? AND archived_at IS NULL`,
      ).bind(...codes, user.tenant.id),
    ]);
    const planned = new Set(
      (plannedResult.results ?? []).map((row) =>
        String((row as Record<string, unknown>).asset_code),
      ),
    );
    const unplanned = codes.filter((code) => !planned.has(code));
    const unplannedReason =
      typeof body.unplanned_reason === "string"
        ? body.unplanned_reason.trim()
        : "";
    if (
      unplanned.length &&
      (!hasRole(user, ["admin", "asset_manager"]) || !unplannedReason)
    )
      throw new ApiError(
        409,
        "UNPLANNED_ASSET",
        "予定外機材の追加には機材管理者権限と理由が必要です。",
        { asset_codes: unplanned.join(",") },
      );
    const assets = (assetsResult.results ?? []) as Array<
      Record<string, unknown>
    >;
    if (
      assets.length !== codes.length ||
      assets.some((asset) => asset.status !== "available")
    )
      throw new ApiError(
        409,
        "ASSET_UNAVAILABLE",
        "存在しない機材または持出できない機材が含まれています。",
      );
    const checkedOutAt = new Date().toISOString();
    const result = {
      reservation_id: reservationId,
      checked_out_asset_codes: codes,
      status: "checked_out",
    };
    const statements: D1PreparedStatement[] = [];
    for (const asset of assets) {
      const isPlanned = planned.has(String(asset.asset_code));
      if (!isPlanned)
        statements.push(
          context.env.DB.prepare(
            "INSERT INTO reservation_assets (tenant_id, reservation_id, asset_id) VALUES (?, ?, ?)",
          ).bind(user.tenant.id, reservationId, Number(asset.id)),
        );
      statements.push(
        context.env.DB.prepare(
          "UPDATE reservation_assets SET checked_out_at = ? WHERE reservation_id = ? AND asset_id = ? AND tenant_id = ?",
        ).bind(checkedOutAt, reservationId, Number(asset.id), user.tenant.id),
        context.env.DB.prepare(
          "UPDATE assets SET status = 'checked_out', location_id = NULL, version = version + 1, updated_at = ? WHERE id = ? AND tenant_id = ?",
        ).bind(checkedOutAt, Number(asset.id), user.tenant.id),
        context.env.DB.prepare(
          "INSERT INTO checkout_inspections (tenant_id, reservation_id, asset_id, is_planned, notes, inspected_by_user_id) VALUES (?, ?, ?, ?, ?, ?)",
        ).bind(
          user.tenant.id,
          reservationId,
          Number(asset.id),
          isPlanned ? 1 : 0,
          isPlanned ? "" : unplannedReason,
          user.id,
        ),
        context.env.DB.prepare(
          "INSERT INTO asset_movements (tenant_id, asset_id, movement_type, from_location_id, external_destination, reason, actor_user_id) VALUES (?, ?, 'checkout', ?, ?, ?, ?)",
        ).bind(
          user.tenant.id,
          Number(asset.id),
          asset.location_id === null ? null : Number(asset.location_id),
          String(reservation.destination),
          isPlanned ? "予約持出" : unplannedReason,
          user.id,
        ),
      );
    }
    statements.push(
      context.env.DB.prepare(
        "UPDATE reservations SET status = 'checked_out', version = version + 1 WHERE id = ? AND tenant_id = ?",
      ).bind(reservationId, user.tenant.id),
      workerAudit(
        context.env.DB,
        user.id,
        "checkout_reservation",
        "reservation",
        reservationId,
      ),
      context.env.DB.prepare(
        "INSERT INTO idempotency_records (tenant_id, idempotency_key, user_id, request_hash, response_status, response_body) VALUES (?, ?, ?, ?, ?, ?)",
      ).bind(
        user.tenant.id,
        key,
        user.id,
        JSON.stringify(body),
        201,
        JSON.stringify(result),
      ),
    );
    await context.env.DB.batch(statements);
    return context.json(result, 201);
  });

  app.post("/api/v1/returns", async (context) => {
    const user = await requireWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    const body = await readBody(context.req.raw);
    const key = idempotencyKey(context.req.header("Idempotency-Key"));
    const prior = await existingIdempotency(
      context.env.DB,
      user.tenant.id,
      key,
      body,
    );
    if (prior) return context.json(prior.body, prior.status as 201);
    const reservationId = positiveId(body.reservation_id, "予約ID");
    const reservation = await context.env.DB.prepare(
      "SELECT requester_user_id, status FROM reservations WHERE id = ? AND tenant_id = ?",
    )
      .bind(reservationId, user.tenant.id)
      .first<Record<string, unknown>>();
    if (!reservation)
      throw new ApiError(
        404,
        "RESERVATION_NOT_FOUND",
        "予約が見つかりません。",
      );
    if (
      user.id !== Number(reservation.requester_user_id) &&
      !hasRole(user, ["admin", "asset_manager"])
    )
      throw new ApiError(
        403,
        "FORBIDDEN",
        "この予約を返却する権限がありません。",
      );
    if (!["checked_out", "overdue"].includes(String(reservation.status)))
      throw new ApiError(
        409,
        "INVALID_RESERVATION_STATE",
        "持出中または期限超過の予約だけ返却できます。",
      );
    if (!Array.isArray(body.inspections) || !body.inspections.length)
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "返却検品を1件以上指定してください。",
      );
    const inspections = body.inspections as Array<Record<string, unknown>>;
    const codes = inspections.map((item) => item.asset_code);
    if (
      codes.some(
        (code) => typeof code !== "string" || !/^CG-[0-9]{6,}$/.test(code),
      ) ||
      new Set(codes).size !== codes.length
    )
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "返却する機材IDが正しくありません。",
      );
    const assetCodes = codes as string[];
    const marks = assetCodes.map(() => "?").join(", ");
    const checkedOut = await context.env.DB.prepare(
      `SELECT a.id, a.asset_code FROM reservation_assets ra JOIN assets a ON a.id = ra.asset_id
       WHERE ra.reservation_id = ? AND ra.tenant_id = ? AND a.tenant_id = ? AND ra.checked_out_at IS NOT NULL AND ra.returned_at IS NULL
         AND a.asset_code IN (${marks})`,
    )
      .bind(reservationId, user.tenant.id, user.tenant.id, ...assetCodes)
      .all<{ id: number; asset_code: string }>();
    if ((checkedOut.results?.length ?? 0) !== assetCodes.length)
      throw new ApiError(
        409,
        "ASSET_NOT_CHECKED_OUT",
        "この予約で持出中ではない機材が含まれています。",
      );
    const byCode = new Map(
      (checkedOut.results ?? []).map((asset) => [asset.asset_code, asset]),
    );
    const defaultLocationId =
      body.default_location_id === undefined ||
      body.default_location_id === null
        ? null
        : positiveId(body.default_location_id, "返却場所ID");
    const locations = new Set<number>();
    for (const inspection of inspections) {
      const condition = String(inspection.condition_status ?? "");
      if (!["good", "damaged", "missing"].includes(condition))
        throw new ApiError(
          400,
          "VALIDATION_ERROR",
          `${inspection.asset_code}の外観状態が正しくありません。`,
        );
      if (condition !== "missing")
        locations.add(
          inspection.location_id === undefined
            ? (defaultLocationId ?? 0)
            : positiveId(inspection.location_id, "返却場所ID"),
        );
    }
    if (locations.has(0))
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "返却場所を指定してください。",
      );
    if (locations.size) {
      const ids = [...locations];
      const found = await context.env.DB.prepare(
        `SELECT id FROM locations WHERE id IN (${ids.map(() => "?").join(", ")}) AND tenant_id = ? AND is_active = 1 AND archived_at IS NULL`,
      )
        .bind(...ids, user.tenant.id)
        .all();
      if ((found.results?.length ?? 0) !== ids.length)
        throw new ApiError(
          404,
          "LOCATION_NOT_FOUND",
          "返却場所が見つかりません。",
        );
    }
    const returnedAt = new Date().toISOString();
    const statements: D1PreparedStatement[] = [];
    for (const inspection of inspections) {
      const asset = byCode.get(String(inspection.asset_code))!;
      const condition = String(inspection.condition_status);
      const locationId =
        condition === "missing"
          ? null
          : inspection.location_id === undefined
            ? defaultLocationId
            : positiveId(inspection.location_id, "返却場所ID");
      const notes =
        typeof inspection.notes === "string"
          ? inspection.notes.trim().slice(0, 2000)
          : "";
      statements.push(
        context.env.DB.prepare(
          "INSERT INTO return_inspections (tenant_id, reservation_id, asset_id, condition_status, operation_checked, returned_location_id, notes, inspector_user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        ).bind(
          user.tenant.id,
          reservationId,
          asset.id,
          condition,
          inspection.operation_checked === true ? 1 : 0,
          locationId,
          notes,
          user.id,
        ),
      );
      if (condition !== "missing")
        statements.push(
          context.env.DB.prepare(
            "UPDATE reservation_assets SET returned_at = ? WHERE reservation_id = ? AND asset_id = ? AND tenant_id = ?",
          ).bind(returnedAt, reservationId, asset.id, user.tenant.id),
          context.env.DB.prepare(
            "UPDATE assets SET status = ?, location_id = ?, version = version + 1, updated_at = ? WHERE id = ? AND tenant_id = ?",
          ).bind(
            condition === "damaged" ? "damaged" : "available",
            locationId,
            returnedAt,
            asset.id,
            user.tenant.id,
          ),
          context.env.DB.prepare(
            "INSERT INTO asset_movements (tenant_id, asset_id, movement_type, to_location_id, reason, actor_user_id) VALUES (?, ?, 'return', ?, ?, ?)",
          ).bind(
            user.tenant.id,
            asset.id,
            locationId,
            notes || "予約返却",
            user.id,
          ),
        );
    }
    await context.env.DB.batch(statements);
    const remaining = await context.env.DB.prepare(
      "SELECT COUNT(*) AS count FROM reservation_assets WHERE reservation_id = ? AND tenant_id = ? AND checked_out_at IS NOT NULL AND returned_at IS NULL",
    )
      .bind(reservationId, user.tenant.id)
      .first<{ count: number }>();
    const status =
      Number(remaining?.count ?? 0) === 0
        ? "returned"
        : String(reservation.status);
    const result = {
      reservation_id: reservationId,
      returned_asset_codes: inspections
        .filter((item) => item.condition_status !== "missing")
        .map((item) => item.asset_code),
      missing_asset_codes: inspections
        .filter((item) => item.condition_status === "missing")
        .map((item) => item.asset_code),
      remaining_asset_count: Number(remaining?.count ?? 0),
      status,
    };
    await context.env.DB.batch([
      context.env.DB.prepare(
        "UPDATE reservations SET status = ?, version = version + 1 WHERE id = ? AND tenant_id = ?",
      ).bind(status, reservationId, user.tenant.id),
      workerAudit(
        context.env.DB,
        user.id,
        "return_reservation_assets",
        "reservation",
        reservationId,
      ),
      context.env.DB.prepare(
        "INSERT INTO idempotency_records (tenant_id, idempotency_key, user_id, request_hash, response_status, response_body) VALUES (?, ?, ?, ?, ?, ?)",
      ).bind(
        user.tenant.id,
        key,
        user.id,
        JSON.stringify(body),
        201,
        JSON.stringify(result),
      ),
    ]);
    return context.json(result, 201);
  });
};
