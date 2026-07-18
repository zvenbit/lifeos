CREATE TABLE IF NOT EXISTS devices (
  user_id TEXT NOT NULL,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  last_seen_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (user_id, id)
);

CREATE TABLE IF NOT EXISTS sync_changes (
  sequence BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL,
  change_id TEXT NOT NULL,
  id TEXT NOT NULL,
  entity TEXT NOT NULL,
  operation TEXT NOT NULL CHECK (operation IN ('upsert', 'delete')),
  device_id TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (user_id, change_id),
  FOREIGN KEY (user_id, device_id) REFERENCES devices(user_id, id)
);

CREATE INDEX IF NOT EXISTS sync_changes_user_cursor_idx ON sync_changes(user_id, sequence);
CREATE INDEX IF NOT EXISTS sync_changes_record_idx ON sync_changes(user_id, entity, id, sequence DESC);
