ALTER TABLE budgets ADD COLUMN comparison_group TEXT NOT NULL DEFAULT '';
ALTER TABLE budgets ADD COLUMN cost_category TEXT NOT NULL DEFAULT '';
ALTER TABLE budgets ADD COLUMN parameters_json TEXT NOT NULL DEFAULT '{}';
CREATE INDEX budgets_comparison_index ON budgets(comparison_group, fiscal_year, department_id);
