import type { Pool } from "pg";
import type { Device, PullRequest, PushRequest, SyncChange, SyncChangeWithCursor } from "./types.js";

export interface SyncStore {
  registerDevice(device: Device): Promise<Device>;
  listDevices(): Promise<Device[]>;
  push(request: PushRequest): Promise<{ accepted: number; conflicts: string[]; cursor: string }>;
  pull(request: PullRequest): Promise<{ cursor: string; changes: SyncChangeWithCursor[] }>;
  close?(): Promise<void>;
}

function compareChanges(left: SyncChange, right: SyncChange) {
  if (left.updatedAt !== right.updatedAt) return left.updatedAt > right.updatedAt ? 1 : -1;
  return left.deviceId === right.deviceId ? 0 : left.deviceId > right.deviceId ? 1 : -1;
}

export class MemoryStore implements SyncStore {
  private sequence = 0;
  private readonly records = new Map<string, SyncChangeWithCursor>();
  private readonly devices = new Map<string, Device>();

  async registerDevice(device: Device) {
    this.devices.set(device.id, device);
    return device;
  }

  async listDevices() {
    return [...this.devices.values()].sort((left, right) => right.lastSeenAt.localeCompare(left.lastSeenAt));
  }

  async push(request: PushRequest) {
    const conflicts: string[] = [];
    let accepted = 0;
    for (const change of request.changes) {
      const key = `${change.entity}:${change.id}`;
      const existing = this.records.get(key);
      if (existing && compareChanges(change, existing) < 0) {
        conflicts.push(change.id);
        continue;
      }
      this.sequence += 1;
      this.records.set(key, { ...change, cursor: String(this.sequence) });
      accepted += 1;
    }
    await this.registerDevice({ id: request.deviceId, name: request.deviceId, lastSeenAt: new Date().toISOString() });
    return { accepted, conflicts, cursor: String(this.sequence) };
  }

  async pull(request: PullRequest) {
    const cursor = Number.parseInt(request.cursor ?? "0", 10) || 0;
    const limit = Math.min(Math.max(request.limit ?? 100, 1), 500);
    const changes = [...this.records.values()]
      .filter((change) => Number.parseInt(change.cursor, 10) > cursor && change.deviceId !== request.deviceId)
      .sort((left, right) => Number.parseInt(left.cursor, 10) - Number.parseInt(right.cursor, 10))
      .slice(0, limit);
    return { cursor: changes.at(-1)?.cursor ?? String(cursor), changes };
  }
}

export class PostgresStore implements SyncStore {
  constructor(private readonly pool: Pool) {}

  async registerDevice(device: Device) {
    await this.pool.query(
      `INSERT INTO devices (id, name, last_seen_at) VALUES ($1, $2, $3)
       ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, last_seen_at = EXCLUDED.last_seen_at`,
      [device.id, device.name, device.lastSeenAt],
    );
    return device;
  }

  async listDevices() {
    const result = await this.pool.query<Device>("SELECT id, name, last_seen_at AS \"lastSeenAt\" FROM devices ORDER BY last_seen_at DESC");
    return result.rows;
  }

  async push(request: PushRequest) {
    const conflicts: string[] = [];
    let accepted = 0;
    let cursor = "0";
    await this.registerDevice({ id: request.deviceId, name: request.deviceId, lastSeenAt: new Date().toISOString() });
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      for (const change of request.changes) {
        const current = await client.query<SyncChange>("SELECT id, entity, operation, device_id AS \"deviceId\", updated_at AS \"updatedAt\", data FROM sync_changes WHERE entity = $1 AND id = $2 ORDER BY sequence DESC LIMIT 1", [change.entity, change.id]);
        if (current.rows[0] && compareChanges(change, current.rows[0]) < 0) {
          conflicts.push(change.id);
          continue;
        }
        const inserted = await client.query<{ sequence: string }>("INSERT INTO sync_changes (id, entity, operation, device_id, updated_at, data) VALUES ($1, $2, $3, $4, $5, $6) RETURNING sequence", [change.id, change.entity, change.operation, change.deviceId, change.updatedAt, JSON.stringify(change.data ?? {})]);
        cursor = inserted.rows[0].sequence;
        accepted += 1;
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    return { accepted, conflicts, cursor };
  }

  async pull(request: PullRequest) {
    const cursor = Number.parseInt(request.cursor ?? "0", 10) || 0;
    const limit = Math.min(Math.max(request.limit ?? 100, 1), 500);
    const result = await this.pool.query<SyncChangeWithCursor>("SELECT sequence::text AS cursor, id, entity, operation, device_id AS \"deviceId\", updated_at AS \"updatedAt\", data FROM sync_changes WHERE sequence > $1 AND device_id <> $2 ORDER BY sequence ASC LIMIT $3", [cursor, request.deviceId, limit]);
    return { cursor: result.rows.at(-1)?.cursor ?? String(cursor), changes: result.rows };
  }

  async close() {
    await this.pool.end();
  }
}

export async function createStore(): Promise<SyncStore> {
  if (!process.env.DATABASE_URL) return new MemoryStore();
  const { Pool } = await import("pg");
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  await pool.query(`CREATE TABLE IF NOT EXISTS devices (id TEXT PRIMARY KEY, name TEXT NOT NULL, last_seen_at TIMESTAMPTZ NOT NULL); CREATE TABLE IF NOT EXISTS sync_changes (sequence BIGSERIAL PRIMARY KEY, id TEXT NOT NULL, entity TEXT NOT NULL, operation TEXT NOT NULL, device_id TEXT NOT NULL, updated_at TIMESTAMPTZ NOT NULL, data JSONB NOT NULL DEFAULT '{}'::jsonb); CREATE INDEX IF NOT EXISTS sync_changes_sequence_idx ON sync_changes(sequence); CREATE INDEX IF NOT EXISTS sync_changes_record_idx ON sync_changes(entity, id, sequence DESC);`);
  return new PostgresStore(pool);
}
