ALTER TABLE reservations ADD COLUMN request_token TEXT;
CREATE UNIQUE INDEX reservations_request_token_unique
  ON reservations(request_token)
  WHERE request_token IS NOT NULL;
