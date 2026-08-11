ALTER TABLE purchase_requests ADD COLUMN request_token TEXT;
CREATE UNIQUE INDEX purchase_requests_request_token_unique
  ON purchase_requests(request_token)
  WHERE request_token IS NOT NULL;

ALTER TABLE assets ADD COLUMN acquisition_token TEXT;
CREATE UNIQUE INDEX assets_acquisition_token_unique
  ON assets(acquisition_token)
  WHERE acquisition_token IS NOT NULL;

ALTER TABLE receipts ADD COLUMN request_token TEXT;
ALTER TABLE receipts ADD COLUMN request_hash TEXT;
CREATE UNIQUE INDEX receipts_request_token_unique
  ON receipts(request_token)
  WHERE request_token IS NOT NULL;
