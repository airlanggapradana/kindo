CREATE TABLE IF NOT EXISTS api_rate_limits (
  bucket_key text NOT NULL,
  window_kind text NOT NULL CHECK (window_kind IN ('minute', 'day')),
  window_id bigint NOT NULL,
  hit_count integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (bucket_key, window_kind, window_id)
);

CREATE INDEX IF NOT EXISTS api_rate_limits_updated_at_idx
  ON api_rate_limits (updated_at);

GRANT SELECT, INSERT, UPDATE, DELETE ON api_rate_limits TO rusdi_runtime;
