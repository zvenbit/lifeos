import { cors } from "hono/cors";
import { Hono } from "hono";
import type { SyncStore } from "./store.js";
import type { PullRequest, PushRequest } from "./types.js";

export function createApp(store: SyncStore) {
  const app = new Hono();
  app.use("/*", cors({ origin: process.env.CORS_ORIGIN?.split(",") ?? "*" }));

  app.get("/health", (context) => context.json({ ok: true, service: "lifeos-server", time: new Date().toISOString() }));

  app.get("/v1/devices", async (context) => context.json({ devices: await store.listDevices() }));

  app.post("/v1/sync/push", async (context) => {
    const payload = await context.req.json<PushRequest>();
    if (!payload.deviceId || !Array.isArray(payload.changes)) return context.json({ error: "deviceId and changes are required" }, 400);
    return context.json(await store.push(payload));
  });

  app.post("/v1/sync/pull", async (context) => {
    const payload = await context.req.json<PullRequest>();
    if (!payload.deviceId) return context.json({ error: "deviceId is required" }, 400);
    return context.json(await store.pull(payload));
  });

  app.post("/v1/ai/run", async (context) => context.json({ error: "AI provider is not configured", code: "AI_NOT_CONFIGURED" }, 501));

  app.notFound((context) => context.json({ error: "not_found" }, 404));
  app.onError((error, context) => context.json({ error: "internal_error", message: error.message }, 500));
  return app;
}
