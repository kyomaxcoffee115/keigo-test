import type { Hono } from "hono";
import { ApiError } from "./errors.js";
import {
  requireWorkerPermission,
  requireWorkerUser,
  type WorkerBindings,
} from "./workerAuth.js";

const count = async (db: D1Database, sql: string, ...values: unknown[]) =>
  Number(
    (
      await db
        .prepare(sql)
        .bind(...values)
        .first<{ count: number }>()
    )?.count ?? 0,
  );
const dateAfter = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const positiveId = (value: unknown) => {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1)
    throw new ApiError(400, "VALIDATION_ERROR", "IDが正しくありません。");
  return id;
};
const csvValue = (value: unknown) => {
  const text = value == null ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};
const csvResponse = (
  context: {
    header: (name: string, value: string) => void;
    body: (data: string) => Response;
  },
  filename: string,
  headers: string[],
  rows: Array<Record<string, unknown>>,
) => {
  const csv = `\uFEFF${[headers, ...rows.map((row) => headers.map((header) => csvValue(row[header])))].map((line) => line.join(",")).join("\r\n")}\r\n`;
  context.header("Content-Type", "text/csv; charset=utf-8");
  context.header("Content-Disposition", `attachment; filename="${filename}"`);
  return context.body(csv);
};

export const registerWorkerOperationRoutes = (
  app: Hono<{ Bindings: WorkerBindings }>,
) => {
  app.get("/api/v1/dashboard", async (context) => {
    const user = await requireWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    const now = new Date().toISOString();
    const soon = dateAfter(30);
    const values = await Promise.all([
      count(
        context.env.DB,
        "SELECT COUNT(*) AS count FROM reservations WHERE tenant_id=? AND status IN ('checked_out','overdue') AND ends_at < ?",
        user.tenant.id,
        now,
      ),
      count(
        context.env.DB,
        "SELECT COUNT(*) AS count FROM discrepancies WHERE tenant_id=? AND resolved_at IS NULL",
        user.tenant.id,
      ),
      count(
        context.env.DB,
        "SELECT COUNT(*) AS count FROM maintenance_records WHERE tenant_id=? AND status IN ('open','in_progress')",
        user.tenant.id,
      ),
      count(
        context.env.DB,
        "SELECT COUNT(*) AS count FROM assets WHERE tenant_id=? AND archived_at IS NULL AND status IN ('damaged','lost')",
        user.tenant.id,
      ),
      count(
        context.env.DB,
        "SELECT COUNT(*) AS count FROM assets WHERE tenant_id=? AND archived_at IS NULL AND ((warranty_expires_on IS NOT NULL AND warranty_expires_on <= ?) OR (insurance_expires_on IS NOT NULL AND insurance_expires_on <= ?) OR (next_inspection_on IS NOT NULL AND next_inspection_on <= ?))",
        user.tenant.id,
        soon,
        soon,
        soon,
      ),
      count(
        context.env.DB,
        "SELECT COUNT(*) AS count FROM notifications WHERE tenant_id=? AND user_id = ? AND read_at IS NULL",
        user.tenant.id,
        user.id,
      ),
      count(
        context.env.DB,
        "SELECT COUNT(*) AS count FROM users WHERE tenant_id=? AND status = 'active' AND archived_at IS NULL",
        user.tenant.id,
      ),
      count(
        context.env.DB,
        "SELECT COUNT(*) AS count FROM departments WHERE tenant_id=? AND archived_at IS NULL",
        user.tenant.id,
      ),
      count(
        context.env.DB,
        "SELECT COUNT(*) AS count FROM assets WHERE tenant_id=? AND archived_at IS NULL",
        user.tenant.id,
      ),
      count(
        context.env.DB,
        "SELECT COUNT(*) AS count FROM reservations WHERE tenant_id=? AND status IN ('reserved','checked_out','overdue')",
        user.tenant.id,
      ),
    ]);
    const [budgets, returns, statuses, trend, value] =
      await context.env.DB.batch([
        context.env.DB.prepare(
          `SELECT b.id, b.name, b.amount,
            COALESCE(SUM(CASE WHEN bl.entry_type='reserve' THEN bl.amount WHEN bl.entry_type='release' THEN -bl.amount ELSE 0 END),0) AS reserved_amount,
            COALESCE(SUM(CASE WHEN bl.entry_type='spend' THEN bl.amount ELSE 0 END),0) AS spent_amount,
            b.amount - COALESCE(SUM(CASE WHEN bl.entry_type='reserve' THEN bl.amount WHEN bl.entry_type='release' THEN -bl.amount ELSE 0 END),0) - COALESCE(SUM(CASE WHEN bl.entry_type='spend' THEN bl.amount ELSE 0 END),0) AS remaining_amount
            FROM budgets b LEFT JOIN budget_ledger bl ON bl.budget_id=b.id AND bl.tenant_id=b.tenant_id
            WHERE b.tenant_id=? GROUP BY b.id ORDER BY remaining_amount ASC LIMIT 5`,
        ).bind(user.tenant.id),
        context.env.DB.prepare(
          "SELECT r.id, p.name AS project_name, r.destination, r.ends_at FROM reservations r JOIN projects p ON p.id=r.project_id AND p.tenant_id=r.tenant_id WHERE r.tenant_id=? AND r.status IN ('reserved','checked_out','overdue') AND r.ends_at >= ? ORDER BY r.ends_at LIMIT 5",
        ).bind(user.tenant.id, now),
        context.env.DB.prepare(
          "SELECT status, COUNT(*) AS count FROM assets WHERE tenant_id=? AND archived_at IS NULL GROUP BY status ORDER BY count DESC",
        ).bind(user.tenant.id),
        context.env.DB.prepare(
          "SELECT substr(starts_at,1,7) AS month, COUNT(*) AS count FROM reservations WHERE tenant_id=? AND status <> 'cancelled' GROUP BY substr(starts_at,1,7) ORDER BY month DESC LIMIT 6",
        ).bind(user.tenant.id),
        context.env.DB.prepare(
          "SELECT COALESCE(SUM(purchase_amount),0) AS amount FROM assets WHERE tenant_id=? AND archived_at IS NULL",
        ).bind(user.tenant.id),
      ]);
    return context.json({
      generated_on: dateAfter(0),
      cards: {
        overdue_reservations: values[0],
        unresolved_stocktake_discrepancies: values[1],
        active_maintenance: values[2],
        damaged_or_lost_assets: values[3],
        expiring_assets: values[4],
        unread_notifications: values[5],
      },
      budgets: budgets.results ?? [],
      upcoming_returns: returns.results ?? [],
      asset_statuses: statuses.results ?? [],
      reservation_trend: [...(trend.results ?? [])].reverse(),
      company: {
        active_users: values[6],
        organization_units: values[7],
        total_assets: values[8],
        total_asset_value: Number(
          (value.results?.[0] as Record<string, unknown> | undefined)?.amount ??
            0,
        ),
        active_reservations: values[9],
      },
    });
  });

  app.get("/api/v1/notifications", async (context) => {
    const user = await requireWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    const page = Math.max(1, Number(context.req.query("page") ?? 1));
    const pageSize = 30;
    const [total, rows] = await context.env.DB.batch([
      context.env.DB.prepare(
        "SELECT COUNT(*) AS count FROM notifications WHERE tenant_id=? AND user_id = ?",
      ).bind(user.tenant.id, user.id),
      context.env.DB.prepare(
        "SELECT id, notification_type, target_type, target_id, notification_date, message, read_at, created_at FROM notifications WHERE tenant_id=? AND user_id = ? ORDER BY read_at IS NULL DESC, notification_date DESC, id DESC LIMIT ? OFFSET ?",
      ).bind(user.tenant.id, user.id, pageSize, (page - 1) * pageSize),
    ]);
    const size = Number(
      (total.results?.[0] as Record<string, unknown> | undefined)?.count ?? 0,
    );
    return context.json({
      items: rows.results ?? [],
      page,
      page_size: pageSize,
      total: size,
      total_pages: Math.max(1, Math.ceil(size / pageSize)),
    });
  });
  app.post("/api/v1/notifications/:notificationId/read", async (context) => {
    const user = await requireWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    const id = positiveId(context.req.param("notificationId"));
    const result = await context.env.DB.prepare(
      "UPDATE notifications SET read_at=COALESCE(read_at,?) WHERE id=? AND tenant_id=? AND user_id=?",
    )
      .bind(new Date().toISOString(), id, user.tenant.id, user.id)
      .run();
    if (!result.meta.changes)
      throw new ApiError(
        404,
        "NOTIFICATION_NOT_FOUND",
        "通知が見つかりません。",
      );
    return context.json({ id, read: true });
  });
  app.get("/api/v1/search", async (context) => {
    const user = await requireWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    const query = (context.req.query("q") ?? "").trim();
    if (query.length < 2 || query.length > 100)
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "検索語は2〜100文字で指定してください。",
      );
    const needle = `%${query}%`;
    const [assets, projects, locations] = await context.env.DB.batch([
      context.env.DB.prepare(
        "SELECT a.id,a.asset_code,a.name,a.manufacturer,a.model_number,a.status,l.name AS location_name FROM assets a LEFT JOIN locations l ON l.id=a.location_id AND l.tenant_id=a.tenant_id WHERE a.tenant_id=? AND a.archived_at IS NULL AND (a.asset_code LIKE ? OR a.name LIKE ? OR a.manufacturer LIKE ? OR a.model_number LIKE ? OR a.serial_number LIKE ?) ORDER BY a.asset_code LIMIT 30",
      ).bind(user.tenant.id, needle, needle, needle, needle, needle),
      context.env.DB.prepare(
        "SELECT id,project_code,name,shooting_location,starts_at,ends_at FROM projects WHERE tenant_id=? AND (project_code LIKE ? OR name LIKE ? OR shooting_location LIKE ?) ORDER BY starts_at DESC LIMIT 15",
      ).bind(user.tenant.id, needle, needle, needle),
      context.env.DB.prepare(
        "SELECT id,location_code,name,location_type FROM locations WHERE tenant_id=? AND archived_at IS NULL AND (location_code LIKE ? OR name LIKE ?) ORDER BY location_code LIMIT 15",
      ).bind(user.tenant.id, needle, needle),
    ]);
    return context.json({
      query,
      assets: assets.results ?? [],
      projects: projects.results ?? [],
      locations: locations.results ?? [],
    });
  });
  app.get("/api/v1/reports/budgets", async (context) => {
    const user = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "reports.view",
    );
    const rows = await context.env.DB.prepare(
      `SELECT b.id,b.fiscal_year,d.name AS department_name,b.name,b.amount,
        COALESCE(SUM(CASE WHEN bl.entry_type='reserve' THEN bl.amount WHEN bl.entry_type='release' THEN -bl.amount ELSE 0 END),0) AS reserved_amount,
        COALESCE(SUM(CASE WHEN bl.entry_type='spend' THEN bl.amount ELSE 0 END),0) AS spent_amount,
        b.amount - COALESCE(SUM(CASE WHEN bl.entry_type='reserve' THEN bl.amount WHEN bl.entry_type='release' THEN -bl.amount ELSE 0 END),0) - COALESCE(SUM(CASE WHEN bl.entry_type='spend' THEN bl.amount ELSE 0 END),0) AS remaining_amount
        FROM budgets b LEFT JOIN departments d ON d.id=b.department_id AND d.tenant_id=b.tenant_id LEFT JOIN budget_ledger bl ON bl.budget_id=b.id AND bl.tenant_id=b.tenant_id
        WHERE b.tenant_id=? GROUP BY b.id ORDER BY b.fiscal_year DESC,b.id DESC`,
    )
      .bind(user.tenant.id)
      .all();
    return context.json({ items: rows.results ?? [] });
  });
  app.get("/api/v1/my-reservations", async (context) => {
    const user = await requireWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    const rows = await context.env.DB.prepare(
      "SELECT r.id,p.project_code,p.name AS project_name,r.destination,r.starts_at,r.ends_at,r.status,r.version FROM reservations r JOIN projects p ON p.id=r.project_id AND p.tenant_id=r.tenant_id WHERE r.tenant_id=? AND r.requester_user_id=? ORDER BY r.starts_at DESC LIMIT 200",
    )
      .bind(user.tenant.id, user.id)
      .all();
    return context.json({ items: rows.results ?? [] });
  });
  app.get("/api/v1/saved-searches", async (context) => {
    const user = await requireWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    const rows = await context.env.DB.prepare(
      "SELECT id,name,filters_json,created_at FROM saved_searches WHERE tenant_id=? AND user_id=? ORDER BY name",
    )
      .bind(user.tenant.id, user.id)
      .all<Record<string, unknown>>();
    return context.json({
      items: (rows.results ?? []).map((row) => ({
        ...row,
        filters: JSON.parse(String(row.filters_json)),
      })),
    });
  });
  app.post("/api/v1/saved-searches", async (context) => {
    const user = await requireWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    const raw = (await context.req.json()) as Record<string, unknown>;
    const name = typeof raw.name === "string" ? raw.name.trim() : "";
    if (!name || name.length > 60)
      throw new ApiError(400, "VALIDATION_ERROR", "検索名が正しくありません。");
    const filters = {
      query: typeof raw.query === "string" ? raw.query.trim() : "",
      status: typeof raw.status === "string" ? raw.status : "",
    };
    const created = await context.env.DB.prepare(
      "INSERT INTO saved_searches (tenant_id,user_id,name,filters_json) VALUES (?,?,?,?) RETURNING id",
    )
      .bind(user.tenant.id, user.id, name, JSON.stringify(filters))
      .first<{ id: number }>();
    return context.json({ id: created?.id, name, filters }, 201);
  });
  app.delete("/api/v1/saved-searches/:searchId", async (context) => {
    const user = await requireWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    const result = await context.env.DB.prepare(
      "DELETE FROM saved_searches WHERE id=? AND tenant_id=? AND user_id=?",
    )
      .bind(positiveId(context.req.param("searchId")), user.tenant.id, user.id)
      .run();
    if (!result.meta.changes)
      throw new ApiError(
        404,
        "SAVED_SEARCH_NOT_FOUND",
        "保存検索が見つかりません。",
      );
    return context.body(null, 204);
  });
  app.post("/api/v1/notifications/refresh", async (context) => {
    const user = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "assets.manage",
    );
    const today = dateAfter(0),
      tomorrow = dateAfter(1);
    const rows = await context.env.DB.prepare(
      "SELECT id,requester_user_id,ends_at,destination FROM reservations WHERE tenant_id=? AND status IN ('reserved','checked_out','overdue') AND substr(ends_at,1,10) IN (?,?)",
    )
      .bind(user.tenant.id, today, tomorrow)
      .all<Record<string, unknown>>();
    let created = 0;
    for (const row of rows.results ?? []) {
      const date = String(row.ends_at).slice(0, 10);
      const result = await context.env.DB.prepare(
        "INSERT OR IGNORE INTO notifications (tenant_id,user_id,notification_type,target_type,target_id,notification_date,message) VALUES (?,?,?,?,?,?,?)",
      )
        .bind(
          user.tenant.id,
          Number(row.requester_user_id),
          date === today ? "reservation_return_today" : "reservation_return",
          "reservation",
          Number(row.id),
          today,
          date === today
            ? `本日が${String(row.destination)}の返却期限です。`
            : `明日は${String(row.destination)}の返却予定日です。`,
        )
        .run();
      created += Number(result.meta.changes ?? 0);
    }
    return context.json({ created, refreshed_by_user_id: user.id });
  });
  app.get("/api/v1/reports/audit-logs", async (context) => {
    const user = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "reports.view",
    );
    const where: string[] = ["al.tenant_id=?"];
    const values: Array<string | number> = [user.tenant.id];
    const actor = context.req.query("actor_user_id"),
      action = context.req.query("action"),
      from = context.req.query("from"),
      to = context.req.query("to");
    if (actor) {
      where.push("al.actor_user_id=?");
      values.push(positiveId(actor));
    }
    if (action) {
      where.push("al.action=?");
      values.push(action);
    }
    if (from) {
      where.push("al.created_at>=?");
      values.push(from);
    }
    if (to) {
      where.push("al.created_at<=?");
      values.push(to);
    }
    const clause = `WHERE ${where.join(" AND ")}`;
    const rows = await context.env.DB.prepare(
      `SELECT al.id,al.actor_user_id,u.display_name AS actor_name,al.action,al.target_type,al.target_id,al.reason,al.created_at FROM audit_logs al LEFT JOIN users u ON u.id=al.actor_user_id AND u.tenant_id=al.tenant_id ${clause} ORDER BY al.created_at DESC LIMIT 200`,
    )
      .bind(...values)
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
  app.get("/api/v1/reports/assets.csv", async (context) => {
    const user = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "reports.view",
    );
    const rows = await context.env.DB.prepare(
      "SELECT a.asset_code AS '機材ID',a.name AS '名称',a.manufacturer AS 'メーカー',a.model_number AS '型番',a.serial_number AS '製造番号',a.status AS '状態',l.name AS '現在地',a.purchase_amount AS '購入額',a.warranty_expires_on AS '保証期限',a.insurance_expires_on AS '保険期限',a.next_inspection_on AS '次回点検日' FROM assets a LEFT JOIN locations l ON l.id=a.location_id AND l.tenant_id=a.tenant_id WHERE a.tenant_id=? AND a.archived_at IS NULL ORDER BY a.asset_code",
    )
      .bind(user.tenant.id)
      .all<Record<string, unknown>>();
    return csvResponse(
      context,
      "cinegu-assets.csv",
      [
        "機材ID",
        "名称",
        "メーカー",
        "型番",
        "製造番号",
        "状態",
        "現在地",
        "購入額",
        "保証期限",
        "保険期限",
        "次回点検日",
      ],
      rows.results ?? [],
    );
  });
  const maintenanceReport = async (db: D1Database, tenantId: number) =>
    (
      await db
        .prepare(
          "SELECT COALESCE(NULLIF(vendor_name,''),'未設定') AS vendor_name,COUNT(*) AS record_count,COALESCE(SUM(estimated_cost),0) AS estimated_cost,COALESCE(SUM(actual_cost),0) AS actual_cost,SUM(CASE WHEN status IN ('open','in_progress') THEN 1 ELSE 0 END) AS active_count FROM maintenance_records WHERE tenant_id=? GROUP BY COALESCE(NULLIF(vendor_name,''),'未設定') ORDER BY actual_cost DESC,estimated_cost DESC",
        )
        .bind(tenantId)
        .all<Record<string, unknown>>()
    ).results ?? [];
  const stocktakeReport = async (db: D1Database, tenantId: number) =>
    (
      await db
        .prepare(
          "SELECT s.id,l.name AS location_name,s.status,s.baseline_at,s.completed_at,(SELECT COUNT(*) FROM stocktake_expected_assets e WHERE e.stocktake_id=s.id AND e.tenant_id=s.tenant_id) AS expected_count,(SELECT COUNT(*) FROM stocktake_scans sc WHERE sc.stocktake_id=s.id AND sc.tenant_id=s.tenant_id AND sc.result_type='confirmed') AS confirmed_count,(SELECT COUNT(*) FROM discrepancies d WHERE d.stocktake_id=s.id AND d.tenant_id=s.tenant_id AND d.resolved_at IS NULL) AS unresolved_discrepancy_count FROM stocktakes s JOIN locations l ON l.id=s.location_id AND l.tenant_id=s.tenant_id WHERE s.tenant_id=? ORDER BY s.created_at DESC LIMIT 200",
        )
        .bind(tenantId)
        .all<Record<string, unknown>>()
    ).results ?? [];
  app.get("/api/v1/reports/maintenance-costs", async (context) => {
    const user = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "reports.view",
    );
    return context.json({
      items: await maintenanceReport(context.env.DB, user.tenant.id),
    });
  });
  app.get("/api/v1/reports/stocktakes", async (context) => {
    const user = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "reports.view",
    );
    return context.json({
      items: await stocktakeReport(context.env.DB, user.tenant.id),
    });
  });
  app.get("/api/v1/reports/budgets.csv", async (context) => {
    const user = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "reports.view",
    );
    const response = await context.env.DB.prepare(
      `SELECT b.fiscal_year,d.name AS department_name,b.name,b.amount,
        COALESCE(SUM(CASE WHEN bl.entry_type='reserve' THEN bl.amount WHEN bl.entry_type='release' THEN -bl.amount ELSE 0 END),0) AS reserved_amount,
        COALESCE(SUM(CASE WHEN bl.entry_type='spend' THEN bl.amount ELSE 0 END),0) AS spent_amount,
        b.amount - COALESCE(SUM(CASE WHEN bl.entry_type='reserve' THEN bl.amount WHEN bl.entry_type='release' THEN -bl.amount ELSE 0 END),0) - COALESCE(SUM(CASE WHEN bl.entry_type='spend' THEN bl.amount ELSE 0 END),0) AS remaining_amount
        FROM budgets b LEFT JOIN departments d ON d.id=b.department_id AND d.tenant_id=b.tenant_id LEFT JOIN budget_ledger bl ON bl.budget_id=b.id AND bl.tenant_id=b.tenant_id
        WHERE b.tenant_id=? GROUP BY b.id`,
    )
      .bind(user.tenant.id)
      .all<Record<string, unknown>>();
    return csvResponse(
      context,
      "cinegu-budgets.csv",
      [
        "fiscal_year",
        "department_name",
        "name",
        "amount",
        "reserved_amount",
        "spent_amount",
        "remaining_amount",
      ],
      response.results ?? [],
    );
  });
  app.get("/api/v1/reports/maintenance-costs.csv", async (context) => {
    const user = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "reports.view",
    );
    return csvResponse(
      context,
      "cinegu-maintenance-costs.csv",
      [
        "vendor_name",
        "record_count",
        "estimated_cost",
        "actual_cost",
        "active_count",
      ],
      await maintenanceReport(context.env.DB, user.tenant.id),
    );
  });
  app.get("/api/v1/reports/stocktakes.csv", async (context) => {
    const user = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "reports.view",
    );
    return csvResponse(
      context,
      "cinegu-stocktakes.csv",
      [
        "id",
        "location_name",
        "status",
        "baseline_at",
        "completed_at",
        "expected_count",
        "confirmed_count",
        "unresolved_discrepancy_count",
      ],
      await stocktakeReport(context.env.DB, user.tenant.id),
    );
  });
};
