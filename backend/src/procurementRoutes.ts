import type { Hono } from "hono";

import {
  audit,
  requireAnyRole,
  requirePermission,
  requireUser,
} from "./auth.js";
import type { AppDatabase } from "./database.js";
import { ApiError, positiveId } from "./errors.js";

type Body = Record<string, unknown>;
const jsonBody = async (request: { json: () => Promise<unknown> }) => {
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
const text = (body: Body, key: string, max = 200) => {
  const value = body[key];
  if (typeof value !== "string" || !value.trim() || value.trim().length > max)
    throw new ApiError(400, "VALIDATION_ERROR", `${key}を入力してください。`);
  return value.trim();
};
const optionalText = (body: Body, key: string, max = 2000) => {
  const value = body[key];
  if (value === undefined || value === null) return "";
  if (typeof value !== "string" || value.trim().length > max)
    throw new ApiError(400, "VALIDATION_ERROR", `${key}が正しくありません。`);
  return value.trim();
};
const money = (value: unknown, key: string, allowZero = false) => {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < (allowZero ? 0 : 1))
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      `${key}は円単位の整数で指定してください。`,
    );
  return parsed;
};
const idempotencyKey = (value: string | undefined) => {
  if (!value || value.length < 16 || value.length > 128)
    throw new ApiError(
      400,
      "IDEMPOTENCY_REQUIRED",
      "16〜128文字のIdempotency-Keyを指定してください。",
    );
  return value;
};
const prior = (database: AppDatabase, key: string, body: Body) => {
  const row = database
    .prepare(
      "SELECT request_hash, response_body FROM idempotency_records WHERE idempotency_key = ?",
    )
    .get(key) as { request_hash: string; response_body: string } | undefined;
  if (!row) return undefined;
  if (row.request_hash !== JSON.stringify(body))
    throw new ApiError(
      409,
      "IDEMPOTENCY_CONFLICT",
      "同じIdempotency-Keyが別の操作に使われています。",
    );
  return JSON.parse(row.response_body) as Record<string, unknown>;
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

const budgetRow = (database: AppDatabase, id: number) =>
  database
    .prepare(
      `SELECT b.id, b.fiscal_year, b.department_id, d.name AS department_name, b.project_id, b.name, b.amount, b.starts_on, b.ends_on, b.version,
      b.comparison_group, b.cost_category, b.parameters_json,
  COALESCE(SUM(CASE WHEN bl.entry_type = 'reserve' THEN bl.amount WHEN bl.entry_type = 'release' THEN -bl.amount ELSE 0 END), 0) AS reserved_amount,
  COALESCE(SUM(CASE WHEN bl.entry_type = 'spend' THEN bl.amount ELSE 0 END), 0) AS spent_amount,
  b.amount - COALESCE(SUM(CASE WHEN bl.entry_type = 'reserve' THEN bl.amount WHEN bl.entry_type = 'release' THEN -bl.amount ELSE 0 END), 0) - COALESCE(SUM(CASE WHEN bl.entry_type = 'spend' THEN bl.amount ELSE 0 END), 0) AS remaining_amount
  FROM budgets b LEFT JOIN departments d ON d.id = b.department_id LEFT JOIN budget_ledger bl ON bl.budget_id = b.id WHERE b.id = ? GROUP BY b.id`,
    )
    .get(id) as Record<string, unknown> | undefined;

const classify = (
  database: AppDatabase,
  name: string,
  manufacturer: string,
  model: string,
) => {
  const rows = database
    .prepare(
      "SELECT category_id, field_name, pattern, match_type FROM classification_rules WHERE is_active = 1 ORDER BY priority, id",
    )
    .all() as Array<Record<string, unknown>>;
  for (const row of rows) {
    const target =
      row.field_name === "name"
        ? name
        : row.field_name === "manufacturer"
          ? manufacturer
          : model;
    try {
      if (
        row.match_type === "regex"
          ? new RegExp(String(row.pattern), "i").test(target)
          : target.toLowerCase().includes(String(row.pattern).toLowerCase())
      )
        return Number(row.category_id);
    } catch {
      continue;
    }
  }
  return null;
};

export const registerProcurementRoutes = (app: Hono, database: AppDatabase) => {
  app.get("/api/v1/departments", (context) => {
    requireUser(database, context.req.header("Cookie"));
    return context.json(
      database
        .prepare(
          "SELECT id, department_code, name, unit_type, parent_id, version FROM departments WHERE archived_at IS NULL ORDER BY department_code, name",
        )
        .all(),
    );
  });
  app.post("/api/v1/departments", async (context) => {
    const user = requireAnyRole(database, context.req.header("Cookie"), [
      "admin",
    ]);
    const body = await jsonBody(context.req);
    const name = text(body, "name", 100);
    const departmentCode = text(body, "department_code", 30).toUpperCase();
    const unitType = text(body, "unit_type", 20);
    if (!/^[A-Z0-9_-]+$/.test(departmentCode))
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
        : positiveId(String(body.parent_id), "上位組織ID");
    if (
      parentId !== null &&
      !database
        .prepare(
          "SELECT 1 FROM departments WHERE id = ? AND archived_at IS NULL",
        )
        .get(parentId)
    )
      throw new ApiError(
        404,
        "DEPARTMENT_NOT_FOUND",
        "上位組織が見つかりません。",
      );
    const result = database
      .prepare(
        "INSERT INTO departments (department_code, name, unit_type, parent_id) VALUES (?, ?, ?, ?)",
      )
      .run(departmentCode, name, unitType, parentId);
    audit(
      database,
      user.id,
      "create_department",
      "department",
      Number(result.lastInsertRowid),
    );
    return context.json(
      {
        id: Number(result.lastInsertRowid),
        department_code: departmentCode,
        name,
        unit_type: unitType,
        parent_id: parentId,
        version: 1,
      },
      201,
    );
  });
  app.get("/api/v1/budgets", (context) => {
    requirePermission(database, context.req.header("Cookie"), "budgets.view");
    const ids = database
      .prepare("SELECT id FROM budgets ORDER BY fiscal_year DESC, id DESC")
      .all() as Array<{ id: number }>;
    const items = ids.map((row) => budgetRow(database, row.id));
    return context.json({
      items,
      page: 1,
      page_size: items.length,
      total: items.length,
      total_pages: 1,
    });
  });
  app.post("/api/v1/budgets", async (context) => {
    const user = requirePermission(
      database,
      context.req.header("Cookie"),
      "budgets.manage",
    );
    const body = await jsonBody(context.req);
    const departmentId = positiveId(String(body.department_id ?? ""), "部門ID");
    if (
      !database
        .prepare(
          "SELECT 1 FROM departments WHERE id = ? AND archived_at IS NULL",
        )
        .get(departmentId)
    )
      throw new ApiError(404, "DEPARTMENT_NOT_FOUND", "部門が見つかりません。");
    const fiscalYear = money(body.fiscal_year, "年度");
    const amount = money(body.amount, "予算額");
    const name = text(body, "name", 100);
    const comparisonGroup =
      body.comparison_group === undefined
        ? ""
        : text(body, "comparison_group", 60);
    const costCategory =
      body.cost_category === undefined ? "" : text(body, "cost_category", 60);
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
    const startsOn = text(body, "starts_on", 10);
    const endsOn = text(body, "ends_on", 10);
    if (startsOn > endsOn)
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "予算期間が正しくありません。",
      );
    const result = database
      .prepare(
        "INSERT INTO budgets (tenant_id,fiscal_year,department_id,name,amount,starts_on,ends_on,comparison_group,cost_category,parameters_json) VALUES (1,?,?,?,?,?,?,?,?,?)",
      )
      .run(
        fiscalYear,
        departmentId,
        name,
        amount,
        startsOn,
        endsOn,
        comparisonGroup,
        costCategory,
        JSON.stringify(parameters),
      );
    audit(
      database,
      user.id,
      "create_budget",
      "budget",
      Number(result.lastInsertRowid),
      undefined,
      { amount },
    );
    return context.json(
      budgetRow(database, Number(result.lastInsertRowid)),
      201,
    );
  });
  app.get("/api/v1/suppliers", (context) => {
    requirePermission(
      database,
      context.req.header("Cookie"),
      "procurement.view",
    );
    return context.json({
      items: database
        .prepare(
          "SELECT id, name, contact_name, contact_details, address, is_active, notes FROM suppliers WHERE archived_at IS NULL ORDER BY name",
        )
        .all(),
    });
  });
  app.post("/api/v1/suppliers", async (context) => {
    const user = requirePermission(
      database,
      context.req.header("Cookie"),
      "procurement.manage",
    );
    const body = await jsonBody(context.req);
    const name = text(body, "name", 150);
    if (
      database
        .prepare(
          "SELECT 1 FROM suppliers WHERE tenant_id=1 AND lower(name) = lower(?) AND archived_at IS NULL",
        )
        .get(name)
    )
      throw new ApiError(
        409,
        "SUPPLIER_EXISTS",
        "同じ名前の仕入先がすでに登録されています。",
      );
    const contactName = optionalText(body, "contact_name", 100);
    const contactDetails = optionalText(body, "contact_details", 500);
    const address = optionalText(body, "address", 500);
    const notes = optionalText(body, "notes", 2000);
    const result = database
      .prepare(
        "INSERT INTO suppliers (tenant_id,name, contact_name, contact_details, address, notes) VALUES (1,?, ?, ?, ?, ?)",
      )
      .run(name, contactName, contactDetails, address, notes);
    audit(
      database,
      user.id,
      "create_supplier",
      "supplier",
      Number(result.lastInsertRowid),
    );
    return context.json(
      {
        id: Number(result.lastInsertRowid),
        name,
        contact_name: contactName,
        contact_details: contactDetails,
        address,
        notes,
      },
      201,
    );
  });
  app.get("/api/v1/purchase-requests", (context) => {
    requirePermission(
      database,
      context.req.header("Cookie"),
      "procurement.view",
    );
    const requests = database
      .prepare(
        `SELECT pr.id, pr.requester_user_id, u.display_name AS requester_name, pr.budget_id, b.name AS budget_name, pr.purpose, pr.supplier_id, s.name AS supplier_name, pr.estimated_amount, pr.desired_date, pr.status, pr.version, pr.created_at
      FROM purchase_requests pr JOIN users u ON u.id = pr.requester_user_id JOIN budgets b ON b.id = pr.budget_id LEFT JOIN suppliers s ON s.id = pr.supplier_id ORDER BY pr.id DESC LIMIT 200`,
      )
      .all() as Array<Record<string, unknown>>;
    const statement = database.prepare(
      "SELECT id, name, manufacturer, model_number, estimated_amount, receipt_status FROM planned_assets WHERE purchase_request_id = ? ORDER BY id",
    );
    const items = requests.map((request) => ({
      ...request,
      planned_assets: statement.all(Number(request.id)),
    }));
    return context.json({
      items,
      page: 1,
      page_size: items.length,
      total: items.length,
      total_pages: 1,
    });
  });
  app.post("/api/v1/purchase-requests", async (context) => {
    const user = requirePermission(
      database,
      context.req.header("Cookie"),
      "procurement.manage",
    );
    const body = await jsonBody(context.req);
    const budgetId = positiveId(String(body.budget_id ?? ""), "予算ID");
    if (!budgetRow(database, budgetId))
      throw new ApiError(404, "BUDGET_NOT_FOUND", "予算が見つかりません。");
    const supplierId =
      body.supplier_id === null || body.supplier_id === undefined
        ? null
        : positiveId(String(body.supplier_id), "仕入先ID");
    const planned = body.planned_assets;
    if (!Array.isArray(planned) || planned.length === 0 || planned.length > 100)
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "導入予定個体を1〜100件指定してください。",
      );
    const normalized = planned.map((item) => {
      if (!item || typeof item !== "object" || Array.isArray(item))
        throw new ApiError(
          400,
          "VALIDATION_ERROR",
          "導入予定個体が正しくありません。",
        );
      const row = item as Body;
      return {
        name: text(row, "name", 100),
        manufacturer: text(row, "manufacturer", 100),
        model_number: text(row, "model_number", 100),
        estimated_amount: money(row.estimated_amount, "個体見積額", true),
      };
    });
    const estimated = normalized.reduce(
      (sum, item) => sum + item.estimated_amount,
      0,
    );
    database.exec("BEGIN IMMEDIATE");
    try {
      const result = database
        .prepare(
          "INSERT INTO purchase_requests (tenant_id,requester_user_id,budget_id,purpose,supplier_id,estimated_amount,desired_date,status) VALUES (1,?,?,?,?,?,?,'submitted')",
        )
        .run(
          user.id,
          budgetId,
          text(body, "purpose", 1000),
          supplierId,
          estimated,
          typeof body.desired_date === "string" && body.desired_date
            ? body.desired_date
            : null,
        );
      const id = Number(result.lastInsertRowid);
      const insert = database.prepare(
        "INSERT INTO planned_assets (tenant_id,purchase_request_id,name,manufacturer,model_number,estimated_amount) VALUES (1,?,?,?,?,?)",
      );
      for (const item of normalized)
        insert.run(
          id,
          item.name,
          item.manufacturer,
          item.model_number,
          item.estimated_amount,
        );
      audit(
        database,
        user.id,
        "submit_purchase_request",
        "purchase_request",
        id,
        undefined,
        {
          budget_id: budgetId,
          estimated_amount: estimated,
          planned_asset_count: normalized.length,
        },
      );
      database.exec("COMMIT");
      return context.json(
        {
          id,
          status: "submitted",
          estimated_amount: estimated,
          planned_assets: normalized,
        },
        201,
      );
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  });
  app.post("/api/v1/purchase-requests/:requestId/decision", async (context) => {
    const user = requirePermission(
      database,
      context.req.header("Cookie"),
      "procurement.approve",
    );
    const body = await jsonBody(context.req);
    const key = idempotencyKey(context.req.header("Idempotency-Key"));
    const previous = prior(database, key, body);
    if (previous) return context.json(previous);
    const requestId = positiveId(context.req.param("requestId"), "導入申請ID");
    const request = database
      .prepare(
        "SELECT id, budget_id, status, estimated_amount FROM purchase_requests WHERE id = ?",
      )
      .get(requestId) as Record<string, unknown> | undefined;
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
      decision === "approved"
        ? money(body.approved_amount, "承認額", true)
        : null;
    const budget = budgetRow(database, Number(request.budget_id))!;
    if (
      approvedAmount !== null &&
      approvedAmount > Number(budget.remaining_amount)
    )
      throw new ApiError(
        409,
        "BUDGET_EXCEEDED",
        "予算残額を超えるため承認できません。",
      );
    const result = {
      id: requestId,
      status: decision === "approved" ? "approved" : "rejected",
      approved_amount: approvedAmount,
    };
    database.exec("BEGIN IMMEDIATE");
    try {
      database
        .prepare(
          "INSERT INTO approvals (tenant_id,purchase_request_id,approver_user_id,decision,approved_amount,reason) VALUES (1,?,?,?,?,?)",
        )
        .run(requestId, user.id, decision, approvedAmount, reason);
      database
        .prepare(
          "UPDATE purchase_requests SET status = ?, version = version + 1 WHERE id = ?",
        )
        .run(result.status, requestId);
      if (approvedAmount !== null && approvedAmount > 0)
        database
          .prepare(
            "INSERT INTO budget_ledger (tenant_id,budget_id,entry_type,amount,reference_type,reference_id,actor_user_id,reason) VALUES (1,?,'reserve',?,'purchase_request',?,?,?)",
          )
          .run(
            Number(request.budget_id),
            approvedAmount,
            requestId,
            user.id,
            reason,
          );
      audit(
        database,
        user.id,
        "decide_purchase_request",
        "purchase_request",
        requestId,
        { status: "submitted" },
        result,
        reason,
      );
      save(database, key, user.id, body, 200, result);
      database.exec("COMMIT");
      return context.json(result);
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  });
  app.get("/api/v1/purchase-orders", (context) => {
    requirePermission(
      database,
      context.req.header("Cookie"),
      "procurement.view",
    );
    const rows = database
      .prepare(
        `SELECT po.id, po.purchase_request_id, po.supplier_id, s.name AS supplier_name, po.status, po.ordered_at, po.expected_at, po.tax_amount, po.ordered_amount, po.notes, po.version
      FROM purchase_orders po JOIN suppliers s ON s.id = po.supplier_id ORDER BY po.id DESC LIMIT 200`,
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
  app.post("/api/v1/purchase-orders", async (context) => {
    const user = requirePermission(
      database,
      context.req.header("Cookie"),
      "procurement.manage",
    );
    const body = await jsonBody(context.req);
    const requestId = positiveId(
      String(body.purchase_request_id ?? ""),
      "導入申請ID",
    );
    const request = database
      .prepare("SELECT status, supplier_id FROM purchase_requests WHERE id = ?")
      .get(requestId) as Record<string, unknown> | undefined;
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
      database
        .prepare(
          "SELECT 1 FROM purchase_orders WHERE purchase_request_id = ? AND status <> 'cancelled'",
        )
        .get(requestId)
    )
      throw new ApiError(
        409,
        "ORDER_ALREADY_EXISTS",
        "この申請には有効な発注があります。",
      );
    const supplierId = positiveId(
      String(body.supplier_id ?? request.supplier_id ?? ""),
      "仕入先ID",
    );
    const orderedAmount = money(body.ordered_amount, "発注額", true);
    const taxAmount = money(body.tax_amount ?? 0, "税額", true);
    const approved = database
      .prepare(
        "SELECT approved_amount FROM approvals WHERE purchase_request_id = ? AND decision = 'approved' ORDER BY id DESC LIMIT 1",
      )
      .get(requestId) as { approved_amount: number } | undefined;
    if (!approved || orderedAmount > approved.approved_amount)
      throw new ApiError(
        409,
        "REAPPROVAL_REQUIRED",
        "承認額を超える発注には再承認が必要です。",
      );
    const result = database
      .prepare(
        "INSERT INTO purchase_orders (tenant_id,purchase_request_id,supplier_id,status,ordered_at,expected_at,tax_amount,ordered_amount,notes) VALUES (1,?,?,'ordered',?,?,?,?,?)",
      )
      .run(
        requestId,
        supplierId,
        new Date().toISOString(),
        typeof body.expected_at === "string" ? body.expected_at : null,
        taxAmount,
        orderedAmount,
        typeof body.notes === "string" ? body.notes.trim() : "",
      );
    const id = Number(result.lastInsertRowid);
    audit(
      database,
      user.id,
      "create_purchase_order",
      "purchase_order",
      id,
      undefined,
      { request_id: requestId, ordered_amount: orderedAmount },
    );
    return context.json(
      { id, status: "ordered", ordered_amount: orderedAmount },
      201,
    );
  });
  app.post("/api/v1/receipts", async (context) => {
    const user = requirePermission(
      database,
      context.req.header("Cookie"),
      "procurement.manage",
    );
    const body = await jsonBody(context.req);
    const key = idempotencyKey(context.req.header("Idempotency-Key"));
    const previous = prior(database, key, body);
    if (previous) return context.json(previous, 201);
    const orderId = positiveId(String(body.purchase_order_id ?? ""), "発注ID");
    const plannedId = positiveId(
      String(body.planned_asset_id ?? ""),
      "予定個体ID",
    );
    const row = database
      .prepare(
        `SELECT po.id AS order_id, po.purchase_request_id, po.status AS order_status, pr.budget_id, pa.id AS planned_id, pa.name, pa.manufacturer, pa.model_number, pa.receipt_status,
      (SELECT approved_amount FROM approvals WHERE purchase_request_id = pr.id AND decision = 'approved' ORDER BY id DESC LIMIT 1) AS approved_amount
      FROM purchase_orders po JOIN purchase_requests pr ON pr.id = po.purchase_request_id JOIN planned_assets pa ON pa.purchase_request_id = pr.id WHERE po.id = ? AND pa.id = ?`,
      )
      .get(orderId, plannedId) as Record<string, unknown> | undefined;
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
    const actual = money(body.actual_amount, "実購入額", true);
    const spent = Number(
      (
        database
          .prepare(
            "SELECT COALESCE(SUM(actual_amount), 0) AS amount FROM receipts WHERE purchase_order_id = ? AND inspection_result = 'passed'",
          )
          .get(orderId) as { amount: number }
      ).amount,
    );
    if (inspection === "passed" && spent + actual > Number(row.approved_amount))
      throw new ApiError(
        409,
        "REAPPROVAL_REQUIRED",
        "実購入額が承認額を超えるため再承認が必要です。",
      );
    let locationId: number | null = null;
    if (inspection === "passed") {
      locationId = positiveId(String(body.location_id ?? ""), "初期場所ID");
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
          "初期場所が見つかりません。",
        );
    }
    const now = new Date().toISOString();
    let assetId: number | null = null;
    let assetCode: string | null = null;
    database.exec("BEGIN IMMEDIATE");
    try {
      if (inspection === "passed") {
        const categoryId = classify(
          database,
          String(row.name),
          String(row.manufacturer),
          String(row.model_number),
        );
        const asset = database
          .prepare(
            "INSERT INTO assets (tenant_id,asset_code, name, short_name, manufacturer, model_number, serial_number, category_id, category_source, status, location_id, acquired_on, purchase_amount, warranty_expires_on, notes) VALUES (1,'PENDING', ?, ?, ?, ?, ?, ?, ?, 'available', ?, ?, ?, ?, ?)",
          )
          .run(
            String(row.name),
            String(row.name).slice(0, 40),
            String(row.manufacturer ?? ""),
            String(row.model_number ?? ""),
            typeof body.serial_number === "string"
              ? body.serial_number.trim() || null
              : null,
            categoryId,
            categoryId ? "rule" : "unclassified",
            locationId,
            typeof body.acquired_on === "string"
              ? body.acquired_on
              : now.slice(0, 10),
            actual,
            typeof body.warranty_expires_on === "string" &&
              body.warranty_expires_on
              ? body.warranty_expires_on
              : null,
            typeof body.notes === "string" ? body.notes.trim() : "",
          );
        assetId = Number(asset.lastInsertRowid);
        assetCode = `CG-${String(assetId).padStart(6, "0")}`;
        database
          .prepare("UPDATE assets SET asset_code = ? WHERE id = ?")
          .run(assetCode, assetId);
        database
          .prepare(
            "INSERT INTO asset_movements (tenant_id,asset_id,movement_type,to_location_id,reason,actor_user_id) VALUES (1,?,'correction',?,'入荷・検品による初期登録',?)",
          )
          .run(assetId, locationId, user.id);
        if (actual > 0) {
          database
            .prepare(
              "INSERT INTO budget_ledger (tenant_id,budget_id,entry_type,amount,reference_type,reference_id,actor_user_id,reason) VALUES (1,?,'release',?,'receipt',?,?,'入荷実績への振替')",
            )
            .run(Number(row.budget_id), actual, plannedId, user.id);
          database
            .prepare(
              "INSERT INTO budget_ledger (tenant_id,budget_id,entry_type,amount,reference_type,reference_id,actor_user_id,reason) VALUES (1,?,'spend',?,'receipt',?,?,'検品合格・購入実績')",
            )
            .run(Number(row.budget_id), actual, plannedId, user.id);
        }
      }
      const receipt = database
        .prepare(
          "INSERT INTO receipts (tenant_id,purchase_order_id,planned_asset_id,asset_id,serial_number,actual_amount,inspection_result,received_by_user_id,received_at,notes) VALUES (1,?,?,?,?,?,?,?,?,?)",
        )
        .run(
          orderId,
          plannedId,
          assetId,
          typeof body.serial_number === "string"
            ? body.serial_number.trim() || null
            : null,
          actual,
          inspection,
          user.id,
          now,
          typeof body.notes === "string" ? body.notes.trim() : "",
        );
      database
        .prepare("UPDATE planned_assets SET receipt_status = ? WHERE id = ?")
        .run(inspection === "passed" ? "received" : "rejected", plannedId);
      const pending = Number(
        (
          database
            .prepare(
              "SELECT COUNT(*) AS count FROM planned_assets WHERE purchase_request_id = ? AND receipt_status = 'pending'",
            )
            .get(Number(row.purchase_request_id)) as { count: number }
        ).count,
      );
      const status = pending === 0 ? "received" : "partially_received";
      database
        .prepare(
          "UPDATE purchase_orders SET status = ?, version = version + 1 WHERE id = ?",
        )
        .run(status, orderId);
      if (pending === 0) {
        const totalSpent = spent + (inspection === "passed" ? actual : 0);
        const remainder = Number(row.approved_amount) - totalSpent;
        if (remainder > 0)
          database
            .prepare(
              "INSERT INTO budget_ledger (tenant_id,budget_id,entry_type,amount,reference_type,reference_id,actor_user_id,reason) VALUES (1,?,'release',?,'purchase_order',?,?,'発注完了時の未使用予約額解放')",
            )
            .run(Number(row.budget_id), remainder, orderId, user.id);
      }
      const result = {
        receipt_id: Number(receipt.lastInsertRowid),
        purchase_order_id: orderId,
        planned_asset_id: plannedId,
        inspection_result: inspection,
        asset_id: assetId,
        asset_code: assetCode,
        order_status: status,
      };
      audit(
        database,
        user.id,
        "receive_planned_asset",
        "purchase_order",
        orderId,
        undefined,
        result,
      );
      save(database, key, user.id, body, 201, result);
      database.exec("COMMIT");
      return context.json(result, 201);
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  });
};
