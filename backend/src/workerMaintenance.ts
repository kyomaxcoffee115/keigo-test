import type { Hono } from "hono";
import { ApiError } from "./errors.js";
import {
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
const id = (value: unknown, label: string) => {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 1)
    throw new ApiError(400, "VALIDATION_ERROR", `${label}が正しくありません。`);
  return n;
};
const text = (body: Record<string, unknown>, key: string, max: number) => {
  const value = typeof body[key] === "string" ? body[key].trim() : "";
  if (!value || value.length > max)
    throw new ApiError(400, "VALIDATION_ERROR", `${key}を入力してください。`);
  return value;
};
const optional = (body: Record<string, unknown>, key: string, max: number) => {
  const value = typeof body[key] === "string" ? body[key].trim() : "";
  if (value.length > max)
    throw new ApiError(400, "VALIDATION_ERROR", `${key}が正しくありません。`);
  return value;
};
const amount = (value: unknown) => {
  const n = Number(value ?? 0);
  if (!Number.isSafeInteger(n) || n < 0)
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      "費用は円単位の整数で指定してください。",
    );
  return n;
};

export const registerWorkerMaintenanceRoutes = (
  app: Hono<{ Bindings: WorkerBindings }>,
) => {
  app.get("/api/v1/maintenance", async (c) => {
    const user = await requireWorkerUser(c.env.DB, c.req.header("Cookie"));
    const status = c.req.query("status") ?? null;
    const rows = await c.env.DB.prepare(
      "SELECT mr.id,mr.asset_id,a.asset_code,a.name AS asset_name,mr.status,mr.vendor_name,mr.symptom,mr.resolution,mr.estimated_cost,mr.actual_cost,mr.opened_at,mr.completed_at,u.display_name AS created_by_name FROM maintenance_records mr JOIN assets a ON a.id=mr.asset_id AND a.tenant_id=mr.tenant_id LEFT JOIN users u ON u.id=mr.created_by_user_id AND u.tenant_id=mr.tenant_id WHERE mr.tenant_id=? AND (? IS NULL OR mr.status=?) ORDER BY mr.opened_at DESC LIMIT 200",
    )
      .bind(user.tenant.id, status, status)
      .all();
    const items = rows.results ?? [];
    return c.json({
      items,
      page: 1,
      page_size: items.length,
      total: items.length,
      total_pages: 1,
    });
  });
  app.post("/api/v1/maintenance", async (c) => {
    const user = await requireWorkerPermission(
      c.env.DB,
      c.req.header("Cookie"),
      "maintenance.manage",
    );
    const body = await bodyFor(c.req.raw);
    const assetId = id(body.asset_id, "機材ID");
    const asset = await c.env.DB.prepare(
      "SELECT status,location_id FROM assets WHERE id=? AND tenant_id=? AND archived_at IS NULL",
    )
      .bind(assetId, user.tenant.id)
      .first<Record<string, unknown>>();
    if (!asset)
      throw new ApiError(404, "ASSET_NOT_FOUND", "機材が見つかりません。");
    if (!["available", "damaged"].includes(String(asset.status)))
      throw new ApiError(
        409,
        "ASSET_NOT_MAINTAINABLE",
        "この状態の機材は修理・点検に出せません。",
      );
    const now = new Date().toISOString();
    const vendor = optional(body, "vendor_name", 150);
    const symptom = text(body, "symptom", 2000);
    const created = await c.env.DB.prepare(
      "INSERT INTO maintenance_records (tenant_id,asset_id,status,vendor_name,symptom,estimated_cost,opened_at,created_by_user_id) VALUES (?,?,'in_progress',?,?,?,?,?) RETURNING id",
    )
      .bind(
        user.tenant.id,
        assetId,
        vendor,
        symptom,
        amount(body.estimated_cost),
        now,
        user.id,
      )
      .first<{ id: number }>();
    if (!created)
      throw new ApiError(
        500,
        "MAINTENANCE_CREATE_FAILED",
        "保守記録を作成できませんでした。",
      );
    await c.env.DB.batch([
      c.env.DB.prepare(
        "UPDATE assets SET status='maintenance',location_id=NULL,version=version+1,updated_at=? WHERE id=? AND tenant_id=?",
      ).bind(now, assetId, user.tenant.id),
      c.env.DB.prepare(
        "INSERT INTO asset_movements (tenant_id,asset_id,movement_type,from_location_id,external_destination,reason,actor_user_id) VALUES (?,?,'maintenance_out',?,?,?,?)",
      ).bind(
        user.tenant.id,
        assetId,
        asset.location_id,
        vendor || null,
        symptom,
        user.id,
      ),
      workerAudit(
        c.env.DB,
        user.id,
        "open_maintenance",
        "maintenance_record",
        created.id,
        symptom,
      ),
    ]);
    return c.json(
      { id: created.id, asset_id: assetId, status: "in_progress" },
      201,
    );
  });
  app.post("/api/v1/maintenance/:maintenanceId/complete", async (c) => {
    const user = await requireWorkerPermission(
      c.env.DB,
      c.req.header("Cookie"),
      "maintenance.manage",
    );
    const maintenanceId = id(c.req.param("maintenanceId"), "保守記録ID");
    const body = await bodyFor(c.req.raw);
    const record = await c.env.DB.prepare(
      "SELECT asset_id,status,vendor_name FROM maintenance_records WHERE id=? AND tenant_id=?",
    )
      .bind(maintenanceId, user.tenant.id)
      .first<Record<string, unknown>>();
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
    const location = id(body.location_id, "返却場所ID");
    if (
      !(await c.env.DB.prepare(
        "SELECT 1 FROM locations WHERE id=? AND tenant_id=? AND is_active=1 AND archived_at IS NULL",
      )
        .bind(location, user.tenant.id)
        .first())
    )
      throw new ApiError(
        404,
        "LOCATION_NOT_FOUND",
        "返却場所が見つかりません。",
      );
    const resolution = text(body, "resolution", 2000);
    const now = new Date().toISOString();
    await c.env.DB.batch([
      c.env.DB.prepare(
        "UPDATE maintenance_records SET status='completed',resolution=?,actual_cost=?,completed_at=? WHERE id=? AND tenant_id=?",
      ).bind(
        resolution,
        amount(body.actual_cost),
        now,
        maintenanceId,
        user.tenant.id,
      ),
      c.env.DB.prepare(
        "UPDATE assets SET status='available',location_id=?,next_inspection_on=COALESCE(?,next_inspection_on),version=version+1,updated_at=? WHERE id=? AND tenant_id=?",
      ).bind(
        location,
        optional(body, "next_inspection_on", 10) || null,
        now,
        Number(record.asset_id),
        user.tenant.id,
      ),
      c.env.DB.prepare(
        "INSERT INTO asset_movements (tenant_id,asset_id,movement_type,to_location_id,external_destination,reason,actor_user_id) VALUES (?,?,'maintenance_return',?,?,?,?)",
      ).bind(
        user.tenant.id,
        Number(record.asset_id),
        location,
        String(record.vendor_name) || null,
        resolution,
        user.id,
      ),
      workerAudit(
        c.env.DB,
        user.id,
        "complete_maintenance",
        "maintenance_record",
        maintenanceId,
        resolution,
      ),
    ]);
    return c.json({
      id: maintenanceId,
      asset_id: Number(record.asset_id),
      status: "completed",
      location_id: location,
    });
  });
  app.get("/api/v1/incidents", async (c) => {
    const user = await requireWorkerUser(c.env.DB, c.req.header("Cookie"));
    const rows = await c.env.DB.prepare(
      "SELECT i.id,i.asset_id,a.asset_code,a.name AS asset_name,i.incident_type,i.occurred_at,i.location_text,i.description,i.resolved_at,i.resolution,u.display_name AS reported_by_name FROM incidents i JOIN assets a ON a.id=i.asset_id AND a.tenant_id=i.tenant_id LEFT JOIN users u ON u.id=i.reported_by_user_id AND u.tenant_id=i.tenant_id WHERE i.tenant_id=? ORDER BY i.occurred_at DESC LIMIT 200",
    )
      .bind(user.tenant.id)
      .all();
    const items = rows.results ?? [];
    return c.json({
      items,
      page: 1,
      page_size: items.length,
      total: items.length,
      total_pages: 1,
    });
  });
  app.post("/api/v1/incidents", async (c) => {
    const user = await requireWorkerUser(c.env.DB, c.req.header("Cookie"));
    const body = await bodyFor(c.req.raw);
    const assetId = id(body.asset_id, "機材ID");
    const asset = await c.env.DB.prepare(
      "SELECT status,location_id FROM assets WHERE id=? AND tenant_id=? AND archived_at IS NULL",
    )
      .bind(assetId, user.tenant.id)
      .first<Record<string, unknown>>();
    if (!asset)
      throw new ApiError(404, "ASSET_NOT_FOUND", "機材が見つかりません。");
    const type = text(body, "incident_type", 20);
    if (!["damaged", "lost", "stolen", "found"].includes(type))
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "事故種別が正しくありません。",
      );
    if (type === "found" && asset.status !== "lost")
      throw new ApiError(
        409,
        "ASSET_NOT_LOST",
        "発見として記録できるのは紛失中の機材だけです。",
      );
    const location =
      body.location_id == null ? null : id(body.location_id, "発見場所ID");
    if (type === "found" && !location)
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "発見時は場所を指定してください。",
      );
    const description = text(body, "description", 2000);
    const now = new Date().toISOString();
    const next =
      type === "found" ? "available" : type === "damaged" ? "damaged" : "lost";
    const created = await c.env.DB.prepare(
      "INSERT INTO incidents (tenant_id,asset_id,incident_type,occurred_at,location_text,description,reported_by_user_id,resolved_at,resolution) VALUES (?,?,?,?,?,?,?,?,?) RETURNING id",
    )
      .bind(
        user.tenant.id,
        assetId,
        type,
        optional(body, "occurred_at", 40) || now,
        optional(body, "location_text", 300),
        description,
        user.id,
        type === "found" ? now : null,
        type === "found" ? "発見・所在復帰" : null,
      )
      .first<{ id: number }>();
    if (!created)
      throw new ApiError(
        500,
        "INCIDENT_CREATE_FAILED",
        "事故記録を作成できませんでした。",
      );
    const statements: D1PreparedStatement[] = [
      c.env.DB.prepare(
        "UPDATE assets SET status=?,location_id=?,version=version+1,updated_at=? WHERE id=? AND tenant_id=?",
      ).bind(
        next,
        type === "found"
          ? location
          : type === "damaged"
            ? asset.location_id
            : null,
        now,
        assetId,
        user.tenant.id,
      ),
      workerAudit(
        c.env.DB,
        user.id,
        "report_incident",
        "incident",
        created.id,
        description,
      ),
    ];
    if (["lost", "stolen", "found"].includes(type))
      statements.push(
        c.env.DB.prepare(
          "INSERT INTO asset_movements (tenant_id,asset_id,movement_type,from_location_id,to_location_id,reason,actor_user_id) VALUES (?,?,?,?,?,?,?)",
        ).bind(
          user.tenant.id,
          assetId,
          type === "found" ? "found" : "lost",
          asset.location_id,
          type === "found" ? location : null,
          description,
          user.id,
        ),
      );
    await c.env.DB.batch(statements);
    return c.json(
      {
        id: created.id,
        asset_id: assetId,
        incident_type: type,
        asset_status: next,
      },
      201,
    );
  });
  app.get("/api/v1/maintenance/alerts", async (c) => {
    const user = await requireWorkerUser(c.env.DB, c.req.header("Cookie"));
    const today = new Date().toISOString().slice(0, 10);
    const limit = new Date(Date.now() + 30 * 86400000)
      .toISOString()
      .slice(0, 10);
    const rows = await c.env.DB.prepare(
      "SELECT id,asset_code,name,status,warranty_expires_on,insurance_expires_on,next_inspection_on FROM assets WHERE tenant_id=? AND archived_at IS NULL AND ((warranty_expires_on IS NOT NULL AND warranty_expires_on<=?) OR (insurance_expires_on IS NOT NULL AND insurance_expires_on<=?) OR (next_inspection_on IS NOT NULL AND next_inspection_on<=?) OR status IN ('damaged','lost','maintenance')) LIMIT 200",
    )
      .bind(user.tenant.id, limit, limit, limit)
      .all<Record<string, unknown>>();
    return c.json({
      items: (rows.results ?? []).map((row) => ({
        ...row,
        overdue: [
          row.warranty_expires_on,
          row.insurance_expires_on,
          row.next_inspection_on,
        ].some((date) => typeof date === "string" && date < today),
      })),
    });
  });
};
