ALTER TABLE stocktakes ADD COLUMN request_token TEXT;
CREATE UNIQUE INDEX stocktakes_request_token_unique
  ON stocktakes(request_token)
  WHERE request_token IS NOT NULL;
