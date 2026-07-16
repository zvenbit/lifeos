CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  last_seen_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS sync_changes (
  sequence BIGSERIAL PRIMARY KEY,
  id TEXT NOT NULL,
  entity TEXT NOT NULL,
  operation TEXT NOT NULL CHECK (operation IN ('upsert', 'delete')),
  device_id TEXT NOT NULL REFERENCES devices(id),
  updated_at TIMESTAMPTZ NOT NULL,
  data JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS sync_changes_sequence_idx ON sync_changes(sequence);
CREATE INDEX IF NOT EXISTS sync_changes_record_idx ON sync_changes(entity, id, sequence DESC);
