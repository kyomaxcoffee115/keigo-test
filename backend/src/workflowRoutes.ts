import type { Hono } from "hono";

import { audit, requireAnyRole, requireUser } from "./auth.js";
import type { AppDatabase } from "./database.js";
import { ApiError, positiveId } from "./errors.js";

type JsonObject = Record<string, unknown>;

const bodyObject = async (request: { json: () => Promise<unknown> }) => {
  try {
    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new Error();
    return body as JsonObject;
  } catch {
    throw new ApiError(
      400,
      "INVALID_JSON",
      "JSON形式のリクエスト本文を指定してください。",
    );
  }
};

const keyFor = (header: string | undefined) => {
  if (!header || header.length < 16 || header.length > 128)
    throw new ApiError(
      400,
      "IDEMPOTENCY_REQUIRED",
      "16〜128文字のIdempotency-Keyを指定してください。",
    );
  return header;
};

const priorResult = (database: AppDatabase, key: string, body: JsonObject) => {
  const row = database
    .prepare(
      "SELECT request_hash, response_status, response_body FROM idempotency_records WHERE idempotency_key = ?",
    )
    .get(key) as
    | { request_hash: string; response_status: number; response_body: string }
    | undefined;
  if (!row) return undefined;
  if (row.request_hash !== JSON.stringify(body))
    throw new ApiError(
      409,
      "IDEMPOTENCY_CONFLICT",
      "同じIdempotency-Keyが異なる操作に使用されています。",
    );
  return {
    status: row.response_status,
    body: JSON.parse(row.response_body) as Record<string, unknown>,
  };
};

const saveResult = (
  database: AppDatabase,
  key: string,
  userId: number,
  body: JsonObject,
  status: number,
  result: unknown,
) => {
  database
    .prepare(
      "INSERT INTO idempotency_records (idempotency_key, user_id, request_hash, response_status, response_body) VALUES (?, ?, ?, ?, ?)",
    )
    .run(key, userId, JSON.stringify(body), status, JSON.stringify(result));
};

const reservationFor = (database: AppDatabase, reservationId: number) =>
  database
    .prepare(
      "SELECT id, requester_user_id, destination, starts_at, ends_at, status FROM reservations WHERE id = ?",
    )
    .get(reservationId) as Record<string, unknown> | undefined;

const canOperateReservation = (
  user: { id: number; roles: string[] },
  reservation: Record<string, unknown>,
) =>
  user.id === Number(reservation.requester_user_id) ||
  user.roles.includes("admin") ||
  user.roles.includes("asset_manager");

const codeList = (body: JsonObject, key = "asset_codes") => {
  const value = body[key];
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    value.some(
      (code) => typeof code !== "string" || !/^CG-[0-9]{6,}$/.test(code),
    )
  )
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      `${key}に機材IDを指定してください。`,
    );
  return [...new Set(value as string[])];
};

export const registerWorkflowRoutes = (app: Hono, database: AppDatabase) => {
  app.post("/api/v1/checkouts", async (context) => {
    const user = requireUser(database, context.req.header("Cookie"));
    const body = await bodyObject(context.req);
    const key = keyFor(context.req.header("Idempotency-Key"));
    const prior = priorResult(database, key, body);
    if (prior) return context.json(prior.body, prior.status as 201);
    const reservationId = positiveId(
      String(body.reservation_id ?? ""),
      "予約ID",
    );
    const reservation = reservationFor(database, reservationId);
    if (!reservation)
      throw new ApiError(
        404,
        "RESERVATION_NOT_FOUND",
        "予約が見つかりません。",
      );
    if (!canOperateReservation(user, reservation))
      throw new ApiError(
        403,
        "FORBIDDEN",
        "この予約を持出確定する権限がありません。",
      );
    if (reservation.status !== "reserved")
      throw new ApiError(
        409,
        "INVALID_RESERVATION_STATE",
        "予約済みの予約だけ持出確定できます。",
      );
    const scannedCodes = codeList(body);
    const planned = database
      .prepare(
        `SELECT a.id, a.asset_code, a.status, a.location_id FROM reservation_assets ra JOIN assets a ON a.id = ra.asset_id
      WHERE ra.reservation_id = ? AND ra.checked_out_at IS NULL ORDER BY a.asset_code`,
      )
      .all(reservationId) as Array<Record<string, unknown>>;
    const plannedCodes = new Set(planned.map((row) => String(row.asset_code)));
    const missing = planned
      .filter((row) => !scannedCodes.includes(String(row.asset_code)))
      .map((row) => row.asset_code);
    if (missing.length > 0)
      throw new ApiError(
        409,
        "PLANNED_ASSETS_MISSING",
        "予定された機材または付属品がすべて確認されていません。",
        { asset_codes: missing.join(",") },
      );
    const unplannedCodes = scannedCodes.filter(
      (code) => !plannedCodes.has(code),
    );
    const unplannedReason =
      typeof body.unplanned_reason === "string"
        ? body.unplanned_reason.trim()
        : "";
    if (
      unplannedCodes.length > 0 &&
      (!user.roles.some((role) => ["admin", "asset_manager"].includes(role)) ||
        !unplannedReason)
    )
      throw new ApiError(
        409,
        "UNPLANNED_ASSET",
        "予定外機材の追加には機材管理者権限と理由が必要です。",
        { asset_codes: unplannedCodes.join(",") },
      );
    const rows = database
      .prepare(
        `SELECT id, asset_code, status, location_id FROM assets WHERE asset_code IN (${scannedCodes.map(() => "?").join(",")}) AND archived_at IS NULL`,
      )
      .all(...scannedCodes) as Array<Record<string, unknown>>;
    if (
      rows.length !== scannedCodes.length ||
      rows.some((row) => row.status !== "available")
    )
      throw new ApiError(
        409,
        "ASSET_UNAVAILABLE",
        "存在しない機材または持出できない機材が含まれています。",
      );
    const now = new Date().toISOString();
    const result = {
      reservation_id: reservationId,
      checked_out_asset_codes: scannedCodes,
      status: "checked_out",
    };
    database.exec("BEGIN IMMEDIATE");
    try {
      for (const row of rows) {
        const assetId = Number(row.id);
        if (!plannedCodes.has(String(row.asset_code)))
          database
            .prepare(
              "INSERT INTO reservation_assets (reservation_id, asset_id) VALUES (?, ?)",
            )
            .run(reservationId, assetId);
        database
          .prepare(
            "UPDATE reservation_assets SET checked_out_at = ? WHERE reservation_id = ? AND asset_id = ?",
          )
          .run(now, reservationId, assetId);
        database
          .prepare(
            "UPDATE assets SET status = 'checked_out', location_id = NULL, version = version + 1, updated_at = ? WHERE id = ?",
          )
          .run(now, assetId);
        database
          .prepare(
            "INSERT INTO checkout_inspections (reservation_id, asset_id, is_planned, notes, inspected_by_user_id) VALUES (?, ?, ?, ?, ?)",
          )
          .run(
            reservationId,
            assetId,
            plannedCodes.has(String(row.asset_code)) ? 1 : 0,
            plannedCodes.has(String(row.asset_code)) ? "" : unplannedReason,
            user.id,
          );
        database
          .prepare(
            "INSERT INTO asset_movements (asset_id, movement_type, from_location_id, external_destination, reason, actor_user_id) VALUES (?, 'checkout', ?, ?, ?, ?)",
          )
          .run(
            assetId,
            row.location_id === null ? null : Number(row.location_id),
            String(reservation.destination),
            unplannedCodes.includes(String(row.asset_code))
              ? unplannedReason
              : "予約持出",
            user.id,
          );
      }
      database
        .prepare(
          "UPDATE reservations SET status = 'checked_out', version = version + 1 WHERE id = ?",
        )
        .run(reservationId);
      audit(
        database,
        user.id,
        "checkout_reservation",
        "reservation",
        reservationId,
        undefined,
        result,
      );
      saveResult(database, key, user.id, body, 201, result);
      database.exec("COMMIT");
      return context.json(result, 201);
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  });

  app.post("/api/v1/returns", async (context) => {
    const user = requireUser(database, context.req.header("Cookie"));
    const body = await bodyObject(context.req);
    const key = keyFor(context.req.header("Idempotency-Key"));
    const prior = priorResult(database, key, body);
    if (prior) return context.json(prior.body, prior.status as 201);
    const reservationId = positiveId(
      String(body.reservation_id ?? ""),
      "予約ID",
    );
    const reservation = reservationFor(database, reservationId);
    if (!reservation)
      throw new ApiError(
        404,
        "RESERVATION_NOT_FOUND",
        "予約が見つかりません。",
      );
    if (!canOperateReservation(user, reservation))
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
    if (!Array.isArray(body.inspections) || body.inspections.length === 0)
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "返却検品を1件以上指定してください。",
      );
    const inspections = body.inspections as Array<JsonObject>;
    const codes = inspections.map((inspection) => inspection.asset_code);
    if (
      codes.some((code) => typeof code !== "string") ||
      new Set(codes).size !== codes.length
    )
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "返却する機材IDが正しくありません。",
      );
    const assetCodes = codes.map(String);
    const assets = database
      .prepare(
        `SELECT a.id, a.asset_code, a.location_id FROM reservation_assets ra JOIN assets a ON a.id = ra.asset_id
      WHERE ra.reservation_id = ? AND ra.checked_out_at IS NOT NULL AND ra.returned_at IS NULL AND a.asset_code IN (${assetCodes.map(() => "?").join(",")})`,
      )
      .all(reservationId, ...assetCodes) as Array<Record<string, unknown>>;
    if (assets.length !== assetCodes.length)
      throw new ApiError(
        409,
        "ASSET_NOT_CHECKED_OUT",
        "この予約で持出中ではない機材が含まれています。",
      );
    const assetByCode = new Map(
      assets.map((row) => [String(row.asset_code), row]),
    );
    const now = new Date().toISOString();
    database.exec("BEGIN IMMEDIATE");
    try {
      for (const inspection of inspections) {
        const code = String(inspection.asset_code);
        const row = assetByCode.get(code)!;
        const condition = inspection.condition_status;
        if (!["good", "damaged", "missing"].includes(String(condition)))
          throw new ApiError(
            400,
            "VALIDATION_ERROR",
            `${code}の外観状態が正しくありません。`,
          );
        const operationChecked = inspection.operation_checked === true ? 1 : 0;
        const notes =
          typeof inspection.notes === "string"
            ? inspection.notes.trim().slice(0, 2000)
            : "";
        let returnedLocationId: number | null = null;
        if (condition !== "missing") {
          returnedLocationId = positiveId(
            String(inspection.location_id ?? ""),
            "返却場所ID",
          );
          if (
            !database
              .prepare(
                "SELECT 1 FROM locations WHERE id = ? AND is_active = 1 AND archived_at IS NULL",
              )
              .get(returnedLocationId)
          )
            throw new ApiError(
              404,
              "LOCATION_NOT_FOUND",
              "返却場所が見つかりません。",
            );
        }
        database
          .prepare(
            "INSERT INTO return_inspections (reservation_id, asset_id, condition_status, operation_checked, returned_location_id, notes, inspector_user_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
          )
          .run(
            reservationId,
            Number(row.id),
            String(condition),
            operationChecked,
            returnedLocationId,
            notes,
            user.id,
          );
        if (condition !== "missing") {
          const status = condition === "damaged" ? "damaged" : "available";
          database
            .prepare(
              "UPDATE reservation_assets SET returned_at = ? WHERE reservation_id = ? AND asset_id = ?",
            )
            .run(now, reservationId, Number(row.id));
          database
            .prepare(
              "UPDATE assets SET status = ?, location_id = ?, version = version + 1, updated_at = ? WHERE id = ?",
            )
            .run(status, returnedLocationId, now, Number(row.id));
          database
            .prepare(
              "INSERT INTO asset_movements (asset_id, movement_type, to_location_id, reason, actor_user_id) VALUES (?, 'return', ?, ?, ?)",
            )
            .run(
              Number(row.id),
              returnedLocationId,
              notes || "予約返却",
              user.id,
            );
        }
      }
      const remaining = Number(
        (
          database
            .prepare(
              "SELECT COUNT(*) AS count FROM reservation_assets WHERE reservation_id = ? AND checked_out_at IS NOT NULL AND returned_at IS NULL",
            )
            .get(reservationId) as { count: number }
        ).count,
      );
      const status = remaining === 0 ? "returned" : String(reservation.status);
      database
        .prepare(
          "UPDATE reservations SET status = ?, version = version + 1 WHERE id = ?",
        )
        .run(status, reservationId);
      const result = {
        reservation_id: reservationId,
        returned_asset_codes: inspections
          .filter((item) => item.condition_status !== "missing")
          .map((item) => item.asset_code),
        missing_asset_codes: inspections
          .filter((item) => item.condition_status === "missing")
          .map((item) => item.asset_code),
        remaining_asset_count: remaining,
        status,
      };
      audit(
        database,
        user.id,
        "return_reservation_assets",
        "reservation",
        reservationId,
        undefined,
        result,
      );
      saveResult(database, key, user.id, body, 201, result);
      database.exec("COMMIT");
      return context.json(result, 201);
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  });

  app.get("/api/v1/stocktakes", (context) => {
    requireAnyRole(database, context.req.header("Cookie"), [
      "admin",
      "asset_manager",
      "auditor",
    ]);
    const rows = database
      .prepare(
        `SELECT s.id, s.location_id, l.name AS location_name, s.status, s.baseline_at, s.created_at, s.completed_at,
      COUNT(DISTINCT e.asset_id) AS expected_count, COUNT(DISTINCT CASE WHEN sc.result_type = 'confirmed' THEN sc.asset_id END) AS confirmed_count
      FROM stocktakes s JOIN locations l ON l.id = s.location_id LEFT JOIN stocktake_expected_assets e ON e.stocktake_id = s.id LEFT JOIN stocktake_scans sc ON sc.stocktake_id = s.id GROUP BY s.id ORDER BY s.created_at DESC LIMIT 200`,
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

  app.post("/api/v1/stocktakes", async (context) => {
    const user = requireAnyRole(database, context.req.header("Cookie"), [
      "admin",
      "asset_manager",
    ]);
    const body = await bodyObject(context.req);
    const locationId = positiveId(String(body.location_id ?? ""), "場所ID");
    if (
      !database
        .prepare(
          "SELECT 1 FROM locations WHERE id = ? AND is_active = 1 AND archived_at IS NULL",
        )
        .get(locationId)
    )
      throw new ApiError(
        404,
        "LOCATION_NOT_FOUND",
        "棚卸場所が見つかりません。",
      );
    const baselineAt =
      typeof body.baseline_at === "string" &&
      !Number.isNaN(Date.parse(body.baseline_at))
        ? body.baseline_at
        : new Date().toISOString();
    database.exec("BEGIN IMMEDIATE");
    try {
      const result = database
        .prepare(
          "INSERT INTO stocktakes (location_id, status, started_by_user_id, baseline_at) VALUES (?, 'in_progress', ?, ?)",
        )
        .run(locationId, user.id, baselineAt);
      const id = Number(result.lastInsertRowid);
      database
        .prepare(
          `INSERT INTO stocktake_expected_assets (stocktake_id, asset_id, expected_location_id)
        SELECT ?, id, location_id FROM assets WHERE location_id = ? AND archived_at IS NULL AND status NOT IN ('lost', 'retired', 'disposed', 'checked_out')`,
        )
        .run(id, locationId);
      const expectedCount = Number(
        (
          database
            .prepare(
              "SELECT COUNT(*) AS count FROM stocktake_expected_assets WHERE stocktake_id = ?",
            )
            .get(id) as { count: number }
        ).count,
      );
      audit(database, user.id, "start_stocktake", "stocktake", id, undefined, {
        location_id: locationId,
        expected_count: expectedCount,
      });
      database.exec("COMMIT");
      return context.json(
        {
          id,
          location_id: locationId,
          status: "in_progress",
          baseline_at: baselineAt,
          expected_count: expectedCount,
        },
        201,
      );
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  });

  app.get("/api/v1/stocktakes/:stocktakeId", (context) => {
    requireAnyRole(database, context.req.header("Cookie"), [
      "admin",
      "asset_manager",
      "auditor",
    ]);
    const id = positiveId(context.req.param("stocktakeId"), "棚卸ID");
    const stocktake = database
      .prepare(
        "SELECT s.*, l.name AS location_name FROM stocktakes s JOIN locations l ON l.id = s.location_id WHERE s.id = ?",
      )
      .get(id);
    if (!stocktake)
      throw new ApiError(404, "STOCKTAKE_NOT_FOUND", "棚卸が見つかりません。");
    const expected_assets = database
      .prepare(
        `SELECT a.id, a.asset_code, a.name, e.expected_location_id,
      CASE WHEN EXISTS (SELECT 1 FROM stocktake_scans sc WHERE sc.stocktake_id = e.stocktake_id AND sc.asset_id = e.asset_id AND sc.result_type = 'confirmed') THEN 'confirmed' ELSE 'unconfirmed' END AS result
      FROM stocktake_expected_assets e JOIN assets a ON a.id = e.asset_id WHERE e.stocktake_id = ? ORDER BY a.asset_code`,
      )
      .all(id);
    const scans = database
      .prepare(
        "SELECT id, asset_id, scanned_code, result_type, scanned_by_user_id, created_at FROM stocktake_scans WHERE stocktake_id = ? ORDER BY id",
      )
      .all(id);
    const discrepancies = database
      .prepare(
        "SELECT id, asset_id, discrepancy_type, resolution, resolved_by_user_id, resolved_at FROM discrepancies WHERE stocktake_id = ? ORDER BY id",
      )
      .all(id);
    return context.json({
      ...(stocktake as Record<string, unknown>),
      expected_assets,
      scans,
      discrepancies,
    });
  });

  app.post("/api/v1/stocktakes/:stocktakeId/scans", async (context) => {
    const user = requireAnyRole(database, context.req.header("Cookie"), [
      "admin",
      "asset_manager",
    ]);
    const id = positiveId(context.req.param("stocktakeId"), "棚卸ID");
    const stocktake = database
      .prepare("SELECT id, location_id, status FROM stocktakes WHERE id = ?")
      .get(id) as Record<string, unknown> | undefined;
    if (!stocktake)
      throw new ApiError(404, "STOCKTAKE_NOT_FOUND", "棚卸が見つかりません。");
    if (stocktake.status !== "in_progress" && stocktake.status !== "resolving")
      throw new ApiError(
        409,
        "STOCKTAKE_FINALIZED",
        "確定または取消済みの棚卸は変更できません。",
      );
    const body = await bodyObject(context.req);
    const scannedCode =
      typeof body.asset_code === "string"
        ? body.asset_code.trim().toUpperCase()
        : "";
    if (!scannedCode)
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "読み取った機材IDを指定してください。",
      );
    const duplicate = database
      .prepare(
        "SELECT 1 FROM stocktake_scans WHERE stocktake_id = ? AND scanned_code = ?",
      )
      .get(id, scannedCode);
    const asset = database
      .prepare(
        "SELECT id, location_id FROM assets WHERE asset_code = ? AND archived_at IS NULL",
      )
      .get(scannedCode) as Record<string, unknown> | undefined;
    let resultType = "unregistered";
    if (duplicate) resultType = "duplicate";
    else if (
      asset &&
      database
        .prepare(
          "SELECT 1 FROM stocktake_expected_assets WHERE stocktake_id = ? AND asset_id = ?",
        )
        .get(id, Number(asset.id))
    )
      resultType = "confirmed";
    else if (asset) resultType = "unexpected_location";
    const result = database
      .prepare(
        "INSERT INTO stocktake_scans (stocktake_id, asset_id, scanned_code, result_type, scanned_by_user_id) VALUES (?, ?, ?, ?, ?)",
      )
      .run(
        id,
        asset ? Number(asset.id) : null,
        scannedCode,
        resultType,
        user.id,
      );
    if (["unexpected_location", "unregistered"].includes(resultType))
      database
        .prepare(
          "INSERT INTO discrepancies (stocktake_id, asset_id, discrepancy_type) VALUES (?, ?, ?)",
        )
        .run(id, asset ? Number(asset.id) : null, resultType);
    audit(
      database,
      user.id,
      "scan_stocktake_asset",
      "stocktake",
      id,
      undefined,
      { asset_code: scannedCode, result_type: resultType },
    );
    return context.json(
      {
        id: Number(result.lastInsertRowid),
        stocktake_id: id,
        asset_id: asset?.id ?? null,
        asset_code: scannedCode,
        result_type: resultType,
      },
      201,
    );
  });

  app.post(
    "/api/v1/stocktakes/:stocktakeId/discrepancies/:discrepancyId/resolve",
    async (context) => {
      const user = requireAnyRole(database, context.req.header("Cookie"), [
        "admin",
        "asset_manager",
      ]);
      const stocktakeId = positiveId(
        context.req.param("stocktakeId"),
        "棚卸ID",
      );
      const discrepancyId = positiveId(
        context.req.param("discrepancyId"),
        "差異ID",
      );
      const body = await bodyObject(context.req);
      const resolution =
        typeof body.resolution === "string" ? body.resolution.trim() : "";
      if (!resolution || resolution.length > 500)
        throw new ApiError(
          400,
          "VALIDATION_ERROR",
          "解消理由を1〜500文字で指定してください。",
        );
      const stocktake = database
        .prepare("SELECT status FROM stocktakes WHERE id = ?")
        .get(stocktakeId) as { status: string } | undefined;
      if (!stocktake)
        throw new ApiError(
          404,
          "STOCKTAKE_NOT_FOUND",
          "棚卸が見つかりません。",
        );
      if (!["in_progress", "resolving"].includes(stocktake.status))
        throw new ApiError(
          409,
          "STOCKTAKE_FINALIZED",
          "確定または取消済みの棚卸は変更できません。",
        );
      const result = database
        .prepare(
          "UPDATE discrepancies SET resolution = ?, resolved_by_user_id = ?, resolved_at = ? WHERE id = ? AND stocktake_id = ? AND resolved_at IS NULL",
        )
        .run(
          resolution,
          user.id,
          new Date().toISOString(),
          discrepancyId,
          stocktakeId,
        );
      if (result.changes !== 1)
        throw new ApiError(
          404,
          "DISCREPANCY_NOT_FOUND",
          "未解消の差異が見つかりません。",
        );
      audit(
        database,
        user.id,
        "resolve_stocktake_discrepancy",
        "stocktake",
        stocktakeId,
        undefined,
        { discrepancy_id: discrepancyId, resolution },
      );
      return context.json(
        database
          .prepare("SELECT * FROM discrepancies WHERE id = ?")
          .get(discrepancyId),
      );
    },
  );

  app.post("/api/v1/stocktakes/:stocktakeId/complete", async (context) => {
    const user = requireAnyRole(database, context.req.header("Cookie"), [
      "admin",
      "asset_manager",
    ]);
    const body = await bodyObject(context.req);
    const key = keyFor(context.req.header("Idempotency-Key"));
    const prior = priorResult(database, key, body);
    if (prior) return context.json(prior.body);
    const id = positiveId(context.req.param("stocktakeId"), "棚卸ID");
    const stocktake = database
      .prepare("SELECT status FROM stocktakes WHERE id = ?")
      .get(id) as { status: string } | undefined;
    if (!stocktake)
      throw new ApiError(404, "STOCKTAKE_NOT_FOUND", "棚卸が見つかりません。");
    if (!["in_progress", "resolving"].includes(stocktake.status))
      throw new ApiError(
        409,
        "STOCKTAKE_FINALIZED",
        "確定または取消済みの棚卸は変更できません。",
      );
    database
      .prepare(
        `INSERT INTO discrepancies (stocktake_id, asset_id, discrepancy_type)
      SELECT e.stocktake_id, e.asset_id, 'missing' FROM stocktake_expected_assets e
      WHERE e.stocktake_id = ? AND NOT EXISTS (SELECT 1 FROM stocktake_scans s WHERE s.stocktake_id = e.stocktake_id AND s.asset_id = e.asset_id AND s.result_type = 'confirmed')
      AND NOT EXISTS (SELECT 1 FROM discrepancies d WHERE d.stocktake_id = e.stocktake_id AND d.asset_id = e.asset_id AND d.discrepancy_type = 'missing')`,
      )
      .run(id);
    const unresolved = Number(
      (
        database
          .prepare(
            "SELECT COUNT(*) AS count FROM discrepancies WHERE stocktake_id = ? AND resolved_at IS NULL",
          )
          .get(id) as { count: number }
      ).count,
    );
    if (unresolved > 0) {
      database
        .prepare("UPDATE stocktakes SET status = 'resolving' WHERE id = ?")
        .run(id);
      throw new ApiError(
        409,
        "UNRESOLVED_DISCREPANCIES",
        "未解消の棚卸差異があります。差異を解消してから確定してください。",
        { count: String(unresolved) },
      );
    }
    const now = new Date().toISOString();
    const result = { id, status: "completed", completed_at: now };
    database.exec("BEGIN IMMEDIATE");
    try {
      database
        .prepare(
          "UPDATE stocktakes SET status = 'completed', completed_by_user_id = ?, completed_at = ? WHERE id = ?",
        )
        .run(user.id, now, id);
      audit(
        database,
        user.id,
        "complete_stocktake",
        "stocktake",
        id,
        undefined,
        result,
      );
      saveResult(database, key, user.id, body, 200, result);
      database.exec("COMMIT");
      return context.json(result);
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  });
};
