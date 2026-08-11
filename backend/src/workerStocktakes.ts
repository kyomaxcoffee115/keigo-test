import type { Hono } from "hono";

import { ApiError } from "./errors.js";
import {
  requireWorkerPermission,
  requireWorkerUser,
  workerAudit,
  type WorkerBindings,
} from "./workerAuth.js";

const positiveId = (value: unknown, label: string) => {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1)
    throw new ApiError(400, "VALIDATION_ERROR", `${label}が正しくありません。`);
  return id;
};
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
const stocktakeFor = async (
  database: D1Database,
  tenantId: number,
  id: number,
) => {
  const row = await database
    .prepare(
      "SELECT id, location_id, status FROM stocktakes WHERE id = ? AND tenant_id = ?",
    )
    .bind(id, tenantId)
    .first<Record<string, unknown>>();
  if (!row)
    throw new ApiError(404, "STOCKTAKE_NOT_FOUND", "棚卸が見つかりません。");
  return row;
};

export const registerWorkerStocktakeRoutes = (
  app: Hono<{ Bindings: WorkerBindings }>,
) => {
  app.get("/api/v1/stocktakes", async (context) => {
    const user = await requireWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    const rows = await context.env.DB.prepare(
      `SELECT s.id, s.location_id, l.name AS location_name, s.status, s.baseline_at, s.created_at, s.completed_at,
       COUNT(DISTINCT e.asset_id) AS expected_count,
       COUNT(DISTINCT CASE WHEN sc.result_type = 'confirmed' THEN sc.asset_id END) AS confirmed_count
       FROM stocktakes s JOIN locations l ON l.id = s.location_id AND l.tenant_id=s.tenant_id
       LEFT JOIN stocktake_expected_assets e ON e.stocktake_id = s.id AND e.tenant_id=s.tenant_id
       LEFT JOIN stocktake_scans sc ON sc.stocktake_id = s.id AND sc.tenant_id=s.tenant_id WHERE s.tenant_id=? GROUP BY s.id ORDER BY s.created_at DESC LIMIT 200`,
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

  app.post("/api/v1/stocktakes", async (context) => {
    const user = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "stocktakes.manage",
    );
    const body = await bodyFor(context.req.raw);
    const locationId = positiveId(body.location_id, "場所ID");
    const location = await context.env.DB.prepare(
      "SELECT 1 FROM locations WHERE id = ? AND tenant_id=? AND is_active = 1 AND archived_at IS NULL",
    )
      .bind(locationId, user.tenant.id)
      .first();
    if (!location)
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
    const token = crypto.randomUUID();
    await context.env.DB.batch([
      context.env.DB.prepare(
        "INSERT INTO stocktakes (tenant_id, location_id, status, started_by_user_id, baseline_at, request_token) VALUES (?, ?, 'in_progress', ?, ?, ?)",
      ).bind(user.tenant.id, locationId, user.id, baselineAt, token),
      context.env.DB.prepare(
        `INSERT INTO stocktake_expected_assets (tenant_id, stocktake_id, asset_id, expected_location_id)
         SELECT ?, stocktakes.id, assets.id, assets.location_id FROM stocktakes, assets
         WHERE stocktakes.request_token = ? AND assets.location_id = ?
           AND stocktakes.tenant_id=? AND assets.tenant_id=? AND assets.archived_at IS NULL AND assets.status NOT IN ('lost', 'retired', 'disposed', 'checked_out')`,
      ).bind(user.tenant.id, token, locationId, user.tenant.id, user.tenant.id),
      workerAudit(
        context.env.DB,
        user.id,
        "start_stocktake",
        "stocktake",
        token,
      ),
    ]);
    const created = await context.env.DB.prepare(
      "SELECT id FROM stocktakes WHERE request_token = ? AND tenant_id=?",
    )
      .bind(token, user.tenant.id)
      .first<{ id: number }>();
    if (!created)
      throw new ApiError(
        500,
        "STOCKTAKE_CREATE_FAILED",
        "棚卸を開始できませんでした。",
      );
    const count = await context.env.DB.prepare(
      "SELECT COUNT(*) AS count FROM stocktake_expected_assets WHERE stocktake_id = ? AND tenant_id=?",
    )
      .bind(created.id, user.tenant.id)
      .first<{ count: number }>();
    return context.json(
      {
        id: created.id,
        location_id: locationId,
        status: "in_progress",
        baseline_at: baselineAt,
        expected_count: Number(count?.count ?? 0),
      },
      201,
    );
  });

  app.get("/api/v1/stocktakes/:stocktakeId", async (context) => {
    const user = await requireWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    const id = positiveId(context.req.param("stocktakeId"), "棚卸ID");
    const [stocktake, expected, scans, discrepancies] =
      await context.env.DB.batch([
        context.env.DB.prepare(
          "SELECT s.*, l.name AS location_name FROM stocktakes s JOIN locations l ON l.id = s.location_id AND l.tenant_id=s.tenant_id WHERE s.id = ? AND s.tenant_id=?",
        ).bind(id, user.tenant.id),
        context.env.DB.prepare(
          `SELECT a.id, a.asset_code, a.name, e.expected_location_id, CASE WHEN EXISTS (SELECT 1 FROM stocktake_scans sc WHERE sc.stocktake_id = e.stocktake_id AND sc.tenant_id=e.tenant_id AND sc.asset_id = e.asset_id AND sc.result_type = 'confirmed') THEN 'confirmed' ELSE 'unconfirmed' END AS result FROM stocktake_expected_assets e JOIN assets a ON a.id = e.asset_id AND a.tenant_id=e.tenant_id WHERE e.stocktake_id = ? AND e.tenant_id=? ORDER BY a.asset_code`,
        ).bind(id, user.tenant.id),
        context.env.DB.prepare(
          "SELECT id, asset_id, scanned_code, result_type, scanned_by_user_id, created_at FROM stocktake_scans WHERE stocktake_id = ? AND tenant_id=? ORDER BY id",
        ).bind(id, user.tenant.id),
        context.env.DB.prepare(
          "SELECT id, asset_id, discrepancy_type, resolution, resolved_by_user_id, resolved_at FROM discrepancies WHERE stocktake_id = ? AND tenant_id=? ORDER BY id",
        ).bind(id, user.tenant.id),
      ]);
    const row = stocktake.results?.[0];
    if (!row)
      throw new ApiError(404, "STOCKTAKE_NOT_FOUND", "棚卸が見つかりません。");
    return context.json({
      ...(row as Record<string, unknown>),
      expected_assets: expected.results ?? [],
      scans: scans.results ?? [],
      discrepancies: discrepancies.results ?? [],
    });
  });

  app.post("/api/v1/stocktakes/:stocktakeId/scans", async (context) => {
    const user = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "stocktakes.manage",
    );
    const id = positiveId(context.req.param("stocktakeId"), "棚卸ID");
    const stocktake = await stocktakeFor(context.env.DB, user.tenant.id, id);
    if (!["in_progress", "resolving"].includes(String(stocktake.status)))
      throw new ApiError(
        409,
        "STOCKTAKE_FINALIZED",
        "確定または取消済みの棚卸は変更できません。",
      );
    const body = await bodyFor(context.req.raw);
    const code =
      typeof body.asset_code === "string"
        ? body.asset_code.trim().toUpperCase()
        : "";
    if (!/^CG-[0-9]{6,}$/.test(code))
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "読み取った機材IDを指定してください。",
      );
    const [duplicate, asset] = await context.env.DB.batch([
      context.env.DB.prepare(
        "SELECT 1 FROM stocktake_scans WHERE stocktake_id = ? AND tenant_id=? AND scanned_code = ?",
      ).bind(id, user.tenant.id, code),
      context.env.DB.prepare(
        "SELECT id FROM assets WHERE asset_code = ? AND tenant_id=? AND archived_at IS NULL",
      ).bind(code, user.tenant.id),
    ]);
    const found = asset.results?.[0] as { id: number } | undefined;
    let resultType = "unregistered";
    if (duplicate.results?.length) resultType = "duplicate";
    else if (
      found &&
      (await context.env.DB.prepare(
        "SELECT 1 FROM stocktake_expected_assets WHERE stocktake_id = ? AND tenant_id=? AND asset_id = ?",
      )
        .bind(id, user.tenant.id, found.id)
        .first())
    )
      resultType = "confirmed";
    else if (found) resultType = "unexpected_location";
    const statements: D1PreparedStatement[] = [
      context.env.DB.prepare(
        "INSERT INTO stocktake_scans (tenant_id,stocktake_id, asset_id, scanned_code, result_type, scanned_by_user_id) VALUES (?, ?, ?, ?, ?, ?)",
      ).bind(user.tenant.id, id, found?.id ?? null, code, resultType, user.id),
    ];
    if (["unexpected_location", "unregistered"].includes(resultType))
      statements.push(
        context.env.DB.prepare(
          "INSERT INTO discrepancies (tenant_id,stocktake_id, asset_id, discrepancy_type) VALUES (?, ?, ?, ?)",
        ).bind(user.tenant.id, id, found?.id ?? null, resultType),
      );
    statements.push(
      workerAudit(
        context.env.DB,
        user.id,
        "scan_stocktake_asset",
        "stocktake",
        id,
      ),
    );
    const result = await context.env.DB.batch(statements);
    return context.json(
      {
        id: Number(result[0]?.meta.last_row_id),
        stocktake_id: id,
        asset_id: found?.id ?? null,
        asset_code: code,
        result_type: resultType,
      },
      201,
    );
  });

  app.post(
    "/api/v1/stocktakes/:stocktakeId/discrepancies/:discrepancyId/resolve",
    async (context) => {
      const user = await requireWorkerPermission(
        context.env.DB,
        context.req.header("Cookie"),
        "stocktakes.manage",
      );
      const stocktakeId = positiveId(
        context.req.param("stocktakeId"),
        "棚卸ID",
      );
      const discrepancyId = positiveId(
        context.req.param("discrepancyId"),
        "差異ID",
      );
      const stocktake = await stocktakeFor(
        context.env.DB,
        user.tenant.id,
        stocktakeId,
      );
      if (!["in_progress", "resolving"].includes(String(stocktake.status)))
        throw new ApiError(
          409,
          "STOCKTAKE_FINALIZED",
          "確定または取消済みの棚卸は変更できません。",
        );
      const body = await bodyFor(context.req.raw);
      const resolution =
        typeof body.resolution === "string" ? body.resolution.trim() : "";
      if (!resolution || resolution.length > 500)
        throw new ApiError(
          400,
          "VALIDATION_ERROR",
          "解消理由を1〜500文字で指定してください。",
        );
      const result = await context.env.DB.prepare(
        "UPDATE discrepancies SET resolution = ?, resolved_by_user_id = ?, resolved_at = ? WHERE id = ? AND stocktake_id = ? AND tenant_id=? AND resolved_at IS NULL",
      )
        .bind(
          resolution,
          user.id,
          new Date().toISOString(),
          discrepancyId,
          stocktakeId,
          user.tenant.id,
        )
        .run();
      if (result.meta.changes !== 1)
        throw new ApiError(
          404,
          "DISCREPANCY_NOT_FOUND",
          "未解消の差異が見つかりません。",
        );
      await workerAudit(
        context.env.DB,
        user.id,
        "resolve_stocktake_discrepancy",
        "stocktake",
        stocktakeId,
        resolution,
      ).run();
      return context.json(
        await context.env.DB.prepare(
          "SELECT * FROM discrepancies WHERE id = ? AND tenant_id=?",
        )
          .bind(discrepancyId, user.tenant.id)
          .first(),
      );
    },
  );

  app.post("/api/v1/stocktakes/:stocktakeId/complete", async (context) => {
    const user = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "stocktakes.manage",
    );
    const id = positiveId(context.req.param("stocktakeId"), "棚卸ID");
    const stocktake = await stocktakeFor(context.env.DB, user.tenant.id, id);
    if (!["in_progress", "resolving"].includes(String(stocktake.status)))
      throw new ApiError(
        409,
        "STOCKTAKE_FINALIZED",
        "確定または取消済みの棚卸は変更できません。",
      );
    await context.env.DB.prepare(
      `INSERT INTO discrepancies (tenant_id,stocktake_id, asset_id, discrepancy_type)
       SELECT e.tenant_id,e.stocktake_id, e.asset_id, 'missing' FROM stocktake_expected_assets e
       WHERE e.stocktake_id = ? AND e.tenant_id=? AND NOT EXISTS (SELECT 1 FROM stocktake_scans s WHERE s.stocktake_id = e.stocktake_id AND s.tenant_id=e.tenant_id AND s.asset_id = e.asset_id AND s.result_type = 'confirmed')
       AND NOT EXISTS (SELECT 1 FROM discrepancies d WHERE d.stocktake_id = e.stocktake_id AND d.tenant_id=e.tenant_id AND d.asset_id = e.asset_id AND d.discrepancy_type = 'missing')`,
    )
      .bind(id, user.tenant.id)
      .run();
    const unresolved = await context.env.DB.prepare(
      "SELECT COUNT(*) AS count FROM discrepancies WHERE stocktake_id = ? AND tenant_id=? AND resolved_at IS NULL",
    )
      .bind(id, user.tenant.id)
      .first<{ count: number }>();
    if (Number(unresolved?.count ?? 0) > 0) {
      await context.env.DB.prepare(
        "UPDATE stocktakes SET status = 'resolving' WHERE id = ? AND tenant_id=?",
      )
        .bind(id, user.tenant.id)
        .run();
      throw new ApiError(
        409,
        "UNRESOLVED_DISCREPANCIES",
        "未解消の棚卸差異があります。差異を解消してから確定してください。",
        { count: String(unresolved?.count ?? 0) },
      );
    }
    const completedAt = new Date().toISOString();
    const response = { id, status: "completed", completed_at: completedAt };
    await context.env.DB.batch([
      context.env.DB.prepare(
        "UPDATE stocktakes SET status = 'completed', completed_by_user_id = ?, completed_at = ? WHERE id = ? AND tenant_id=?",
      ).bind(user.id, completedAt, id, user.tenant.id),
      workerAudit(
        context.env.DB,
        user.id,
        "complete_stocktake",
        "stocktake",
        id,
      ),
    ]);
    return context.json(response);
  });
};
