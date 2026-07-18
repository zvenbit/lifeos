import type { Pool } from "pg";
import type { Device, PullRequest, PushRequest, SyncChange, SyncChangeWithCursor } from "./types.js";

export interface PushResult {
  accepted: number;
  duplicates: number;
  conflicts: string[];
  cursor: string;
}

export interface SyncStore {
  registerDevice(userId: string, device: Device): Promise<Device>;
  listDevices(userId: string): Promise<Device[]>;
  push(userId: string, request: PushRequest): Promise<PushResult>;
  pull(userId: string, request: PullRequest): Promise<{ cursor: string; changes: SyncChangeWithCursor[] }>;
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
  private readonly changeIds = new Set<string>();

  async registerDevice(userId: string, device: Device) {
    this.devices.set(`${userId}:${device.id}`, device);
    return device;
  }

  async listDevices(userId: string) {
    return [...this.devices.entries()]
      .filter(([key]) => key.startsWith(`${userId}:`))
      .map(([, device]) => device)
      .sort((left, right) => right.lastSeenAt.localeCompare(left.lastSeenAt));
  }

  async push(userId: string, request: PushRequest) {
    const conflicts: string[] = [];
    let accepted = 0;
    let duplicates = 0;
    for (const change of request.changes) {
      const changeKey = `${userId}:${change.changeId}`;
      if (this.changeIds.has(changeKey)) {
        duplicates += 1;
        continue;
      }
      const key = `${userId}:${change.entity}:${change.id}`;
      const existing = this.records.get(key);
      if (existing && compareChanges(change, existing) < 0) {
        conflicts.push(change.id);
        continue;
      }
      this.sequence += 1;
      this.records.set(key, { ...change, cursor: String(this.sequence) });
      this.changeIds.add(changeKey);
      accepted += 1;
    }
    await this.registerDevice(userId, { id: request.deviceId, name: request.deviceId, lastSeenAt: new Date().toISOString() });
    return { accepted, duplicates, conflicts, cursor: String(this.sequence) };
  }

  async pull(userId: string, request: PullRequest) {
    const cursor = Number.parseInt(request.cursor ?? "0", 10) || 0;
    const limit = Math.min(Math.max(request.limit ?? 100, 1), 500);
    const changes = [...this.records.entries()]
      .filter(([key]) => key.startsWith(`${userId}:`))
      .map(([, change]) => change)
      .filter((change) => Number.parseInt(change.cursor, 10) > cursor && change.deviceId !== request.deviceId)
      .sort((left, right) => Number.parseInt(left.cursor, 10) - Number.parseInt(right.cursor, 10))
      .slice(0, limit);
    return { cursor: changes.at(-1)?.cursor ?? String(cursor), changes };
  }
}

export class PostgresStore implements SyncStore {
  constructor(private readonly pool: Pool) {}

  async registerDevice(userId: string, device: Device) {
    await this.pool.query(
      `INSERT INTO devices (user_id, id, name, last_seen_at) VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, id) DO UPDATE SET name = EXCLUDED.name, last_seen_at = EXCLUDED.last_seen_at`,
      [userId, device.id, device.name, device.lastSeenAt],
    );
    return device;
  }

  async listDevices(userId: string) {
    const result = await this.pool.query<Device>("SELECT id, name, last_seen_at AS \"lastSeenAt\" FROM devices WHERE user_id = $1 ORDER BY last_seen_at DESC", [userId]);
    return result.rows;
  }

  async push(userId: string, request: PushRequest) {
    const conflicts: string[] = [];
    let accepted = 0;
    let duplicates = 0;
    let cursor = "0";
    await this.registerDevice(userId, { id: request.deviceId, name: request.deviceId, lastSeenAt: new Date().toISOString() });
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      for (const change of request.changes) {
        const seen = await client.query("SELECT 1 FROM sync_changes WHERE user_id = $1 AND change_id = $2", [userId, change.changeId]);
        if (seen.rowCount) { duplicates += 1; continue; }
        const current = await client.query<SyncChange>("SELECT change_id AS \"changeId\", id, entity, operation, device_id AS \"deviceId\", updated_at AS \"updatedAt\", data FROM sync_changes WHERE user_id = $1 AND entity = $2 AND id = $3 ORDER BY sequence DESC LIMIT 1", [userId, change.entity, change.id]);
        if (current.rows[0] && compareChanges(change, current.rows[0]) < 0) {
          conflicts.push(change.id);
          continue;
        }
        const inserted = await client.query<{ sequence: string }>("INSERT INTO sync_changes (user_id, change_id, id, entity, operation, device_id, updated_at, data) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (user_id, change_id) DO NOTHING RETURNING sequence", [userId, change.changeId, change.id, change.entity, change.operation, change.deviceId, change.updatedAt, JSON.stringify(change.data ?? {})]);
        if (!inserted.rows[0]) { duplicates += 1; continue; }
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
    return { accepted, duplicates, conflicts, cursor };
  }

  async pull(userId: string, request: PullRequest) {
    const cursor = Number.parseInt(request.cursor ?? "0", 10) || 0;
    const limit = Math.min(Math.max(request.limit ?? 100, 1), 500);
    const result = await this.pool.query<SyncChangeWithCursor>("SELECT sequence::text AS cursor, change_id AS \"changeId\", id, entity, operation, device_id AS \"deviceId\", updated_at AS \"updatedAt\", data FROM sync_changes WHERE user_id = $1 AND sequence > $2 AND device_id <> $3 ORDER BY sequence ASC LIMIT $4", [userId, cursor, request.deviceId, limit]);
    return { cursor: result.rows.at(-1)?.cursor ?? String(cursor), changes: result.rows };
  }

  async close() {
    await this.pool.end();
  }
}

export async function createStore(): Promise<SyncStore> {
  if (!process.env.DATABASE_URL) return new MemoryStore();
  const { Pool } = await import("pg");
  return new PostgresStore(new Pool({ connectionString: process.env.DATABASE_URL }));
}
