export type SyncOperation = "upsert" | "delete";

export interface SyncChange {
  changeId: string;
  id: string;
  entity: string;
  operation: SyncOperation;
  deviceId: string;
  updatedAt: string;
  version?: number;
  data?: Record<string, unknown>;
}

export interface PushRequest {
  deviceId: string;
  changes: SyncChange[];
}

export interface PullRequest {
  deviceId: string;
  cursor?: string;
  limit?: number;
}

export interface SyncChangeWithCursor extends SyncChange {
  cursor: string;
}

export interface Device {
  id: string;
  name: string;
  lastSeenAt: string;
}
