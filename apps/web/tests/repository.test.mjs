import assert from "node:assert/strict";
import test from "node:test";
import { MemoryRepository } from "../data/repositories/repository.ts";

const defaults = { userId: "user-1", deviceId: "device-1", now: () => "2026-07-18T00:00:00.000Z", id: () => "task-1" };

test("memory repository supports versioned CRUD, tombstones and restore", async () => {
  const repository = new MemoryRepository(defaults);
  const created = await repository.create({ entity: "task", title: "测试任务", project: "收集箱", done: false, priority: "medium", status: "inbox", tags: [], attachmentIds: [] });
  assert.equal(created.version, 1);
  const updated = await repository.update(created.id, { title: "已更新" });
  assert.equal(updated.version, 2);
  await repository.remove(created.id);
  assert.deepEqual(await repository.list(), []);
  assert.equal((await repository.list({ includeDeleted: true })).length, 1);
  const restored = await repository.restore(created.id);
  assert.equal(restored.deletedAt, undefined);
  assert.equal((await repository.list()).length, 1);
});
