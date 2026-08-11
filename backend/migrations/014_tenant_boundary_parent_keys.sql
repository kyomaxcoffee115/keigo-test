-- D1はCREATE TRIGGERの実行を受け付けないため、複合外部キーの親側キーを用意する。
CREATE UNIQUE INDEX users_tenant_id_unique ON users(tenant_id,id);
CREATE UNIQUE INDEX categories_tenant_id_unique ON categories(tenant_id,id);
CREATE UNIQUE INDEX projects_tenant_id_unique ON projects(tenant_id,id);
CREATE UNIQUE INDEX departments_tenant_id_unique ON departments(tenant_id,id);
CREATE UNIQUE INDEX suppliers_tenant_id_unique ON suppliers(tenant_id,id);
CREATE UNIQUE INDEX reservations_tenant_id_unique ON reservations(tenant_id,id);
CREATE UNIQUE INDEX stocktakes_tenant_id_unique ON stocktakes(tenant_id,id);
CREATE UNIQUE INDEX budgets_tenant_id_unique ON budgets(tenant_id,id);
CREATE UNIQUE INDEX purchase_requests_tenant_id_unique ON purchase_requests(tenant_id,id);
CREATE UNIQUE INDEX planned_assets_tenant_id_unique ON planned_assets(tenant_id,id);
CREATE UNIQUE INDEX purchase_orders_tenant_id_unique ON purchase_orders(tenant_id,id);
