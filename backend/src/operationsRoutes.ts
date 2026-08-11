import type { Hono } from "hono";

import { requireAnyRole, requireUser } from "./auth.js";
import type { AppDatabase } from "./database.js";
import { ApiError, positiveId } from "./errors.js";

const page = (value: string | undefined, fallback = 1) => {
  const parsed = value === undefined ? fallback : Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 10_000)
    throw new ApiError(400, "INVALID_PAGE", "ページ番号が正しくありません。");
  return parsed;
};
const csvValue = (value: unknown) => {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};
const dueDate = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const count = (
  database: AppDatabase,
  sql: string,
  ...values: Array<string | number | null>
) => Number((database.prepare(sql).get(...values) as { count: number }).count);
const reportRows = (database: AppDatabase) => ({
  budgets: database
    .prepare(
      `SELECT b.id, b.fiscal_year, d.name AS department_name, b.name, b.amount,
      COALESCE(SUM(CASE WHEN bl.entry_type = 'reserve' THEN bl.amount WHEN bl.entry_type = 'release' THEN -bl.amount ELSE 0 END), 0) AS reserved_amount,
      COALESCE(SUM(CASE WHEN bl.entry_type = 'spend' THEN bl.amount ELSE 0 END), 0) AS spent_amount,
      b.amount - COALESCE(SUM(CASE WHEN bl.entry_type = 'reserve' THEN bl.amount WHEN bl.entry_type = 'release' THEN -bl.amount ELSE 0 END), 0) - COALESCE(SUM(CASE WHEN bl.entry_type = 'spend' THEN bl.amount ELSE 0 END), 0) AS remaining_amount
      FROM budgets b LEFT JOIN departments d ON d.id = b.department_id LEFT JOIN budget_ledger bl ON bl.budget_id = b.id GROUP BY b.id ORDER BY b.fiscal_year DESC, b.id DESC`,
    )
    .all(),
  maintenance: database
    .prepare(
      `SELECT COALESCE(NULLIF(mr.vendor_name, ''), '未設定') AS vendor_name, COUNT(*) AS record_count,
      COALESCE(SUM(mr.estimated_cost), 0) AS estimated_cost, COALESCE(SUM(mr.actual_cost), 0) AS actual_cost,
      SUM(CASE WHEN mr.status IN ('open', 'in_progress') THEN 1 ELSE 0 END) AS active_count
      FROM maintenance_records mr GROUP BY COALESCE(NULLIF(mr.vendor_name, ''), '未設定') ORDER BY actual_cost DESC, estimated_cost DESC`,
    )
    .all(),
  stocktakes: database
    .prepare(
      `SELECT s.id, l.name AS location_name, s.status, s.baseline_at, s.completed_at,
      (SELECT COUNT(*) FROM stocktake_expected_assets e WHERE e.stocktake_id = s.id) AS expected_count,
      (SELECT COUNT(*) FROM stocktake_scans sc WHERE sc.stocktake_id = s.id AND sc.result_type = 'confirmed') AS confirmed_count,
      (SELECT COUNT(*) FROM discrepancies d WHERE d.stocktake_id = s.id AND d.resolved_at IS NULL) AS unresolved_discrepancy_count
      FROM stocktakes s JOIN locations l ON l.id = s.location_id ORDER BY s.created_at DESC LIMIT 200`,
    )
    .all(),
});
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
  context.header("Content-Disposition", `attachment; filename=\"${filename}\"`);
  return context.body(csv);
};

export const registerOperationsRoutes = (app: Hono, database: AppDatabase) => {
  app.get("/api/v1/dashboard", (context) => {
    const user = requireUser(database, context.req.header("Cookie"));
    const today = dueDate(0);
    const soon = dueDate(30);
    const cards = {
      overdue_reservations: count(
        database,
        "SELECT COUNT(*) AS count FROM reservations WHERE status IN ('checked_out', 'overdue') AND ends_at < ?",
        new Date().toISOString(),
      ),
      unresolved_stocktake_discrepancies: count(
        database,
        "SELECT COUNT(*) AS count FROM discrepancies WHERE resolved_at IS NULL",
      ),
      active_maintenance: count(
        database,
        "SELECT COUNT(*) AS count FROM maintenance_records WHERE status IN ('open', 'in_progress')",
      ),
      damaged_or_lost_assets: count(
        database,
        "SELECT COUNT(*) AS count FROM assets WHERE archived_at IS NULL AND status IN ('damaged', 'lost')",
      ),
      expiring_assets: count(
        database,
        "SELECT COUNT(*) AS count FROM assets WHERE archived_at IS NULL AND ((warranty_expires_on IS NOT NULL AND warranty_expires_on <= ?) OR (insurance_expires_on IS NOT NULL AND insurance_expires_on <= ?) OR (next_inspection_on IS NOT NULL AND next_inspection_on <= ?))",
        soon,
        soon,
        soon,
      ),
      unread_notifications: count(
        database,
        "SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND read_at IS NULL",
        user.id,
      ),
    };
    const budgets = database
      .prepare(
        `SELECT b.id, b.name, b.amount,
        COALESCE(SUM(CASE WHEN bl.entry_type = 'reserve' THEN bl.amount WHEN bl.entry_type = 'release' THEN -bl.amount ELSE 0 END), 0) AS reserved_amount,
        COALESCE(SUM(CASE WHEN bl.entry_type = 'spend' THEN bl.amount ELSE 0 END), 0) AS spent_amount,
        b.amount - COALESCE(SUM(CASE WHEN bl.entry_type = 'reserve' THEN bl.amount WHEN bl.entry_type = 'release' THEN -bl.amount ELSE 0 END), 0) - COALESCE(SUM(CASE WHEN bl.entry_type = 'spend' THEN bl.amount ELSE 0 END), 0) AS remaining_amount
        FROM budgets b LEFT JOIN budget_ledger bl ON bl.budget_id = b.id GROUP BY b.id ORDER BY remaining_amount ASC LIMIT 5`,
      )
      .all();
    const upcomingReturns = database
      .prepare(
        "SELECT r.id, p.name AS project_name, r.destination, r.ends_at FROM reservations r JOIN projects p ON p.id = r.project_id WHERE r.status IN ('reserved', 'checked_out', 'overdue') AND r.ends_at >= ? ORDER BY r.ends_at LIMIT 5",
      )
      .all(new Date().toISOString());
    const assetStatuses = database
      .prepare(
        "SELECT status, COUNT(*) AS count FROM assets WHERE archived_at IS NULL GROUP BY status ORDER BY count DESC",
      )
      .all();
    const reservationTrend = database
      .prepare(
        `SELECT substr(starts_at, 1, 7) AS month, COUNT(*) AS count
         FROM reservations WHERE status <> 'cancelled'
         GROUP BY substr(starts_at, 1, 7) ORDER BY month DESC LIMIT 6`,
      )
      .all()
      .reverse();
    const company = {
      active_users: count(
        database,
        "SELECT COUNT(*) AS count FROM users WHERE status = 'active' AND archived_at IS NULL",
      ),
      organization_units: count(
        database,
        "SELECT COUNT(*) AS count FROM departments WHERE archived_at IS NULL",
      ),
      total_assets: count(
        database,
        "SELECT COUNT(*) AS count FROM assets WHERE archived_at IS NULL",
      ),
      total_asset_value: Number(
        (
          database
            .prepare(
              "SELECT COALESCE(SUM(purchase_amount), 0) AS amount FROM assets WHERE archived_at IS NULL",
            )
            .get() as { amount: number }
        ).amount,
      ),
      active_reservations: count(
        database,
        "SELECT COUNT(*) AS count FROM reservations WHERE status IN ('reserved', 'checked_out', 'overdue')",
      ),
    };
    return context.json({
      generated_on: today,
      cards,
      budgets,
      upcoming_returns: upcomingReturns,
      asset_statuses: assetStatuses,
      reservation_trend: reservationTrend,
      company,
    });
  });

  app.get("/api/v1/notifications", (context) => {
    const user = requireUser(database, context.req.header("Cookie"));
    const currentPage = page(context.req.query("page"));
    const pageSize = 30;
    const total = count(
      database,
      "SELECT COUNT(*) AS count FROM notifications WHERE user_id = ?",
      user.id,
    );
    const items = database
      .prepare(
        "SELECT id, notification_type, target_type, target_id, notification_date, message, read_at, created_at FROM notifications WHERE user_id = ? ORDER BY read_at IS NULL DESC, notification_date DESC, id DESC LIMIT ? OFFSET ?",
      )
      .all(user.id, pageSize, (currentPage - 1) * pageSize);
    return context.json({
      items,
      page: currentPage,
      page_size: pageSize,
      total,
      total_pages: Math.max(1, Math.ceil(total / pageSize)),
    });
  });

  app.post("/api/v1/notifications/refresh", (context) => {
    const user = requireAnyRole(database, context.req.header("Cookie"), [
      "admin",
      "asset_manager",
    ]);
    const today = dueDate(0);
    const tomorrow = dueDate(1);
    const reservations = database
      .prepare(
        "SELECT id, requester_user_id, ends_at, destination FROM reservations WHERE status IN ('reserved', 'checked_out', 'overdue') AND substr(ends_at, 1, 10) IN (?, ?)",
      )
      .all(today, tomorrow) as Array<Record<string, unknown>>;
    const insert = database.prepare(
      "INSERT OR IGNORE INTO notifications (tenant_id,user_id,notification_type,target_type,target_id,notification_date,message) VALUES (1,?,?,?,?,?,?)",
    );
    let created = 0;
    for (const reservation of reservations) {
      const date = String(reservation.ends_at).slice(0, 10);
      const type =
        date === today ? "reservation_return_today" : "reservation_return";
      const result = insert.run(
        Number(reservation.requester_user_id),
        type,
        "reservation",
        Number(reservation.id),
        today,
        date === today
          ? `本日が${String(reservation.destination)}の返却期限です。`
          : `明日は${String(reservation.destination)}の返却予定日です。`,
      );
      created += Number(result.changes);
    }
    return context.json({ created, refreshed_by_user_id: user.id });
  });

  app.post("/api/v1/notifications/:notificationId/read", (context) => {
    const user = requireUser(database, context.req.header("Cookie"));
    const id = positiveId(context.req.param("notificationId"), "通知ID");
    const result = database
      .prepare(
        "UPDATE notifications SET read_at = COALESCE(read_at, ?) WHERE id = ? AND user_id = ?",
      )
      .run(new Date().toISOString(), id, user.id);
    if (
      result.changes === 0 &&
      !database
        .prepare("SELECT 1 FROM notifications WHERE id = ? AND user_id = ?")
        .get(id, user.id)
    )
      throw new ApiError(
        404,
        "NOTIFICATION_NOT_FOUND",
        "通知が見つかりません。",
      );
    return context.json({ id, read: true });
  });

  app.get("/api/v1/search", (context) => {
    requireUser(database, context.req.header("Cookie"));
    const query = (context.req.query("q") ?? "").trim();
    if (query.length < 2 || query.length > 100)
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "検索語は2〜100文字で指定してください。",
      );
    const needle = `%${query.replaceAll("%", "\\%").replaceAll("_", "\\_")}%`;
    const assets = database
      .prepare(
        "SELECT a.id, a.asset_code, a.name, a.manufacturer, a.model_number, a.status, l.name AS location_name FROM assets a LEFT JOIN locations l ON l.id = a.location_id WHERE a.archived_at IS NULL AND (a.asset_code LIKE ? ESCAPE '\\' OR a.name LIKE ? ESCAPE '\\' OR a.manufacturer LIKE ? ESCAPE '\\' OR a.model_number LIKE ? ESCAPE '\\' OR a.serial_number LIKE ? ESCAPE '\\') ORDER BY a.asset_code LIMIT 30",
      )
      .all(needle, needle, needle, needle, needle);
    const projects = database
      .prepare(
        "SELECT id, project_code, name, shooting_location, starts_at, ends_at FROM projects WHERE project_code LIKE ? ESCAPE '\\' OR name LIKE ? ESCAPE '\\' OR shooting_location LIKE ? ESCAPE '\\' ORDER BY starts_at DESC LIMIT 15",
      )
      .all(needle, needle, needle);
    const locations = database
      .prepare(
        "SELECT id, location_code, name, location_type FROM locations WHERE archived_at IS NULL AND (location_code LIKE ? ESCAPE '\\' OR name LIKE ? ESCAPE '\\') ORDER BY location_code LIMIT 15",
      )
      .all(needle, needle);
    return context.json({ query, assets, projects, locations });
  });

  app.get("/api/v1/reports/assets.csv", (context) => {
    requireAnyRole(database, context.req.header("Cookie"), [
      "admin",
      "asset_manager",
      "auditor",
    ]);
    const rows = database
      .prepare(
        "SELECT a.asset_code AS '機材ID', a.name AS '名称', a.manufacturer AS 'メーカー', a.model_number AS '型番', a.serial_number AS '製造番号', a.status AS '状態', l.name AS '現在地', a.purchase_amount AS '購入額', a.warranty_expires_on AS '保証期限', a.insurance_expires_on AS '保険期限', a.next_inspection_on AS '次回点検日' FROM assets a LEFT JOIN locations l ON l.id = a.location_id WHERE a.archived_at IS NULL ORDER BY a.asset_code",
      )
      .all() as Array<Record<string, unknown>>;
    const headers = [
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
    ];
    return csvResponse(context, "cinegu-assets.csv", headers, rows);
  });

  app.get("/api/v1/reports/budgets", (context) => {
    requireAnyRole(database, context.req.header("Cookie"), [
      "admin",
      "purchaser_approver",
      "auditor",
    ]);
    return context.json({ items: reportRows(database).budgets });
  });
  app.get("/api/v1/reports/maintenance-costs", (context) => {
    requireAnyRole(database, context.req.header("Cookie"), [
      "admin",
      "asset_manager",
      "auditor",
    ]);
    return context.json({ items: reportRows(database).maintenance });
  });
  app.get("/api/v1/reports/stocktakes", (context) => {
    requireAnyRole(database, context.req.header("Cookie"), [
      "admin",
      "asset_manager",
      "auditor",
    ]);
    return context.json({ items: reportRows(database).stocktakes });
  });
  app.get("/api/v1/reports/budgets.csv", (context) => {
    requireAnyRole(database, context.req.header("Cookie"), [
      "admin",
      "purchaser_approver",
      "auditor",
    ]);
    const rows = reportRows(database).budgets as Array<Record<string, unknown>>;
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
      rows,
    );
  });
  app.get("/api/v1/reports/maintenance-costs.csv", (context) => {
    requireAnyRole(database, context.req.header("Cookie"), [
      "admin",
      "asset_manager",
      "auditor",
    ]);
    const rows = reportRows(database).maintenance as Array<
      Record<string, unknown>
    >;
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
      rows,
    );
  });
  app.get("/api/v1/reports/stocktakes.csv", (context) => {
    requireAnyRole(database, context.req.header("Cookie"), [
      "admin",
      "asset_manager",
      "auditor",
    ]);
    const rows = reportRows(database).stocktakes as Array<
      Record<string, unknown>
    >;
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
      rows,
    );
  });

  app.get("/api/v1/reports/audit-logs", (context) => {
    requireAnyRole(database, context.req.header("Cookie"), [
      "admin",
      "auditor",
    ]);
    const currentPage = page(context.req.query("page"));
    const pageSize = 50;
    const actorUserId = context.req.query("actor_user_id");
    const action = context.req.query("action")?.trim() ?? "";
    const from = context.req.query("from")?.trim() ?? "";
    const to = context.req.query("to")?.trim() ?? "";
    if (actorUserId && (!/^\d+$/.test(actorUserId) || Number(actorUserId) < 1))
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "実行ユーザーが正しくありません。",
      );
    if (action.length > 100)
      throw new ApiError(400, "VALIDATION_ERROR", "操作名が正しくありません。");
    if (
      (from && Number.isNaN(Date.parse(from))) ||
      (to && Number.isNaN(Date.parse(to))) ||
      (from && to && from > to)
    )
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "日時範囲が正しくありません。",
      );
    const where: string[] = [];
    const params: Array<string | number> = [];
    if (actorUserId) {
      where.push("al.actor_user_id = ?");
      params.push(Number(actorUserId));
    }
    if (action) {
      where.push("al.action = ?");
      params.push(action);
    }
    if (from) {
      where.push("al.created_at >= ?");
      params.push(from);
    }
    if (to) {
      where.push("al.created_at <= ?");
      params.push(to);
    }
    const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const total = count(
      database,
      `SELECT COUNT(*) AS count FROM audit_logs al ${clause}`,
      ...params,
    );
    const items = database
      .prepare(
        `SELECT al.id, al.actor_user_id, al.action, al.target_type, al.target_id, al.reason, al.created_at, u.display_name AS actor_name FROM audit_logs al LEFT JOIN users u ON u.id = al.actor_user_id ${clause} ORDER BY al.id DESC LIMIT ? OFFSET ?`,
      )
      .all(...params, pageSize, (currentPage - 1) * pageSize);
    return context.json({
      items,
      page: currentPage,
      page_size: pageSize,
      total,
      total_pages: Math.max(1, Math.ceil(total / pageSize)),
    });
  });
};
