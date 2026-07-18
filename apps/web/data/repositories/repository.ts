import type { BaseEntity, CreateInput, Query, Repository, UpdateInput } from "@lifeos/db";

export interface RepositoryDefaults { userId: string; deviceId: string; now?: () => string; id?: () => string; }

function materialize<T extends BaseEntity>(input: CreateInput<T>, defaults: RepositoryDefaults): T {
  const now = (defaults.now ?? (() => new Date().toISOString()))();
  return { ...input, id: input.id ?? (defaults.id ?? (() => crypto.randomUUID()))(), userId: input.userId ?? defaults.userId, deviceId: input.deviceId ?? defaults.deviceId, createdAt: now, updatedAt: now, version: 1 } as T;
}

export class MemoryRepository<T extends BaseEntity> implements Repository<T> {
  private records = new Map<string, T>();
  private readonly defaults: RepositoryDefaults;
  constructor(defaults: RepositoryDefaults, initial: T[] = []) { this.defaults = defaults; initial.forEach((record) => this.records.set(record.id, record)); }
  async list(query?: Query<T>) { return [...this.records.values()].filter((record) => (query?.includeDeleted || !record.deletedAt) && (!query?.predicate || query.predicate(record))).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)); }
  async get(id: string) { return this.records.get(id) ?? null; }
  async create(input: CreateInput<T>) { const record = materialize(input, this.defaults); this.records.set(record.id, record); return record; }
  async update(id: string, input: UpdateInput<T>) { const current = this.records.get(id); if (!current) throw new Error(`Record ${id} not found`); const record = { ...current, ...input, updatedAt: (this.defaults.now ?? (() => new Date().toISOString()))(), version: current.version + 1 }; this.records.set(id, record); return record; }
  async remove(id: string) { await this.update(id, { deletedAt: (this.defaults.now ?? (() => new Date().toISOString()))() } as UpdateInput<T>); }
  async restore(id: string) { return this.update(id, { deletedAt: undefined } as UpdateInput<T>); }
}

export class IndexedDbRepository<T extends BaseEntity> implements Repository<T> {
  private readonly storeName: string;
  private readonly defaults: RepositoryDefaults;
  private readonly databaseName: string;
  private readonly databaseVersion: number;
  constructor(storeName: string, defaults: RepositoryDefaults, databaseName = "lifeos", databaseVersion = 1) { this.storeName = storeName; this.defaults = defaults; this.databaseName = databaseName; this.databaseVersion = databaseVersion; }
  private open() { return new Promise<IDBDatabase>((resolve, reject) => { const request = indexedDB.open(this.databaseName, this.databaseVersion); request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(this.storeName)) request.result.createObjectStore(this.storeName, { keyPath: "id" }); }; request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); }); }
  private async transact<R>(mode: IDBTransactionMode, operation: (store: IDBObjectStore, resolve: (value: R) => void, reject: (reason?: unknown) => void) => void) { const db = await this.open(); return new Promise<R>((resolve, reject) => { const transaction = db.transaction(this.storeName, mode); operation(transaction.objectStore(this.storeName), resolve, reject); transaction.oncomplete = () => db.close(); transaction.onerror = () => reject(transaction.error); }); }
  async list(query?: Query<T>) { const records = await this.transact<T[]>("readonly", (store, resolve, reject) => { const request = store.getAll(); request.onsuccess = () => resolve(request.result as T[]); request.onerror = () => reject(request.error); }); return records.filter((record) => (query?.includeDeleted || !record.deletedAt) && (!query?.predicate || query.predicate(record))).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)); }
  async get(id: string) { return this.transact<T | null>("readonly", (store, resolve, reject) => { const request = store.get(id); request.onsuccess = () => resolve((request.result as T | undefined) ?? null); request.onerror = () => reject(request.error); }); }
  async create(input: CreateInput<T>) { const record = materialize(input, this.defaults); await this.transact<void>("readwrite", (store, resolve, reject) => { const request = store.add(record); request.onsuccess = () => resolve(); request.onerror = () => reject(request.error); }); return record; }
  async update(id: string, input: UpdateInput<T>) { const current = await this.get(id); if (!current) throw new Error(`Record ${id} not found`); const record = { ...current, ...input, updatedAt: (this.defaults.now ?? (() => new Date().toISOString()))(), version: current.version + 1 }; await this.transact<void>("readwrite", (store, resolve, reject) => { const request = store.put(record); request.onsuccess = () => resolve(); request.onerror = () => reject(request.error); }); return record; }
  async remove(id: string) { await this.update(id, { deletedAt: (this.defaults.now ?? (() => new Date().toISOString()))() } as UpdateInput<T>); }
  async restore(id: string) { return this.update(id, { deletedAt: undefined } as UpdateInput<T>); }
}
