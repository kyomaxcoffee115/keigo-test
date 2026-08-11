import type { Hono } from "hono";

import { ApiError } from "./errors.js";
import {
  randomWorkerHex,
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
const text = (body: Record<string, unknown>, key: string, max: number) => {
  const value = typeof body[key] === "string" ? body[key].trim() : "";
  if (!value || value.length > max)
    throw new ApiError(400, "VALIDATION_ERROR", `${key}を入力してください。`);
  return value;
};
const optional = (body: Record<string, unknown>, key: string, max: number) => {
  if (body[key] === undefined || body[key] === null) return "";
  const value = typeof body[key] === "string" ? body[key].trim() : "";
  if (value.length > max)
    throw new ApiError(400, "VALIDATION_ERROR", `${key}が正しくありません。`);
  return value;
};
const id = (value: unknown, label: string) => {
  const result = Number(value);
  if (!Number.isSafeInteger(result) || result < 1)
    throw new ApiError(400, "VALIDATION_ERROR", `${label}が正しくありません。`);
  return result;
};
const money = (value: unknown, label: string) => {
  const result = Number(value);
  if (!Number.isSafeInteger(result) || result < 0)
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      `${label}は円単位の整数で指定してください。`,
    );
  return result;
};
const keyFor = (value: string | undefined) => {
  if (!value || value.length < 16 || value.length > 128)
    throw new ApiError(
      400,
      "IDEMPOTENCY_REQUIRED",
      "16〜128文字のIdempotency-Keyを指定してください。",
    );
  return value;
};
const priorFor = async (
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
      "同じIdempotency-Keyが別の操作に使われています。",
    );
  return { status: row.response_status, body: JSON.parse(row.response_body) };
};
const budgetSummary = (
  database: D1Database,
  tenantId: number,
  budgetId: number,
) =>
  database
    .prepare(
      `SELECT b.id, b.amount,
  b.amount - COALESCE(SUM(CASE WHEN bl.entry_type = 'reserve' THEN bl.amount WHEN bl.entry_type = 'release' THEN -bl.amount ELSE 0 END), 0)
  - COALESCE(SUM(CASE WHEN bl.entry_type = 'spend' THEN bl.amount ELSE 0 END), 0) AS remaining_amount
  FROM budgets b LEFT JOIN budget_ledger bl ON bl.budget_id = b.id AND bl.tenant_id=b.tenant_id WHERE b.id = ? AND b.tenant_id=? GROUP BY b.id`,
    )
    .bind(budgetId, tenantId)
    .first<{ id: number; amount: number; remaining_amount: number }>();
const classify = async (
  database: D1Database,
  tenantId: number,
  name: string,
  manufacturer: string,
  model: string,
) => {
  const rules = await database
    .prepare(
      "SELECT category_id, field_name, pattern, match_type FROM classification_rules WHERE tenant_id=? AND is_active = 1 ORDER BY priority, id",
    )
    .bind(tenantId)
    .all<Record<string, unknown>>();
  for (const rule of rules.results ?? []) {
    const target =
      rule.field_name === "name"
        ? name
        : rule.field_name === "manufacturer"
          ? manufacturer
          : model;
    try {
      if (
        rule.match_type === "regex"
          ? new RegExp(String(rule.pattern), "i").test(target)
          : target.toLowerCase().includes(String(rule.pattern).toLowerCase())
      )
        return Number(rule.category_id);
    } catch {
      // 不正な既存ルールは無視する。
    }
  }
  return null;
};

export const registerWorkerProcurementRoutes = (
  app: Hono<{ Bindings: WorkerBindings }>,
) => {
  app.get("/api/v1/departments", async (context) => {
    const user = await requireWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    const items = await context.env.DB.prepare(
      "SELECT id, department_code, name, unit_type, parent_id, version FROM departments WHERE tenant_id=? AND archived_at IS NULL ORDER BY department_code, name",
    )
      .bind(user.tenant.id)
      .all();
    return context.json(items.results ?? []);
  });
  app.post("/api/v1/departments", async (context) => {
    const user = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "organization.manage",
    );
    const body = await bodyFor(context.req.raw);
    const name = text(body, "name", 100);
    const code = text(body, "department_code", 30).toUpperCase();
    const unitType = text(body, "unit_type", 20);
    if (!/^[A-Z0-9_-]+$/.test(code))
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "組織コードは英大文字・数字・ハイフン・アンダースコアで指定してください。",
      );
    if (!["division", "department", "team"].includes(unitType))
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "組織種別が正しくありません。",
      );
    const parentId =
      body.parent_id === null || body.parent_id === undefined
        ? null
        : id(body.parent_id, "上位組織ID");
    if (
      parentId &&
      !(await context.env.DB.prepare(
        "SELECT 1 FROM departments WHERE id = ? AND tenant_id=? AND archived_at IS NULL",
      )
        .bind(parentId, user.tenant.id)
        .first())
    )
      throw new ApiError(
        404,
        "DEPARTMENT_NOT_FOUND",
        "上位組織が見つかりません。",
      );
    try {
      const created = await context.env.DB.prepare(
        "INSERT INTO departments (tenant_id, department_code, name, unit_type, parent_id) VALUES (?, ?, ?, ?, ?) RETURNING id, department_code, name, unit_type, parent_id, version",
      )
        .bind(user.tenant.id, code, name, unitType, parentId)
        .first<Record<string, unknown>>();
      if (!created) throw new Error();
      await workerAudit(
        context.env.DB,
        user.id,
        "create_department",
        "department",
        Number(created.id),
      ).run();
      return context.json(created, 201);
    } catch {
      throw new ApiError(
        409,
        "DEPARTMENT_CODE_EXISTS",
        "同じ組織コードがすでに使用されています。",
      );
    }
  });
  app.get("/api/v1/suppliers", async (context) => {
    const user = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "procurement.view",
    );
    const items = await context.env.DB.prepare(
      "SELECT id, name, contact_name, contact_details, address, is_active, notes FROM suppliers WHERE tenant_id=? AND archived_at IS NULL ORDER BY name",
    )
      .bind(user.tenant.id)
      .all();
    return context.json({ items: items.results ?? [] });
  });
  app.post("/api/v1/suppliers", async (context) => {
    const user = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "procurement.manage",
    );
    const body = await bodyFor(context.req.raw);
    const name = text(body, "name", 150);
    try {
      const created = await context.env.DB.prepare(
        "INSERT INTO suppliers (tenant_id, name, contact_name, contact_details, address, notes) VALUES (?, ?, ?, ?, ?, ?) RETURNING id, name, contact_name, contact_details, address, is_active, notes",
      )
        .bind(
          user.tenant.id,
          name,
          optional(body, "contact_name", 100),
          optional(body, "contact_details", 500),
          optional(body, "address", 500),
          optional(body, "notes", 2000),
        )
        .first<Record<string, unknown>>();
      if (!created) throw new Error();
      await workerAudit(
        context.env.DB,
        user.id,
        "create_supplier",
        "supplier",
        Number(created.id),
      ).run();
      return context.json(created, 201);
    } catch {
      throw new ApiError(
        409,
        "SUPPLIER_EXISTS",
        "同じ名前の仕入先がすでに登録されています。",
      );
    }
  });
  app.get("/api/v1/budgets", async (context) => {
    const user = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "budgets.view",
    );
    const items = await context.env.DB.prepare(
      `SELECT b.id, b.fiscal_year, b.department_id, d.name AS department_name, b.project_id, b.name, b.amount, b.starts_on, b.ends_on, b.version, b.comparison_group, b.cost_category, b.parameters_json,
      COALESCE(SUM(CASE WHEN bl.entry_type = 'reserve' THEN bl.amount WHEN bl.entry_type = 'release' THEN -bl.amount ELSE 0 END), 0) AS reserved_amount,
      COALESCE(SUM(CASE WHEN bl.entry_type = 'spend' THEN bl.amount ELSE 0 END), 0) AS spent_amount,
      b.amount - COALESCE(SUM(CASE WHEN bl.entry_type = 'reserve' THEN bl.amount WHEN bl.entry_type = 'release' THEN -bl.amount ELSE 0 END), 0) - COALESCE(SUM(CASE WHEN bl.entry_type = 'spend' THEN bl.amount ELSE 0 END), 0) AS remaining_amount
      FROM budgets b LEFT JOIN departments d ON d.id = b.department_id AND d.tenant_id=b.tenant_id LEFT JOIN budget_ledger bl ON bl.budget_id = b.id AND bl.tenant_id=b.tenant_id WHERE b.tenant_id=? GROUP BY b.id ORDER BY b.fiscal_year DESC, b.id DESC`,
    )
      .bind(user.tenant.id)
      .all();
    const rows = items.results ?? [];
    return context.json({
      items: rows,
      page: 1,
      page_size: rows.length,
      total: rows.length,
      total_pages: 1,
    });
  });
  app.post("/api/v1/budgets", async (context) => {
    const user = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "budgets.manage",
    );
    const body = await bodyFor(context.req.raw);
    const departmentId = id(body.department_id, "部門ID");
    const department = await context.env.DB.prepare(
      "SELECT 1 FROM departments WHERE id = ? AND tenant_id=? AND archived_at IS NULL",
    )
      .bind(departmentId, user.tenant.id)
      .first();
    if (!department)
      throw new ApiError(404, "DEPARTMENT_NOT_FOUND", "部門が見つかりません。");
    const fiscalYear = id(body.fiscal_year, "年度");
    const amount = money(body.amount, "予算額");
    const name = text(body, "name", 100);
    const startsOn = text(body, "starts_on", 10);
    const endsOn = text(body, "ends_on", 10);
    if (startsOn > endsOn)
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "予算期間が正しくありません。",
      );
    const parameters = body.parameters === undefined ? {} : body.parameters;
    if (
      !parameters ||
      typeof parameters !== "object" ||
      Array.isArray(parameters)
    )
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "予算パラメータが正しくありません。",
      );
    const created = await context.env.DB.prepare(
      "INSERT INTO budgets (tenant_id, fiscal_year, department_id, name, amount, starts_on, ends_on, comparison_group, cost_category, parameters_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id",
    )
      .bind(
        user.tenant.id,
        fiscalYear,
        departmentId,
        name,
        amount,
        startsOn,
        endsOn,
        optional(body, "comparison_group", 60),
        optional(body, "cost_category", 60),
        JSON.stringify(parameters),
      )
      .first<{ id: number }>();
    if (!created)
      throw new ApiError(
        500,
        "BUDGET_CREATE_FAILED",
        "予算を作成できませんでした。",
      );
    await workerAudit(
      context.env.DB,
      user.id,
      "create_budget",
      "budget",
      created.id,
    ).run();
    return context.json(
      {
        id: created.id,
        fiscal_year: fiscalYear,
        department_id: departmentId,
        name,
        amount,
        starts_on: startsOn,
        ends_on: endsOn,
        version: 1,
      },
      201,
    );
  });

  app.get("/api/v1/purchase-requests", async (context) => {
    const user = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "procurement.view",
    );
    const rows = await context.env.DB.prepare(
      `SELECT pr.id, pr.requester_user_id, u.display_name AS requester_name, pr.budget_id, b.name AS budget_name, pr.purpose, pr.supplier_id, s.name AS supplier_name, pr.estimated_amount, pr.desired_date, pr.status, pr.version, pr.created_at
      FROM purchase_requests pr JOIN users u ON u.id = pr.requester_user_id AND u.tenant_id=pr.tenant_id JOIN budgets b ON b.id = pr.budget_id AND b.tenant_id=pr.tenant_id LEFT JOIN suppliers s ON s.id = pr.supplier_id AND s.tenant_id=pr.tenant_id WHERE pr.tenant_id=? ORDER BY pr.id DESC LIMIT 200`,
    )
      .bind(user.tenant.id)
      .all<Record<string, unknown>>();
    const items = await Promise.all(
      (rows.results ?? []).map(async (request) => ({
        ...request,
        planned_assets:
          (
            await context.env.DB.prepare(
              "SELECT id, name, manufacturer, model_number, estimated_amount, receipt_status FROM planned_assets WHERE purchase_request_id = ? AND tenant_id=? ORDER BY id",
            )
              .bind(Number(request.id), user.tenant.id)
              .all()
          ).results ?? [],
      })),
    );
    return context.json({
      items,
      page: 1,
      page_size: items.length,
      total: items.length,
      total_pages: 1,
    });
  });

  app.post("/api/v1/purchase-requests", async (context) => {
    const user = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "procurement.manage",
    );
    const body = await bodyFor(context.req.raw);
    const budgetId = id(body.budget_id, "予算ID");
    if (!(await budgetSummary(context.env.DB, user.tenant.id, budgetId)))
      throw new ApiError(404, "BUDGET_NOT_FOUND", "予算が見つかりません。");
    const supplierId =
      body.supplier_id === null || body.supplier_id === undefined
        ? null
        : id(body.supplier_id, "仕入先ID");
    if (
      !Array.isArray(body.planned_assets) ||
      !body.planned_assets.length ||
      body.planned_assets.length > 100
    )
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "導入予定個体を1〜100件指定してください。",
      );
    const planned = body.planned_assets.map((value) => {
      if (!value || typeof value !== "object" || Array.isArray(value))
        throw new ApiError(
          400,
          "VALIDATION_ERROR",
          "導入予定個体が正しくありません。",
        );
      const row = value as Record<string, unknown>;
      return {
        name: text(row, "name", 100),
        manufacturer: text(row, "manufacturer", 100),
        model_number: text(row, "model_number", 100),
        estimated_amount: money(row.estimated_amount, "個体見積額"),
      };
    });
    const estimated = planned.reduce(
      (sum, item) => sum + item.estimated_amount,
      0,
    );
    const token = crypto.randomUUID();
    const statements: D1PreparedStatement[] = [
      context.env.DB.prepare(
        "INSERT INTO purchase_requests (tenant_id,requester_user_id, budget_id, purpose, supplier_id, estimated_amount, desired_date, status, request_token) VALUES (?, ?, ?, ?, ?, ?, ?, 'submitted', ?)",
      ).bind(
        user.tenant.id,
        user.id,
        budgetId,
        text(body, "purpose", 1000),
        supplierId,
        estimated,
        optional(body, "desired_date", 10) || null,
        token,
      ),
    ];
    for (const item of planned)
      statements.push(
        context.env.DB.prepare(
          "INSERT INTO planned_assets (tenant_id,purchase_request_id, name, manufacturer, model_number, estimated_amount) SELECT ?,id, ?, ?, ?, ? FROM purchase_requests WHERE request_token = ? AND tenant_id=?",
        ).bind(
          user.tenant.id,
          item.name,
          item.manufacturer,
          item.model_number,
          item.estimated_amount,
          token,
          user.tenant.id,
        ),
      );
    statements.push(
      workerAudit(
        context.env.DB,
        user.id,
        "submit_purchase_request",
        "purchase_request",
        token,
      ),
    );
    await context.env.DB.batch(statements);
    const created = await context.env.DB.prepare(
      "SELECT id FROM purchase_requests WHERE request_token = ? AND tenant_id=?",
    )
      .bind(token, user.tenant.id)
      .first<{ id: number }>();
    if (!created)
      throw new ApiError(
        500,
        "PURCHASE_REQUEST_CREATE_FAILED",
        "導入申請を作成できませんでした。",
      );
    return context.json(
      {
        id: created.id,
        status: "submitted",
        estimated_amount: estimated,
        planned_assets: planned,
      },
      201,
    );
  });

  app.post("/api/v1/purchase-requests/:requestId/decision", async (context) => {
    const user = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "procurement.approve",
    );
    const body = await bodyFor(context.req.raw);
    const key = keyFor(context.req.header("Idempotency-Key"));
    const previous = await priorFor(context.env.DB, user.tenant.id, key, body);
    if (previous) return context.json(previous.body);
    const requestId = id(context.req.param("requestId"), "導入申請ID");
    const request = await context.env.DB.prepare(
      "SELECT budget_id, status FROM purchase_requests WHERE id = ? AND tenant_id=?",
    )
      .bind(requestId, user.tenant.id)
      .first<{ budget_id: number; status: string }>();
    if (!request)
      throw new ApiError(
        404,
        "PURCHASE_REQUEST_NOT_FOUND",
        "導入申請が見つかりません。",
      );
    if (request.status !== "submitted")
      throw new ApiError(
        409,
        "INVALID_REQUEST_STATE",
        "申請中の導入申請だけ決定できます。",
      );
    const decision = text(body, "decision", 20);
    if (!["approved", "rejected"].includes(decision))
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "決定内容が正しくありません。",
      );
    const reason = text(body, "reason", 500);
    const approvedAmount =
      decision === "approved" ? money(body.approved_amount, "承認額") : null;
    const budget = await budgetSummary(
      context.env.DB,
      user.tenant.id,
      request.budget_id,
    );
    if (
      approvedAmount !== null &&
      approvedAmount > Number(budget?.remaining_amount ?? 0)
    )
      throw new ApiError(
        409,
        "BUDGET_EXCEEDED",
        "予算残額を超えるため承認できません。",
      );
    const status = decision === "approved" ? "approved" : "rejected";
    const response = { id: requestId, status, approved_amount: approvedAmount };
    const statements: D1PreparedStatement[] = [
      context.env.DB.prepare(
        "INSERT INTO approvals (tenant_id,purchase_request_id, approver_user_id, decision, approved_amount, reason) VALUES (?, ?, ?, ?, ?, ?)",
      ).bind(
        user.tenant.id,
        requestId,
        user.id,
        decision,
        approvedAmount,
        reason,
      ),
      context.env.DB.prepare(
        "UPDATE purchase_requests SET status = ?, version = version + 1 WHERE id = ? AND tenant_id=? AND status = 'submitted'",
      ).bind(status, requestId, user.tenant.id),
    ];
    if (approvedAmount !== null && approvedAmount > 0)
      statements.push(
        context.env.DB.prepare(
          "INSERT INTO budget_ledger (tenant_id,budget_id, entry_type, amount, reference_type, reference_id, actor_user_id, reason) VALUES (?,?,'reserve', ?, 'purchase_request', ?, ?, ?)",
        ).bind(
          user.tenant.id,
          request.budget_id,
          approvedAmount,
          requestId,
          user.id,
          reason,
        ),
      );
    statements.push(
      workerAudit(
        context.env.DB,
        user.id,
        "decide_purchase_request",
        "purchase_request",
        requestId,
        reason,
      ),
      context.env.DB.prepare(
        "INSERT INTO idempotency_records (tenant_id,idempotency_key, user_id, request_hash, response_status, response_body) VALUES (?, ?, ?, ?, 200, ?)",
      ).bind(
        user.tenant.id,
        key,
        user.id,
        JSON.stringify(body),
        JSON.stringify(response),
      ),
    );
    await context.env.DB.batch(statements);
    return context.json(response);
  });

  app.get("/api/v1/purchase-orders", async (context) => {
    const user = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "procurement.view",
    );
    const rows = await context.env.DB.prepare(
      "SELECT po.id, po.purchase_request_id, po.supplier_id, s.name AS supplier_name, po.status, po.ordered_at, po.expected_at, po.tax_amount, po.ordered_amount, po.notes, po.version FROM purchase_orders po JOIN suppliers s ON s.id = po.supplier_id AND s.tenant_id=po.tenant_id WHERE po.tenant_id=? ORDER BY po.id DESC LIMIT 200",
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

  app.post("/api/v1/purchase-orders", async (context) => {
    const user = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "procurement.manage",
    );
    const body = await bodyFor(context.req.raw);
    const requestId = id(body.purchase_request_id, "導入申請ID");
    const request = await context.env.DB.prepare(
      "SELECT status, supplier_id FROM purchase_requests WHERE id = ? AND tenant_id=?",
    )
      .bind(requestId, user.tenant.id)
      .first<{ status: string; supplier_id: number | null }>();
    if (!request)
      throw new ApiError(
        404,
        "PURCHASE_REQUEST_NOT_FOUND",
        "導入申請が見つかりません。",
      );
    if (request.status !== "approved")
      throw new ApiError(
        409,
        "INVALID_REQUEST_STATE",
        "承認済み申請だけ発注できます。",
      );
    if (
      await context.env.DB.prepare(
        "SELECT 1 FROM purchase_orders WHERE purchase_request_id = ? AND tenant_id=? AND status <> 'cancelled'",
      )
        .bind(requestId, user.tenant.id)
        .first()
    )
      throw new ApiError(
        409,
        "ORDER_ALREADY_EXISTS",
        "この申請には有効な発注があります。",
      );
    const supplierId = id(body.supplier_id ?? request.supplier_id, "仕入先ID");
    const orderedAmount = money(body.ordered_amount, "発注額");
    const taxAmount = money(body.tax_amount ?? 0, "税額");
    const approved = await context.env.DB.prepare(
      "SELECT approved_amount FROM approvals WHERE purchase_request_id = ? AND tenant_id=? AND decision = 'approved' ORDER BY id DESC LIMIT 1",
    )
      .bind(requestId, user.tenant.id)
      .first<{ approved_amount: number }>();
    if (!approved || orderedAmount > approved.approved_amount)
      throw new ApiError(
        409,
        "REAPPROVAL_REQUIRED",
        "承認額を超える発注には再承認が必要です。",
      );
    const created = await context.env.DB.prepare(
      "INSERT INTO purchase_orders (tenant_id,purchase_request_id, supplier_id, status, ordered_at, expected_at, tax_amount, ordered_amount, notes) SELECT ?,?,?, 'ordered', ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM suppliers WHERE id=? AND tenant_id=?) RETURNING id",
    )
      .bind(
        user.tenant.id,
        requestId,
        supplierId,
        new Date().toISOString(),
        optional(body, "expected_at", 40) || null,
        taxAmount,
        orderedAmount,
        optional(body, "notes", 2000),
        supplierId,
        user.tenant.id,
      )
      .first<{ id: number }>();
    if (!created)
      throw new ApiError(
        500,
        "ORDER_CREATE_FAILED",
        "発注を作成できませんでした。",
      );
    await workerAudit(
      context.env.DB,
      user.id,
      "create_purchase_order",
      "purchase_order",
      created.id,
    ).run();
    return context.json(
      { id: created.id, status: "ordered", ordered_amount: orderedAmount },
      201,
    );
  });

  app.post("/api/v1/receipts", async (context) => {
    const user = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "procurement.manage",
    );
    const body = await bodyFor(context.req.raw);
    const key = keyFor(context.req.header("Idempotency-Key"));
    const requestHash = JSON.stringify(body);
    const previous = await priorFor(context.env.DB, user.tenant.id, key, body);
    if (previous) return context.json(previous.body, 201);
    const recovered = await context.env.DB.prepare(
      "SELECT r.id AS receipt_id, r.purchase_order_id, r.planned_asset_id, r.inspection_result, r.asset_id, a.asset_code, po.status AS order_status, r.request_hash FROM receipts r LEFT JOIN assets a ON a.id = r.asset_id AND a.tenant_id=r.tenant_id JOIN purchase_orders po ON po.id = r.purchase_order_id AND po.tenant_id=r.tenant_id WHERE r.request_token = ? AND r.tenant_id=?",
    )
      .bind(key, user.tenant.id)
      .first<Record<string, unknown>>();
    if (recovered) {
      if (recovered.request_hash !== requestHash)
        throw new ApiError(
          409,
          "IDEMPOTENCY_CONFLICT",
          "同じIdempotency-Keyが別の操作に使われています。",
        );
      return context.json(recovered, 201);
    }
    const orderId = id(body.purchase_order_id, "発注ID");
    const plannedId = id(body.planned_asset_id, "予定個体ID");
    const row = await context.env.DB.prepare(
      `SELECT po.purchase_request_id, po.status AS order_status, pr.budget_id, pa.name, pa.manufacturer, pa.model_number, pa.receipt_status,
      (SELECT approved_amount FROM approvals WHERE purchase_request_id = pr.id AND tenant_id=pr.tenant_id AND decision = 'approved' ORDER BY id DESC LIMIT 1) AS approved_amount
      FROM purchase_orders po JOIN purchase_requests pr ON pr.id = po.purchase_request_id AND pr.tenant_id=po.tenant_id JOIN planned_assets pa ON pa.purchase_request_id = pr.id AND pa.tenant_id=po.tenant_id WHERE po.id = ? AND pa.id = ? AND po.tenant_id=?`,
    )
      .bind(orderId, plannedId, user.tenant.id)
      .first<Record<string, unknown>>();
    if (!row)
      throw new ApiError(
        404,
        "PLANNED_ASSET_NOT_FOUND",
        "発注に含まれる予定個体が見つかりません。",
      );
    if (
      !["ordered", "partially_received"].includes(String(row.order_status)) ||
      row.receipt_status !== "pending"
    )
      throw new ApiError(
        409,
        "INVALID_RECEIPT_STATE",
        "この予定個体は入荷処理できません。",
      );
    const inspection = text(body, "inspection_result", 20);
    if (!["passed", "failed"].includes(inspection))
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "検品結果が正しくありません。",
      );
    const actual = money(body.actual_amount, "実購入額");
    const spent = await context.env.DB.prepare(
      "SELECT COALESCE(SUM(actual_amount), 0) AS amount FROM receipts WHERE purchase_order_id = ? AND tenant_id=? AND inspection_result = 'passed'",
    )
      .bind(orderId, user.tenant.id)
      .first<{ amount: number }>();
    if (
      inspection === "passed" &&
      Number(spent?.amount ?? 0) + actual > Number(row.approved_amount)
    )
      throw new ApiError(
        409,
        "REAPPROVAL_REQUIRED",
        "実購入額が承認額を超えるため再承認が必要です。",
      );
    const locationId =
      inspection === "passed" ? id(body.location_id, "初期場所ID") : null;
    if (
      locationId &&
      !(await context.env.DB.prepare(
        "SELECT 1 FROM locations WHERE id = ? AND tenant_id=? AND is_active = 1 AND archived_at IS NULL",
      )
        .bind(locationId, user.tenant.id)
        .first())
    )
      throw new ApiError(
        404,
        "LOCATION_NOT_FOUND",
        "初期場所が見つかりません。",
      );
    const now = new Date().toISOString();
    const token = key;
    const serial = optional(body, "serial_number", 100) || null;
    const notes = optional(body, "notes", 2000);
    const categoryId =
      inspection === "passed"
        ? await classify(
            context.env.DB,
            user.tenant.id,
            String(row.name),
            String(row.manufacturer),
            String(row.model_number),
          )
        : null;
    const nextAssetCode =
      inspection === "passed"
        ? await context.env.DB.prepare(
            "SELECT COALESCE(MAX(CAST(substr(asset_code,4) AS INTEGER)),0)+1 AS value FROM assets WHERE tenant_id=? AND asset_code GLOB 'CG-[0-9]*'",
          )
            .bind(user.tenant.id)
            .first<{ value: number }>()
        : null;
    const assetCode = `CG-${String(Number(nextAssetCode?.value ?? 1)).padStart(6, "0")}`;
    const statements: D1PreparedStatement[] = [];
    if (inspection === "passed")
      statements.push(
        context.env.DB.prepare(
          "INSERT INTO assets (tenant_id,asset_code,name,short_name,manufacturer,model_number,serial_number,category_id,category_source,status,location_id,acquired_on,purchase_amount,warranty_expires_on,notes,acquisition_token,qr_token) VALUES (?,?,?,?,?,?,?,?,?,'available',?,?,?,?,?,?,?)",
        ).bind(
          user.tenant.id,
          assetCode,
          String(row.name),
          String(row.name).slice(0, 40),
          String(row.manufacturer),
          String(row.model_number),
          serial,
          categoryId,
          categoryId ? "rule" : "unclassified",
          locationId,
          optional(body, "acquired_on", 10) || now.slice(0, 10),
          actual,
          optional(body, "warranty_expires_on", 10) || null,
          notes,
          token,
          randomWorkerHex(16),
        ),
        context.env.DB.prepare(
          "INSERT INTO asset_movements (tenant_id,asset_id, movement_type, to_location_id, reason, actor_user_id) SELECT tenant_id,id, 'correction', ?, '入荷・検品による初期登録', ? FROM assets WHERE acquisition_token = ? AND tenant_id=?",
        ).bind(locationId, user.id, token, user.tenant.id),
      );
    statements.push(
      context.env.DB.prepare(
        "INSERT INTO receipts (tenant_id,purchase_order_id, planned_asset_id, asset_id, serial_number, actual_amount, inspection_result, received_by_user_id, received_at, notes, request_token, request_hash) VALUES (?, ?, ?, (SELECT id FROM assets WHERE acquisition_token = ? AND tenant_id=?), ?, ?, ?, ?, ?, ?, ?, ?)",
      ).bind(
        user.tenant.id,
        orderId,
        plannedId,
        token,
        user.tenant.id,
        serial,
        actual,
        inspection,
        user.id,
        now,
        notes,
        token,
        requestHash,
      ),
      context.env.DB.prepare(
        "UPDATE planned_assets SET receipt_status = ? WHERE id = ? AND tenant_id=? AND receipt_status = 'pending'",
      ).bind(
        inspection === "passed" ? "received" : "rejected",
        plannedId,
        user.tenant.id,
      ),
      context.env.DB.prepare(
        "UPDATE purchase_orders SET status = CASE WHEN EXISTS (SELECT 1 FROM planned_assets WHERE purchase_request_id = ? AND tenant_id=? AND receipt_status = 'pending') THEN 'partially_received' ELSE 'received' END, version = version + 1 WHERE id = ? AND tenant_id=?",
      ).bind(
        Number(row.purchase_request_id),
        user.tenant.id,
        orderId,
        user.tenant.id,
      ),
    );
    if (inspection === "passed" && actual > 0)
      statements.push(
        context.env.DB.prepare(
          "INSERT INTO budget_ledger (tenant_id,budget_id, entry_type, amount, reference_type, reference_id, actor_user_id, reason) VALUES (?,?,'release', ?, 'receipt', ?, ?, '入荷実績への振替')",
        ).bind(
          user.tenant.id,
          Number(row.budget_id),
          actual,
          plannedId,
          user.id,
        ),
        context.env.DB.prepare(
          "INSERT INTO budget_ledger (tenant_id,budget_id, entry_type, amount, reference_type, reference_id, actor_user_id, reason) VALUES (?,?,'spend', ?, 'receipt', ?, ?, '検品合格・購入実績')",
        ).bind(
          user.tenant.id,
          Number(row.budget_id),
          actual,
          plannedId,
          user.id,
        ),
      );
    statements.push(
      workerAudit(
        context.env.DB,
        user.id,
        "receive_planned_asset",
        "purchase_order",
        orderId,
      ),
    );
    await context.env.DB.batch(statements);
    const result = await context.env.DB.prepare(
      "SELECT r.id AS receipt_id, r.purchase_order_id, r.planned_asset_id, r.inspection_result, r.asset_id, a.asset_code, po.status AS order_status FROM receipts r LEFT JOIN assets a ON a.id = r.asset_id AND a.tenant_id=r.tenant_id JOIN purchase_orders po ON po.id = r.purchase_order_id AND po.tenant_id=r.tenant_id WHERE r.request_token = ? AND r.tenant_id=?",
    )
      .bind(token, user.tenant.id)
      .first<Record<string, unknown>>();
    if (!result)
      throw new ApiError(
        500,
        "RECEIPT_CREATE_FAILED",
        "入荷を確定できませんでした。",
      );
    await context.env.DB.prepare(
      "INSERT INTO idempotency_records (tenant_id,idempotency_key, user_id, request_hash, response_status, response_body) VALUES (?, ?, ?, ?, 201, ?)",
    )
      .bind(user.tenant.id, key, user.id, requestHash, JSON.stringify(result))
      .run();
    return context.json(result, 201);
  });
};
