import type { Hono } from "hono";

import { ApiError } from "./errors.js";
import {
  randomWorkerHex,
  requireWorkerPermission,
  requireWorkerUser,
  workerAudit,
  type WorkerBindings,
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

const optionalText = (
  body: Record<string, unknown>,
  key: string,
  maximum: number,
) => {
  if (body[key] === undefined || body[key] === null) return null;
  const value = text(body, key, 0, maximum);
  return value || null;
};

const positiveId = (value: unknown, label: string) => {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1)
    throw new ApiError(400, "VALIDATION_ERROR", `${label}が正しくありません。`);
  return id;
};

const locationExists = async (
  database: D1Database,
  tenantId: number,
  locationId: number,
) => {
  const found = await database
    .prepare(
      "SELECT 1 FROM locations WHERE id = ? AND tenant_id = ? AND is_active = 1 AND archived_at IS NULL",
    )
    .bind(locationId, tenantId)
    .first();
  if (!found)
    throw new ApiError(
      404,
      "LOCATION_NOT_FOUND",
      "選択した場所が見つかりません。",
    );
};

const autoCategory = async (
  database: D1Database,
  tenantId: number,
  name: string,
  manufacturer: string,
  modelNumber: string,
) => {
  const rules = await database
    .prepare(
      `SELECT r.category_id, r.field_name, r.pattern, r.match_type
       FROM classification_rules r JOIN categories c ON c.id = r.category_id
       WHERE r.tenant_id = ? AND c.tenant_id = ? AND r.is_active = 1 AND c.is_active = 1 AND c.archived_at IS NULL
       ORDER BY r.priority ASC, r.id ASC`,
    )
    .bind(tenantId, tenantId)
    .all<Record<string, unknown>>();
  for (const rule of rules.results ?? []) {
    const target =
      rule.field_name === "name"
        ? name
        : rule.field_name === "manufacturer"
          ? manufacturer
          : modelNumber;
    try {
      const matched =
        rule.match_type === "regex"
          ? new RegExp(String(rule.pattern), "i").test(target)
          : target
              .toLocaleLowerCase("ja")
              .includes(String(rule.pattern).toLocaleLowerCase("ja"));
      if (matched) return Number(rule.category_id);
    } catch {
      // 壊れた既存ルールは登録を停止させず無視する。
    }
  }
  return null;
};

const pageNumber = (
  value: string | undefined,
  fallback: number,
  maximum: number,
) => {
  const number = value === undefined ? fallback : Number(value);
  if (!Number.isSafeInteger(number) || number < 1 || number > maximum)
    throw new ApiError(400, "INVALID_PAGE", "ページ番号が正しくありません。");
  return number;
};

export const registerWorkerAssetRoutes = (
  app: Hono<{ Bindings: WorkerBindings }>,
) => {
  app.get("/api/v1/categories", async (context) => {
    const user = await requireWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    const items = await context.env.DB.prepare(
      "SELECT id, name, display_order, is_active FROM categories WHERE tenant_id = ? AND archived_at IS NULL ORDER BY display_order, name",
    )
      .bind(user.tenant.id)
      .all();
    return context.json({
      items: items.results ?? [],
      page: 1,
      page_size: items.results?.length ?? 0,
      total: items.results?.length ?? 0,
      total_pages: 1,
    });
  });

  app.post("/api/v1/categories", async (context) => {
    const user = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "assets.manage",
    );
    const body = await readBody(context.req.raw);
    const name = text(body, "name", 1, 50);
    const displayOrder =
      body.display_order === undefined ? 0 : Number(body.display_order);
    if (!Number.isSafeInteger(displayOrder))
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "display_orderが正しくありません。",
      );
    try {
      const created = await context.env.DB.prepare(
        "INSERT INTO categories (tenant_id, name, display_order) VALUES (?, ?, ?) RETURNING id, name, display_order, is_active",
      )
        .bind(user.tenant.id, name, displayOrder)
        .first<Record<string, unknown>>();
      if (!created) throw new Error("category insert did not return a row");
      await workerAudit(
        context.env.DB,
        user.id,
        "create_category",
        "category",
        Number(created.id),
      ).run();
      return context.json(created, 201);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        409,
        "CATEGORY_ALREADY_EXISTS",
        "カテゴリ名はすでに使用されています。",
      );
    }
  });

  app.get("/api/v1/classification-rules", async (context) => {
    const user = await requireWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    const rows = await context.env.DB.prepare(
      "SELECT r.id,r.category_id,c.name AS category_name,r.field_name,r.pattern,r.match_type,r.priority,r.is_active FROM classification_rules r JOIN categories c ON c.id=r.category_id WHERE r.tenant_id = ? AND c.tenant_id = ? ORDER BY r.priority,r.id",
    )
      .bind(user.tenant.id, user.tenant.id)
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
  app.post("/api/v1/classification-rules", async (context) => {
    const user = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "assets.manage",
    );
    const body = await readBody(context.req.raw);
    const categoryId = positiveId(body.category_id, "カテゴリID");
    const field = text(body, "field_name", 1, 20);
    const match =
      body.match_type === undefined
        ? "contains"
        : text(body, "match_type", 1, 20);
    const pattern = text(body, "pattern", 1, 200);
    const priority = Number(body.priority);
    if (
      !["name", "manufacturer", "model_number"].includes(field) ||
      !["contains", "regex"].includes(match) ||
      !Number.isSafeInteger(priority)
    )
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "分類ルールが正しくありません。",
      );
    if (match === "regex")
      try {
        new RegExp(pattern);
      } catch {
        throw new ApiError(
          400,
          "VALIDATION_ERROR",
          "正規表現が正しくありません。",
        );
      }
    const created = await context.env.DB.prepare(
      "INSERT INTO classification_rules (tenant_id,category_id,field_name,pattern,match_type,priority) SELECT ?,id,?,?,?,? FROM categories WHERE id = ? AND tenant_id = ? RETURNING *",
    )
      .bind(
        user.tenant.id,
        field,
        pattern,
        match,
        priority,
        categoryId,
        user.tenant.id,
      )
      .first<Record<string, unknown>>();
    if (!created)
      throw new ApiError(
        500,
        "RULE_CREATE_FAILED",
        "分類ルールを作成できませんでした。",
      );
    await workerAudit(
      context.env.DB,
      user.id,
      "create_classification_rule",
      "classification_rule",
      Number(created.id),
    ).run();
    return context.json(created, 201);
  });

  app.get("/api/v1/locations", async (context) => {
    const user = await requireWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    const items = await context.env.DB.prepare(
      "SELECT id, location_code, name, location_type, parent_id, is_active, version FROM locations WHERE tenant_id = ? AND archived_at IS NULL ORDER BY location_code",
    )
      .bind(user.tenant.id)
      .all();
    return context.json(items.results ?? []);
  });

  app.post("/api/v1/locations", async (context) => {
    const user = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "assets.manage",
    );
    const body = await readBody(context.req.raw);
    const name = text(body, "name", 1, 100);
    const locationCode = text(body, "location_code", 2, 30).toUpperCase();
    const locationType = text(body, "location_type", 1, 20);
    const validTypes = [
      "site",
      "building",
      "floor",
      "room",
      "warehouse",
      "shelf",
      "external",
    ];
    if (!validTypes.includes(locationType))
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "場所種別が正しくありません。",
      );
    const parentId =
      body.parent_id === undefined || body.parent_id === null
        ? null
        : positiveId(body.parent_id, "親場所ID");
    if (parentId !== null)
      await locationExists(context.env.DB, user.tenant.id, parentId);
    try {
      const created = await context.env.DB.prepare(
        `INSERT INTO locations (tenant_id, location_code, name, location_type, parent_id)
         VALUES (?, ?, ?, ?, ?)
         RETURNING id, location_code, name, location_type, parent_id, is_active, version`,
      )
        .bind(user.tenant.id, locationCode, name, locationType, parentId)
        .first<Record<string, unknown>>();
      if (!created) throw new Error("location insert did not return a row");
      await workerAudit(
        context.env.DB,
        user.id,
        "create_location",
        "location",
        Number(created.id),
      ).run();
      return context.json(created, 201);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        409,
        "LOCATION_CODE_ALREADY_EXISTS",
        "場所コードはすでに使用されています。",
      );
    }
  });

  app.get("/api/v1/assets", async (context) => {
    const user = await requireWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    const currentPage = pageNumber(context.req.query("page"), 1, 100_000);
    const pageSize = pageNumber(context.req.query("page_size"), 30, 100);
    const query = context.req.query("query")?.trim() ?? "";
    const status = context.req.query("status")?.trim() ?? "";
    const categoryId = context.req.query("category_id")?.trim() ?? "";
    const sort = context.req.query("sort") ?? "asset_code_asc";
    const sortOrders: Record<string, string> = {
      asset_code_asc: "a.asset_code ASC",
      asset_code_desc: "a.asset_code DESC",
      name_asc: "a.name COLLATE NOCASE ASC, a.asset_code ASC",
      name_desc: "a.name COLLATE NOCASE DESC, a.asset_code ASC",
      category_asc:
        "COALESCE(c.name, '未分類') COLLATE NOCASE ASC, a.asset_code ASC",
      location_asc:
        "COALESCE(l.name, '場所未設定') COLLATE NOCASE ASC, a.asset_code ASC",
      status_asc: "a.status ASC, a.asset_code ASC",
    };
    const orderBy = sortOrders[sort];
    if (!orderBy)
      throw new ApiError(400, "VALIDATION_ERROR", "並び順が正しくありません。");
    const where = ["a.tenant_id = ?", "a.archived_at IS NULL"];
    const values: Array<string | number> = [user.tenant.id];
    if (query) {
      where.push(
        "(a.asset_code LIKE ? OR a.name LIKE ? OR a.manufacturer LIKE ? OR a.model_number LIKE ? OR a.serial_number LIKE ?)",
      );
      values.push(...Array(5).fill(`%${query}%`));
    }
    if (status) {
      where.push("a.status = ?");
      values.push(status);
    }
    if (categoryId) {
      const parsedCategoryId = Number(categoryId);
      if (!Number.isSafeInteger(parsedCategoryId) || parsedCategoryId < 1)
        throw new ApiError(
          400,
          "VALIDATION_ERROR",
          "カテゴリが正しくありません。",
        );
      where.push("a.category_id = ?");
      values.push(parsedCategoryId);
    }
    const clause = `WHERE ${where.join(" AND ")}`;
    const count = await context.env.DB.prepare(
      `SELECT COUNT(*) AS count FROM assets a ${clause}`,
    )
      .bind(...values)
      .first<{ count: number }>();
    const rows = await context.env.DB.prepare(
      `SELECT a.id, a.asset_code, a.name, a.manufacturer, a.model_number, a.serial_number, a.status,
        c.name AS category_name, a.location_id, l.name AS location_name, a.version, a.created_at,
        parent.asset_code AS parent_asset_code, parent.name AS parent_asset_name,
        (SELECT COUNT(*) FROM asset_relations children WHERE children.parent_asset_id = a.id AND children.tenant_id = a.tenant_id) AS child_count
        FROM assets a LEFT JOIN locations l ON l.id = a.location_id AND l.tenant_id=a.tenant_id
        LEFT JOIN categories c ON c.id = a.category_id AND c.tenant_id=a.tenant_id
        LEFT JOIN asset_relations relation ON relation.child_asset_id = a.id AND relation.tenant_id=a.tenant_id
        LEFT JOIN assets parent ON parent.id = relation.parent_asset_id AND parent.tenant_id=a.tenant_id
        ${clause} ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
    )
      .bind(...values, pageSize, (currentPage - 1) * pageSize)
      .all();
    const total = Number(count?.count ?? 0);
    return context.json({
      items: rows.results ?? [],
      page: currentPage,
      page_size: pageSize,
      total,
      total_pages: Math.max(1, Math.ceil(total / pageSize)),
    });
  });

  app.post("/api/v1/assets", async (context) => {
    const user = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "assets.manage",
    );
    const body = await readBody(context.req.raw);
    const name = text(body, "name", 1, 100);
    const manufacturer = text(body, "manufacturer", 1, 100);
    const modelNumber = text(body, "model_number", 1, 100);
    const locationId = positiveId(body.location_id, "場所ID");
    await locationExists(context.env.DB, user.tenant.id, locationId);
    const serialNumber = optionalText(body, "serial_number", 100);
    const categoryId = await autoCategory(
      context.env.DB,
      user.tenant.id,
      name,
      manufacturer,
      modelNumber,
    );
    try {
      const sequence = await context.env.DB.prepare(
        "SELECT COALESCE(MAX(CAST(substr(asset_code,4) AS INTEGER)),0)+1 AS value FROM assets WHERE tenant_id=? AND asset_code GLOB 'CG-[0-9]*'",
      )
        .bind(user.tenant.id)
        .first<{ value: number }>();
      const assetCode = `CG-${String(Number(sequence?.value ?? 1)).padStart(6, "0")}`;
      const created = await context.env.DB.prepare(
        `INSERT INTO assets (
          tenant_id, asset_code, name, short_name, manufacturer, model_number, serial_number,
          category_id, category_source, location_id, notes, qr_token
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        RETURNING id, asset_code, name, short_name, manufacturer, model_number,
          serial_number, category_id, category_source, status, location_id,
          acquired_on, purchase_amount, warranty_expires_on, insurance_expires_on,
          next_inspection_on, notes, version, created_at, updated_at, archived_at, qr_token`,
      )
        .bind(
          user.tenant.id,
          assetCode,
          name,
          optionalText(body, "short_name", 40) ?? "",
          manufacturer,
          modelNumber,
          serialNumber,
          categoryId,
          categoryId === null ? "unclassified" : "rule",
          locationId,
          optionalText(body, "notes", 2000) ?? "",
          randomWorkerHex(16),
        )
        .first<Record<string, unknown> & { id: number }>();
      if (!created) throw new Error("asset insert did not return a row");
      await workerAudit(
        context.env.DB,
        user.id,
        "create_asset",
        "asset",
        created.id,
      ).run();
      return context.json(created, 201);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        409,
        "ASSET_ALREADY_EXISTS",
        "製造番号または機材情報が重複しています。",
      );
    }
  });

  const assetDetail = async (
    database: D1Database,
    tenantId: number,
    id: number,
  ): Promise<
    Record<string, unknown> & {
      parent: Record<string, unknown> | null;
      children: unknown[];
      timeline: unknown[];
    }
  > => {
    const [assetResult, childrenResult, parentResult, timelineResult] =
      await database.batch([
        database
          .prepare(
            `SELECT a.*, c.name AS category_name, l.name AS location_name
             FROM assets a LEFT JOIN categories c ON c.id = a.category_id AND c.tenant_id=a.tenant_id
             LEFT JOIN locations l ON l.id = a.location_id AND l.tenant_id=a.tenant_id
             WHERE a.id = ? AND a.tenant_id = ? AND a.archived_at IS NULL`,
          )
          .bind(id, tenantId),
        database
          .prepare(
            `SELECT a.id, a.asset_code, a.name, a.status
             FROM asset_relations r JOIN assets a ON a.id = r.child_asset_id
             WHERE r.parent_asset_id = ? AND r.tenant_id = ? AND a.tenant_id = ? AND a.archived_at IS NULL ORDER BY a.asset_code`,
          )
          .bind(id, tenantId, tenantId),
        database
          .prepare(
            `SELECT a.id, a.asset_code, a.name, a.status
             FROM asset_relations r JOIN assets a ON a.id = r.parent_asset_id
             WHERE r.child_asset_id = ? AND r.tenant_id = ? AND a.tenant_id = ? AND a.archived_at IS NULL`,
          )
          .bind(id, tenantId, tenantId),
        database
          .prepare(
            `SELECT movement_type, from_location_id, to_location_id, external_destination, reason, created_at
             FROM asset_movements WHERE asset_id = ? AND tenant_id = ? ORDER BY created_at DESC LIMIT 100`,
          )
          .bind(id, tenantId),
      ]);
    const asset = assetResult.results?.[0] as
      | Record<string, unknown>
      | undefined;
    if (!asset)
      throw new ApiError(404, "ASSET_NOT_FOUND", "機材が見つかりません。");
    return {
      ...asset,
      parent:
        (parentResult.results?.[0] as Record<string, unknown> | undefined) ??
        null,
      children: childrenResult.results ?? [],
      timeline: timelineResult.results ?? [],
    };
  };

  app.get("/api/v1/assets/by-code/:assetCode", async (context) => {
    const user = await requireWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    const assetCode = context.req.param("assetCode").trim().toUpperCase();
    if (!/^CG-[0-9]{6,}$/.test(assetCode))
      throw new ApiError(
        400,
        "INVALID_ASSET_CODE",
        "機材IDが正しくありません。",
      );
    const found = await context.env.DB.prepare(
      "SELECT id FROM assets WHERE asset_code = ? AND tenant_id = ? AND archived_at IS NULL",
    )
      .bind(assetCode, user.tenant.id)
      .first<{ id: number }>();
    if (!found)
      throw new ApiError(404, "ASSET_NOT_FOUND", "機材が見つかりません。");
    return context.json(
      await assetDetail(context.env.DB, user.tenant.id, found.id),
    );
  });

  app.get("/api/v1/assets/by-qr/:tenantCode/:token", async (context) => {
    const user = await requireWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    const tenantCode = context.req.param("tenantCode").trim().toLowerCase();
    const token = context.req.param("token").trim().toLowerCase();
    if (
      tenantCode !== user.tenant.tenant_code ||
      !/^[a-f0-9]{32,}$/.test(token)
    )
      throw new ApiError(404, "ASSET_NOT_FOUND", "機材が見つかりません。");
    const found = await context.env.DB.prepare(
      "SELECT id FROM assets WHERE tenant_id = ? AND qr_token = ? AND archived_at IS NULL",
    )
      .bind(user.tenant.id, token)
      .first<{ id: number }>();
    if (!found)
      throw new ApiError(404, "ASSET_NOT_FOUND", "機材が見つかりません。");
    return context.json(
      await assetDetail(context.env.DB, user.tenant.id, found.id),
    );
  });

  app.get("/api/v1/assets/:assetId", async (context) => {
    const user = await requireWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    return context.json(
      await assetDetail(
        context.env.DB,
        user.tenant.id,
        positiveId(context.req.param("assetId"), "機材ID"),
      ),
    );
  });

  app.patch("/api/v1/assets/:assetId", async (context) => {
    const user = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "assets.manage",
    );
    const assetId = positiveId(context.req.param("assetId"), "機材ID");
    const before = await assetDetail(context.env.DB, user.tenant.id, assetId);
    const body = await readBody(context.req.raw);
    const version = positiveId(body.version, "version");
    if (version !== Number(before.version))
      throw new ApiError(
        409,
        "VERSION_CONFLICT",
        "他の利用者が機材を更新しました。再読み込みしてください。",
      );
    const reason = text(body, "change_reason", 1, 300);
    const name = text(body, "name", 1, 100);
    const manufacturer = text(body, "manufacturer", 1, 100);
    const modelNumber = text(body, "model_number", 1, 100);
    const locationId = positiveId(body.location_id, "場所ID");
    await locationExists(context.env.DB, user.tenant.id, locationId);
    const result = await context.env.DB.prepare(
      `UPDATE assets SET name = ?, manufacturer = ?, model_number = ?, serial_number = ?,
       location_id = ?, short_name = ?, notes = ?, version = version + 1,
       updated_at = ? WHERE id = ? AND tenant_id = ? AND version = ?`,
    )
      .bind(
        name,
        manufacturer,
        modelNumber,
        optionalText(body, "serial_number", 100),
        locationId,
        optionalText(body, "short_name", 40) ?? "",
        optionalText(body, "notes", 2000) ?? "",
        new Date().toISOString(),
        assetId,
        user.tenant.id,
        version,
      )
      .run();
    if (result.meta.changes !== 1)
      throw new ApiError(
        409,
        "VERSION_CONFLICT",
        "他の利用者が機材を更新しました。再読み込みしてください。",
      );
    await workerAudit(
      context.env.DB,
      user.id,
      "update_asset",
      "asset",
      assetId,
      reason,
    ).run();
    return context.json(
      await assetDetail(context.env.DB, user.tenant.id, assetId),
    );
  });

  app.post("/api/v1/asset-relations", async (context) => {
    const user = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "assets.manage",
    );
    const body = await readBody(context.req.raw);
    const parentId = positiveId(body.parent_asset_id, "親機材ID");
    const childId = positiveId(body.child_asset_id, "子機材ID");
    if (parentId === childId)
      throw new ApiError(
        409,
        "ASSET_RELATION_CYCLE",
        "機材自身を付属品にはできません。",
      );
    const [assets, cycle] = await context.env.DB.batch([
      context.env.DB.prepare(
        "SELECT id FROM assets WHERE id IN (?, ?) AND tenant_id = ? AND archived_at IS NULL",
      ).bind(parentId, childId, user.tenant.id),
      context.env.DB.prepare(
        `WITH RECURSIVE descendants(id) AS (
             SELECT child_asset_id FROM asset_relations WHERE parent_asset_id = ? AND tenant_id = ?
             UNION ALL
             SELECT relation.child_asset_id FROM asset_relations relation
             JOIN descendants ON relation.parent_asset_id = descendants.id
           ) SELECT 1 FROM descendants WHERE id = ?`,
      ).bind(childId, user.tenant.id, parentId),
    ]);
    if ((assets.results?.length ?? 0) !== 2)
      throw new ApiError(404, "ASSET_NOT_FOUND", "機材が見つかりません。");
    if (cycle.results?.length)
      throw new ApiError(
        409,
        "ASSET_RELATION_CYCLE",
        "親子関係が循環するため登録できません。",
      );
    try {
      await context.env.DB.batch([
        context.env.DB.prepare(
          "INSERT INTO asset_relations (tenant_id, parent_asset_id, child_asset_id, created_by_user_id) VALUES (?, ?, ?, ?)",
        ).bind(user.tenant.id, parentId, childId, user.id),
        workerAudit(
          context.env.DB,
          user.id,
          "create_asset_relation",
          "asset_relation",
          `${parentId}:${childId}`,
        ),
      ]);
      return context.json(
        { parent_asset_id: parentId, child_asset_id: childId },
        201,
      );
    } catch {
      throw new ApiError(
        409,
        "ASSET_ALREADY_HAS_PARENT",
        "子機材にはすでに親機材が設定されています。",
      );
    }
  });

  app.post("/api/v1/movements", async (context) => {
    const user = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "assets.manage",
    );
    const idempotencyKey = context.req.header("Idempotency-Key");
    if (!idempotencyKey || idempotencyKey.length < 16)
      throw new ApiError(
        400,
        "IDEMPOTENCY_REQUIRED",
        "Idempotency-Keyを指定してください。",
      );
    const body = await readBody(context.req.raw);
    if (
      !Array.isArray(body.asset_ids) ||
      body.asset_ids.length === 0 ||
      body.asset_ids.some((id) => !Number.isSafeInteger(id) || Number(id) < 1)
    )
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "移動する機材を選択してください。",
      );
    const assetIds = [...new Set(body.asset_ids.map(Number))];
    const toLocationId = positiveId(body.to_location_id, "移動先場所ID");
    await locationExists(context.env.DB, user.tenant.id, toLocationId);
    const prior = await context.env.DB.prepare(
      "SELECT response_status, response_body FROM idempotency_records WHERE idempotency_key = ? AND tenant_id = ?",
    )
      .bind(idempotencyKey, user.tenant.id)
      .first<{ response_status: number; response_body: string }>();
    if (prior)
      return context.json(
        JSON.parse(prior.response_body),
        prior.response_status as 201,
      );
    const placeholders = assetIds.map(() => "?").join(", ");
    const assets = await context.env.DB.prepare(
      `SELECT id, location_id, status FROM assets WHERE id IN (${placeholders}) AND tenant_id = ? AND archived_at IS NULL`,
    )
      .bind(...assetIds, user.tenant.id)
      .all<{ id: number; location_id: number | null; status: string }>();
    if ((assets.results?.length ?? 0) !== assetIds.length)
      throw new ApiError(404, "ASSET_NOT_FOUND", "機材が見つかりません。");
    if (
      (assets.results ?? []).some(
        (asset) => !["available", "damaged"].includes(asset.status),
      )
    )
      throw new ApiError(
        409,
        "INVALID_ASSET_STATE",
        "この状態の機材は恒久移動できません。",
      );
    const reason = optionalText(body, "reason", 300) ?? "";
    const movedAt = new Date().toISOString();
    const response = {
      moved_asset_ids: assetIds,
      to_location_id: toLocationId,
    };
    const statements: D1PreparedStatement[] = [];
    for (const asset of assets.results ?? []) {
      statements.push(
        context.env.DB.prepare(
          "UPDATE assets SET location_id = ?, version = version + 1, updated_at = ? WHERE id = ? AND tenant_id = ?",
        ).bind(toLocationId, movedAt, asset.id, user.tenant.id),
        context.env.DB.prepare(
          `INSERT INTO asset_movements (tenant_id, asset_id, movement_type, from_location_id, to_location_id, reason, actor_user_id)
             VALUES (?, ?, 'permanent_move', ?, ?, ?, ?)`,
        ).bind(
          user.tenant.id,
          asset.id,
          asset.location_id,
          toLocationId,
          reason,
          user.id,
        ),
        workerAudit(
          context.env.DB,
          user.id,
          "move_asset",
          "asset",
          asset.id,
          reason,
        ),
      );
    }
    statements.push(
      context.env.DB.prepare(
        `INSERT INTO idempotency_records
           (tenant_id, idempotency_key, user_id, request_hash, response_status, response_body)
           VALUES (?, ?, ?, ?, ?, ?)`,
      ).bind(
        user.tenant.id,
        idempotencyKey,
        user.id,
        JSON.stringify(body),
        201,
        JSON.stringify(response),
      ),
    );
    try {
      await context.env.DB.batch(statements);
    } catch {
      const completed = await context.env.DB.prepare(
        "SELECT response_status, response_body FROM idempotency_records WHERE idempotency_key = ? AND tenant_id = ?",
      )
        .bind(idempotencyKey, user.tenant.id)
        .first<{ response_status: number; response_body: string }>();
      if (completed)
        return context.json(
          JSON.parse(completed.response_body),
          completed.response_status as 201,
        );
      throw new ApiError(
        409,
        "MOVEMENT_CONFLICT",
        "機材移動を確定できませんでした。",
      );
    }
    return context.json(response, 201);
  });

  app.get("/api/v1/labels/preview", async (context) => {
    const user = await requireWorkerUser(
      context.env.DB,
      context.req.header("Cookie"),
    );
    const ids = (context.req.query("asset_ids") ?? "")
      .split(",")
      .map(Number)
      .filter((id) => Number.isSafeInteger(id) && id > 0);
    if (!ids.length || ids.length > 100)
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "1〜100件の機材を選択してください。",
      );
    const rows = await context.env.DB.prepare(
      `SELECT id,asset_code,name,short_name,qr_token FROM assets WHERE id IN (${ids.map(() => "?").join(",")}) AND tenant_id = ? AND archived_at IS NULL ORDER BY asset_code`,
    )
      .bind(...ids, user.tenant.id)
      .all<Record<string, unknown>>();
    if ((rows.results?.length ?? 0) !== new Set(ids).size)
      throw new ApiError(
        404,
        "ASSET_NOT_FOUND",
        "選択した機材の一部が見つかりません。",
      );
    return context.json({
      items: (rows.results ?? []).map((row) => ({
        ...row,
        qr_url: `${new URL(context.req.url).origin}/?tenant=${encodeURIComponent(user.tenant.tenant_code)}&asset_token=${encodeURIComponent(String(row.qr_token))}`,
      })),
    });
  });
  app.post("/api/v1/labels/print", async (context) => {
    const user = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "assets.manage",
    );
    const body = await readBody(context.req.raw);
    if (
      !Array.isArray(body.asset_ids) ||
      !body.asset_ids.length ||
      body.asset_ids.length > 100 ||
      body.asset_ids.some((id) => !Number.isSafeInteger(id) || Number(id) < 1)
    )
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "1〜100件の機材を選択してください。",
      );
    const ids = [...new Set(body.asset_ids.map(Number))];
    const found = await context.env.DB.prepare(
      `SELECT id FROM assets WHERE id IN (${ids.map(() => "?").join(",")}) AND tenant_id = ? AND archived_at IS NULL`,
    )
      .bind(...ids, user.tenant.id)
      .all();
    if ((found.results?.length ?? 0) !== ids.length)
      throw new ApiError(
        404,
        "ASSET_NOT_FOUND",
        "選択した機材の一部が見つかりません。",
      );
    await context.env.DB.batch([
      ...ids.map((id) =>
        context.env.DB.prepare(
          "INSERT INTO label_print_logs (tenant_id,asset_id,printed_by_user_id) VALUES (?,?,?)",
        ).bind(user.tenant.id, id, user.id),
      ),
      workerAudit(
        context.env.DB,
        user.id,
        "print_asset_labels",
        "asset_label",
        ids.join(","),
      ),
    ]);
    return context.json({ printed_asset_ids: ids }, 201);
  });
  app.get("/api/v1/label-print-logs", async (context) => {
    const user = await requireWorkerPermission(
      context.env.DB,
      context.req.header("Cookie"),
      "assets.manage",
    );
    const rows = await context.env.DB.prepare(
      "SELECT lp.id,lp.asset_id,a.asset_code,a.name,lp.printed_by_user_id,u.display_name AS printed_by,lp.created_at FROM label_print_logs lp JOIN assets a ON a.id=lp.asset_id LEFT JOIN users u ON u.id=lp.printed_by_user_id WHERE lp.tenant_id = ? AND a.tenant_id = ? ORDER BY lp.created_at DESC LIMIT 200",
    )
      .bind(user.tenant.id, user.tenant.id)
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
};
