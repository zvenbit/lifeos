export type LifeArea = "work" | "task" | "life" | "skill" | "investment" | "finance" | "knowledge";
export type LifeEntity = "project" | "meeting" | "work_log" | "task" | "routine_template" | "routine_completion" | "habit" | "health_record" | "contact" | "hobby" | "skill" | "holding" | "investment_transaction" | "bill" | "account" | "note" | "knowledge_source" | "attachment";

export interface BaseEntity {
  id: string;
  userId: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
  version: number;
  deviceId: string;
}

export interface Project extends BaseEntity { entity: "project"; name: string; description: string; status: "planned" | "active" | "paused" | "done"; progress: number; }
export interface Meeting extends BaseEntity { entity: "meeting"; title: string; projectId?: string; startsAt: string; attendees: string[]; decisions: string; actionItems: string[]; }
export interface WorkLog extends BaseEntity { entity: "work_log"; date: string; output: string; problems: string; nextPlan: string; tags: string[]; durationMinutes?: number; }
export interface Task extends BaseEntity { entity: "task"; title: string; projectId?: string; project: string; done: boolean; priority: "high" | "medium" | "low"; status: "inbox" | "next" | "waiting" | "someday"; startAt?: string; dueAt?: string; remindAt?: string; tags: string[]; attachmentIds: string[]; recurrence?: string; }
export interface RoutineTemplate extends BaseEntity { entity: "routine_template"; name: string; time: string; category: string; archivedAt?: string; }
export interface RoutineCompletion extends BaseEntity { entity: "routine_completion"; routineId: string; date: string; completedAt: string; }
export interface Habit extends BaseEntity { entity: "habit"; name: string; }
export interface HealthRecord extends BaseEntity { entity: "health_record"; metric: string; value: number; unit: string; recordedAt: string; note?: string; }
export interface Contact extends BaseEntity { entity: "contact"; name: string; relation: string; lastContactAt?: string; nextContactAt?: string; note?: string; }
export interface HobbyItem extends BaseEntity { entity: "hobby"; title: string; kind: string; status: "wishlist" | "active" | "done" | "saved"; note?: string; rating?: number; }
export interface Skill extends BaseEntity { entity: "skill"; name: string; level: number; description: string; permissions: string[]; }
export interface Holding extends BaseEntity { entity: "holding"; symbol: string; name: string; quantity: number; cost: number; price: number; currency: string; }
export interface InvestmentTransaction extends BaseEntity { entity: "investment_transaction"; holdingId?: string; kind: "buy" | "sell" | "dividend"; amount: number; fee: number; occurredAt: string; note?: string; }
export interface Bill extends BaseEntity { entity: "bill"; title: string; kind: "income" | "expense"; amount: number; category: string; accountId?: string; occurredAt: string; note?: string; }
export interface Account extends BaseEntity { entity: "account"; name: string; kind: string; balance: number; currency: string; }
export interface Note extends BaseEntity { entity: "note"; title: string; content: string; tags: string[]; sourceId?: string; attachmentIds: string[]; }
export interface KnowledgeSource extends BaseEntity { entity: "knowledge_source"; name: string; kind: "local" | "notion" | "yuque" | "web"; readOnly: boolean; }
export interface Attachment extends BaseEntity { entity: "attachment"; ownerEntity: LifeEntity; ownerId: string; name: string; mimeType: string; size: number; checksum?: string; }

export type DomainEntity = Project | Meeting | WorkLog | Task | RoutineTemplate | RoutineCompletion | Habit | HealthRecord | Contact | HobbyItem | Skill | Holding | InvestmentTransaction | Bill | Account | Note | KnowledgeSource | Attachment;
export type EntityOf<K extends LifeEntity> = Extract<DomainEntity, { entity: K }>;
export type CreateInput<T extends BaseEntity> = Omit<T, keyof BaseEntity> & Partial<Pick<BaseEntity, "id" | "userId" | "deviceId">>;
export type UpdateInput<T extends BaseEntity> = Partial<Omit<T, keyof BaseEntity | "entity">>;

export interface Query<T> { includeDeleted?: boolean; predicate?: (record: T) => boolean; }
export interface Repository<T extends BaseEntity> {
  list(query?: Query<T>): Promise<T[]>;
  get(id: string): Promise<T | null>;
  create(input: CreateInput<T>): Promise<T>;
  update(id: string, input: UpdateInput<T>): Promise<T>;
  remove(id: string): Promise<void>;
  restore(id: string): Promise<T>;
}

export interface SyncEnvelope<T extends BaseEntity = BaseEntity> { record: T; changeId: string; }

export function isBaseEntity(value: unknown): value is BaseEntity {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return typeof record.id === "string" && typeof record.userId === "string" && typeof record.deviceId === "string"
    && typeof record.createdAt === "string" && typeof record.updatedAt === "string" && typeof record.version === "number";
}
