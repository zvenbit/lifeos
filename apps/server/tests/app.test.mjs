import assert from "node:assert/strict";
import test from "node:test";
import { createApp } from "../dist/app.js";
import { MemoryStore } from "../dist/store.js";

const config = {
  tokens: { "token-a": "user-a", "token-b": "user-b" },
  allowedOrigins: ["https://lifeos.example"],
  maxBodyBytes: 10_000,
  rateLimit: 100,
  production: true,
};

const request = (app, path, token, body, extra = {}) => app.request(path, {
  method: body === undefined ? "GET" : "POST",
  headers: { authorization: token ? `Bearer ${token}` : "", "content-type": "application/json", ...extra },
  body: body === undefined ? undefined : JSON.stringify(body),
});

const change = (changeId, id = "task-1") => ({
  changeId,
  id,
  entity: "task",
  operation: "upsert",
  deviceId: "device-1",
  updatedAt: "2026-07-18T00:00:00.000Z",
  data: { title: "test" },
});

test("health is public but sync endpoints require authentication", async () => {
  const app = createApp(new MemoryStore(), config);
  assert.equal((await app.request("/health")).status, 200);
  assert.equal((await request(app, "/v1/devices")).status, 401);
});

test("users cannot read each other's devices or changes", async () => {
  const app = createApp(new MemoryStore(), config);
  const pushed = await request(app, "/v1/sync/push", "token-a", { deviceId: "device-1", changes: [change("change-1")] });
  assert.equal(pushed.status, 200);
  assert.equal((await pushed.json()).accepted, 1);

  const devicesB = await (await request(app, "/v1/devices", "token-b")).json();
  assert.deepEqual(devicesB.devices, []);
  const pullB = await (await request(app, "/v1/sync/pull", "token-b", { deviceId: "device-b" })).json();
  assert.deepEqual(pullB.changes, []);
});

test("changeId makes retries idempotent", async () => {
  const app = createApp(new MemoryStore(), config);
  const payload = { deviceId: "device-1", changes: [change("same-change")] };
  await request(app, "/v1/sync/push", "token-a", payload);
  const retried = await (await request(app, "/v1/sync/push", "token-a", payload)).json();
  assert.equal(retried.accepted, 0);
  assert.equal(retried.duplicates, 1);
});

test("invalid origins receive no CORS access header", async () => {
  const app = createApp(new MemoryStore(), config);
  const rejected = await request(app, "/v1/devices", "token-a", undefined, { origin: "https://evil.example" });
  assert.equal(rejected.headers.get("access-control-allow-origin"), null);
  const allowed = await request(app, "/v1/devices", "token-a", undefined, { origin: "https://lifeos.example" });
  assert.equal(allowed.headers.get("access-control-allow-origin"), "https://lifeos.example");
});

test("request validation rejects missing changeId and device spoofing", async () => {
  const app = createApp(new MemoryStore(), config);
  const missingChangeId = { ...change("unused") };
  delete missingChangeId.changeId;
  assert.equal((await request(app, "/v1/sync/push", "token-a", { deviceId: "device-1", changes: [missingChangeId] })).status, 400);
  assert.equal((await request(app, "/v1/sync/push", "token-a", { deviceId: "other-device", changes: [change("change-2")] })).status, 400);
});

test("body size and per-user rate limits are enforced", async () => {
  const app = createApp(new MemoryStore(), { ...config, maxBodyBytes: 5, rateLimit: 1 });
  assert.equal((await request(app, "/v1/devices", "token-a")).status, 200);
  assert.equal((await request(app, "/v1/devices", "token-a")).status, 429);
  assert.equal((await request(app, "/v1/sync/pull", "token-b", { deviceId: "device-b" })).status, 413);
});
