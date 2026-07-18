-- Upgrade databases created by the original single-user schema. Every statement
-- is safe to run against a database that already uses the new 001 schema.
ALTER TABLE devices ADD COLUMN IF NOT EXISTS user_id TEXT;
UPDATE devices SET user_id = 'legacy-user' WHERE user_id IS NULL;
ALTER TABLE devices ALTER COLUMN user_id SET NOT NULL;

ALTER TABLE sync_changes ADD COLUMN IF NOT EXISTS user_id TEXT;
ALTER TABLE sync_changes ADD COLUMN IF NOT EXISTS change_id TEXT;
ALTER TABLE sync_changes ADD COLUMN IF NOT EXISTS received_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
UPDATE sync_changes SET user_id = 'legacy-user' WHERE user_id IS NULL;
UPDATE sync_changes SET change_id = 'legacy-' || sequence::text WHERE change_id IS NULL;
ALTER TABLE sync_changes ALTER COLUMN user_id SET NOT NULL;
ALTER TABLE sync_changes ALTER COLUMN change_id SET NOT NULL;

DO $$
DECLARE constraint_name TEXT;
BEGIN
  FOR constraint_name IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'sync_changes'::regclass AND contype = 'f'
  LOOP
    EXECUTE format('ALTER TABLE sync_changes DROP CONSTRAINT %I', constraint_name);
  END LOOP;

  FOR constraint_name IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'devices'::regclass AND contype = 'p'
  LOOP
    EXECUTE format('ALTER TABLE devices DROP CONSTRAINT %I', constraint_name);
  END LOOP;
END $$;

DO $$ BEGIN
  ALTER TABLE devices ADD CONSTRAINT devices_pkey PRIMARY KEY (user_id, id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE sync_changes ADD CONSTRAINT sync_changes_user_change_key UNIQUE (user_id, change_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE sync_changes ADD CONSTRAINT sync_changes_user_device_fkey
    FOREIGN KEY (user_id, device_id) REFERENCES devices(user_id, id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DROP INDEX IF EXISTS sync_changes_record_idx;
CREATE INDEX IF NOT EXISTS sync_changes_user_cursor_idx ON sync_changes(user_id, sequence);
CREATE INDEX IF NOT EXISTS sync_changes_record_idx ON sync_changes(user_id, entity, id, sequence DESC);
