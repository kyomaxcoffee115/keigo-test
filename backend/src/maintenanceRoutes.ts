import type { Hono } from "hono";

import { audit, requireAnyRole, requireUser } from "./auth.js";
import type { AppDatabase } from "./database.js";
import { ApiError, positiveId } from "./errors.js";

type Body = Record<string, unknown>;

const bodyObject = async (request: { json: () => Promise<unknown> }) => {
  try {
    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new Error();
    return body as Body;
  } catch {
    throw new ApiError(
      400,
      "INVALID_JSON",
      "JSON形式のリクエスト本文を指定してください。",
    );
  }
};
const requiredText = (body: Body, key: string, max: number) => {
  const value = body[key];
  if (typeof value !== "string" || !value.trim() || value.trim().length > max)
    throw new ApiError(400, "VALIDATION_ERROR", `${key}を入力してください。`);
  return value.trim();
};
const optionalText = (body: Body, key: string, max: number) => {
  const value = body[key];
  if (value === undefined || value === null) return "";
  if (typeof value !== "string" || value.trim().length > max)
    throw new ApiError(400, "VALIDATION_ERROR", `${key}が正しくありません。`);
  return value.trim();
};
const amount = (value: unknown, key: string, nullable = false) => {
  if (nullable && (value === undefined || value === null || value === ""))
    return null;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0)
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      `${key}は円単位の整数で指定してください。`,
    );
  return parsed;
};
const keyFor = (key: string | undefined) => {
  if (!key || key.length < 16 || key.length > 128)
    throw new ApiError(
      400,
      "IDEMPOTENCY_REQUIRED",
      "16〜128文字のIdempotency-Keyを指定してください。",
    );
  return key;
};
const prior = (database: AppDatabase, key: string, body: Body) => {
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
      "同じIdempotency-Keyが別の操作に使われています。",
    );
  return {
    status: row.response_status,
    body: JSON.parse(row.response_body) as Record<string, unknown>,
  };
};
const save = (
  database: AppDatabase,
  key: string,
  userId: number,
  body: Body,
  status: number,
  result: unknown,
) =>
  database
    .prepare(
      "INSERT INTO idempotency_records (tenant_id,idempotency_key,user_id,request_hash,response_status,response_body) VALUES (1,?,?,?,?,?)",
    )
    .run(key, userId, JSON.stringify(body), status, JSON.stringify(result));

const asset = (database: AppDatabase, id: number) =>
  database
    .prepare(
      "SELECT id, asset_code, name, status, location_id, version, archived_at FROM assets WHERE id = ?",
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
      "指定した場所が見つかりません。",
    );
};

export const registerMaintenanceRoutes = (app: Hono, database: AppDatabase) => {
  app.get("/api/v1/maintenance", (context) => {
    requireUser(database, context.req.header("Cookie"));
    const status = context.req.query("status");
    const rows = database
      .prepare(
        `SELECT mr.id, mr.asset_id, a.asset_code, a.name AS asset_name, mr.status, mr.vendor_name, mr.symptom, mr.resolution, mr.estimated_cost, mr.actual_cost, mr.opened_at, mr.completed_at,
        u.display_name AS created_by_name
        FROM maintenance_records mr JOIN assets a ON a.id = mr.asset_id LEFT JOIN users u ON u.id = mr.created_by_user_id
        WHERE (? IS NULL OR mr.status = ?) ORDER BY CASE mr.status WHEN 'in_progress' THEN 0 WHEN 'open' THEN 1 ELSE 2 END, mr.opened_at DESC LIMIT 200`,
      )
      .all(status ?? null, status ?? null);
    return context.json({
      items: rows,
      page: 1,
      page_size: rows.length,
      total: rows.length,
      total_pages: 1,
    });
  });

  app.post("/api/v1/maintenance", async (context) => {
    const user = requireAnyRole(database, context.req.header("Cookie"), [
      "admin",
      "asset_manager",
    ]);
    const body = await bodyObject(context.req);
    const key = keyFor(context.req.header("Idempotency-Key"));
    const repeated = prior(database, key, body);
    if (repeated) return context.json(repeated.body, repeated.status as 201);
    const assetId = positiveId(String(body.asset_id ?? ""), "機材ID");
    const row = asset(database, assetId);
    if (!row || row.archived_at)
      throw new ApiError(404, "ASSET_NOT_FOUND", "機材が見つかりません。");
    if (!["available", "damaged"].includes(String(row.status)))
      throw new ApiError(
        409,
        "ASSET_NOT_MAINTAINABLE",
        "この状態の機材は修理・点検に出せません。",
      );
    if (
      database
        .prepare(
          "SELECT 1 FROM maintenance_records WHERE asset_id = ? AND status IN ('open', 'in_progress')",
        )
        .get(assetId)
    )
      throw new ApiError(
        409,
        "MAINTENANCE_ALREADY_OPEN",
        "この機材には未完了の保守記録があります。",
      );
    const now = new Date().toISOString();
    const vendor = optionalText(body, "vendor_name", 150);
    const symptom = requiredText(body, "symptom", 2000);
    const estimated = amount(body.estimated_cost, "見積費用", true);
    database.exec("BEGIN IMMEDIATE");
    try {
      const inserted = database
        .prepare(
          "INSERT INTO maintenance_records (tenant_id,asset_id,status,vendor_name,symptom,estimated_cost,opened_at,created_by_user_id) VALUES (1,?,'in_progress',?,?,?,?,?)",
        )
        .run(assetId, vendor, symptom, estimated, now, user.id);
      database
        .prepare(
          "UPDATE assets SET status = 'maintenance', location_id = NULL, version = version + 1, updated_at = ? WHERE id = ?",
        )
        .run(now, assetId);
      database
        .prepare(
          "INSERT INTO asset_movements (tenant_id,asset_id,movement_type,from_location_id,external_destination,reason,actor_user_id) VALUES (1,?,'maintenance_out',?,?,?,?)",
        )
        .run(
          assetId,
          row.location_id === null ? null : Number(row.location_id),
          vendor || null,
          symptom,
          user.id,
        );
      const result = {
        id: Number(inserted.lastInsertRowid),
        asset_id: assetId,
        status: "in_progress",
      };
      audit(
        database,
        user.id,
        "open_maintenance",
        "maintenance_record",
        result.id,
        { asset_status: row.status },
        result,
        symptom,
      );
      save(database, key, user.id, body, 201, result);
      database.exec("COMMIT");
      return context.json(result, 201);
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  });

  app.post("/api/v1/maintenance/:maintenanceId/complete", async (context) => {
    const user = requireAnyRole(database, context.req.header("Cookie"), [
      "admin",
      "asset_manager",
    ]);
    const body = await bodyObject(context.req);
    const key = keyFor(context.req.header("Idempotency-Key"));
    const repeated = prior(database, key, body);
    if (repeated) return context.json(repeated.body, repeated.status as 200);
    const maintenanceId = positiveId(
      context.req.param("maintenanceId"),
      "保守記録ID",
    );
    const record = database
      .prepare(
        "SELECT id, asset_id, status, vendor_name FROM maintenance_records WHERE id = ?",
      )
      .get(maintenanceId) as Record<string, unknown> | undefined;
    if (!record)
      throw new ApiError(
        404,
        "MAINTENANCE_NOT_FOUND",
        "保守記録が見つかりません。",
      );
    if (!["open", "in_progress"].includes(String(record.status)))
      throw new ApiError(
        409,
        "INVALID_MAINTENANCE_STATE",
        "未完了の保守記録だけ完了できます。",
      );
    const locationId = positiveId(String(body.location_id ?? ""), "返却場所ID");
    ensureLocation(database, locationId);
    const resolution = requiredText(body, "resolution", 2000);
    const actual = amount(body.actual_cost, "実費", true);
    const nextInspection = optionalText(body, "next_inspection_on", 10) || null;
    const now = new Date().toISOString();
    database.exec("BEGIN IMMEDIATE");
    try {
      database
        .prepare(
          "UPDATE maintenance_records SET status = 'completed', resolution = ?, actual_cost = ?, completed_at = ? WHERE id = ?",
        )
        .run(resolution, actual, now, maintenanceId);
      database
        .prepare(
          "UPDATE assets SET status = 'available', location_id = ?, next_inspection_on = COALESCE(?, next_inspection_on), version = version + 1, updated_at = ? WHERE id = ?",
        )
        .run(locationId, nextInspection, now, Number(record.asset_id));
      database
        .prepare(
          "INSERT INTO asset_movements (tenant_id,asset_id,movement_type,to_location_id,external_destination,reason,actor_user_id) VALUES (1,?,'maintenance_return',?,?,?,?)",
        )
        .run(
          Number(record.asset_id),
          locationId,
          String(record.vendor_name) || null,
          resolution,
          user.id,
        );
      const result = {
        id: maintenanceId,
        asset_id: Number(record.asset_id),
        status: "completed",
        location_id: locationId,
      };
      audit(
        database,
        user.id,
        "complete_maintenance",
        "maintenance_record",
        maintenanceId,
        { status: record.status },
        result,
        resolution,
      );
      save(database, key, user.id, body, 200, result);
      database.exec("COMMIT");
      return context.json(result);
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  });

  app.get("/api/v1/incidents", (context) => {
    requireUser(database, context.req.header("Cookie"));
    const rows = database
      .prepare(
        "SELECT i.id, i.asset_id, a.asset_code, a.name AS asset_name, i.incident_type, i.occurred_at, i.location_text, i.description, i.resolved_at, i.resolution, u.display_name AS reported_by_name FROM incidents i JOIN assets a ON a.id = i.asset_id LEFT JOIN users u ON u.id = i.reported_by_user_id ORDER BY i.occurred_at DESC LIMIT 200",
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

  app.post("/api/v1/incidents", async (context) => {
    const user = requireUser(database, context.req.header("Cookie"));
    const body = await bodyObject(context.req);
    const key = keyFor(context.req.header("Idempotency-Key"));
    const repeated = prior(database, key, body);
    if (repeated) return context.json(repeated.body, repeated.status as 201);
    const assetId = positiveId(String(body.asset_id ?? ""), "機材ID");
    const row = asset(database, assetId);
    if (!row || row.archived_at)
      throw new ApiError(404, "ASSET_NOT_FOUND", "機材が見つかりません。");
    const incidentType = requiredText(body, "incident_type", 20);
    if (!["damaged", "lost", "stolen", "found"].includes(incidentType))
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "事故種別が正しくありません。",
      );
    if (incidentType === "found" && String(row.status) !== "lost")
      throw new ApiError(
        409,
        "ASSET_NOT_LOST",
        "発見として記録できるのは紛失中の機材だけです。",
      );
    const locationId =
      body.location_id === undefined || body.location_id === null
        ? null
        : positiveId(String(body.location_id), "発見場所ID");
    if (incidentType === "found" && !locationId)
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "発見時は場所を指定してください。",
      );
    if (locationId) ensureLocation(database, locationId);
    const description = requiredText(body, "description", 2000);
    const occurredAt =
      optionalText(body, "occurred_at", 40) || new Date().toISOString();
    const locationText = optionalText(body, "location_text", 300);
    const now = new Date().toISOString();
    const nextStatus =
      incidentType === "found"
        ? "available"
        : incidentType === "damaged"
          ? "damaged"
          : "lost";
    database.exec("BEGIN IMMEDIATE");
    try {
      const inserted = database
        .prepare(
          "INSERT INTO incidents (tenant_id,asset_id,incident_type,occurred_at,location_text,description,reported_by_user_id,resolved_at,resolution) VALUES (1,?,?,?,?,?,?,?,?)",
        )
        .run(
          assetId,
          incidentType,
          occurredAt,
          locationText,
          description,
          user.id,
          incidentType === "found" ? now : null,
          incidentType === "found" ? "発見・所在復帰" : null,
        );
      database
        .prepare(
          "UPDATE assets SET status = ?, location_id = ?, version = version + 1, updated_at = ? WHERE id = ?",
        )
        .run(
          nextStatus,
          incidentType === "found"
            ? locationId
            : incidentType === "damaged"
              ? row.location_id === null
                ? null
                : Number(row.location_id)
              : null,
          now,
          assetId,
        );
      if (["lost", "stolen", "found"].includes(incidentType))
        database
          .prepare(
            "INSERT INTO asset_movements (tenant_id,asset_id,movement_type,from_location_id,to_location_id,reason,actor_user_id) VALUES (1,?,?,?,?,?,?)",
          )
          .run(
            assetId,
            incidentType === "found" ? "found" : "lost",
            row.location_id === null ? null : Number(row.location_id),
            incidentType === "found" ? locationId : null,
            description,
            user.id,
          );
      const result = {
        id: Number(inserted.lastInsertRowid),
        asset_id: assetId,
        incident_type: incidentType,
        asset_status: nextStatus,
      };
      audit(
        database,
        user.id,
        "report_incident",
        "incident",
        result.id,
        { asset_status: row.status },
        result,
        description,
      );
      save(database, key, user.id, body, 201, result);
      database.exec("COMMIT");
      return context.json(result, 201);
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  });

  app.get("/api/v1/maintenance/alerts", (context) => {
    requireUser(database, context.req.header("Cookie"));
    const today = new Date().toISOString().slice(0, 10);
    const limit = new Date(Date.now() + 30 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const items = database
      .prepare(
        "SELECT id, asset_code, name, status, warranty_expires_on, insurance_expires_on, next_inspection_on FROM assets WHERE archived_at IS NULL AND ((warranty_expires_on IS NOT NULL AND warranty_expires_on <= ?) OR (insurance_expires_on IS NOT NULL AND insurance_expires_on <= ?) OR (next_inspection_on IS NOT NULL AND next_inspection_on <= ?) OR status IN ('damaged', 'lost', 'maintenance')) ORDER BY next_inspection_on, warranty_expires_on, insurance_expires_on LIMIT 200",
      )
      .all(limit, limit, limit)
      .map((row: Record<string, unknown>) => ({
        ...row,
        overdue: [
          row.warranty_expires_on,
          row.insurance_expires_on,
          row.next_inspection_on,
        ].some((date) => typeof date === "string" && date < today),
      }));
    return context.json({ items });
  });
};
