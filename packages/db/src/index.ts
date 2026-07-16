export type LifeArea = "work" | "task" | "life" | "skill" | "investment" | "finance" | "knowledge";

export type LifeEntity = "project" | "meeting" | "work_log" | "task" | "habit" | "health_record" | "contact" | "hobby" | "skill" | "holding" | "transaction" | "bill" | "account" | "note" | "knowledge_source";

export interface LifeRecord {
  id: string;
  area: LifeArea;
  entity?: LifeEntity;
  title: string;
  createdAt: string;
  updatedAt: string;
  deviceId: string;
}

export interface SyncEnvelope<T extends LifeRecord = LifeRecord> {
  record: T;
  deletedAt?: string;
  version: number;
}
