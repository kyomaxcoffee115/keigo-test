CREATE TABLE checkout_inspections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reservation_id INTEGER NOT NULL REFERENCES reservations(id) ON DELETE RESTRICT,
  asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE RESTRICT,
  is_planned INTEGER NOT NULL CHECK (is_planned IN (0, 1)),
  notes TEXT NOT NULL DEFAULT '',
  inspected_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX checkout_inspections_reservation_index
  ON checkout_inspections (reservation_id, created_at);
CREATE INDEX stocktake_scans_stocktake_code_index
  ON stocktake_scans (stocktake_id, scanned_code, created_at);
CREATE INDEX discrepancies_stocktake_resolved_index
  ON discrepancies (stocktake_id, resolved_at);
