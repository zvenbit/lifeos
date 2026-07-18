import { randomUUID, timingSafeEqual } from "node:crypto";
import { cors } from "hono/cors";
import { bodyLimit } from "hono/body-limit";
import { Hono } from "hono";
import type { SyncStore } from "./store.js";
import type { PullRequest, PushRequest, SyncChange } from "./types.js";

export interface AppConfig {
  tokens: Record<string, string>;
  allowedOrigins: string[];
  maxBodyBytes: number;
  rateLimit: number;
  production: boolean;
}

function parseTokens(value = "") {
  return Object.fromEntries(value.split(",").map((entry) => entry.trim()).filter(Boolean).map((entry) => {
    const separator = entry.indexOf(":");
    if (separator < 1) throw new Error("LIFEOS_API_TOKENS must use token:userId entries");
    return [entry.slice(0, separator), entry.slice(separator + 1)];
  }));
}

export function loadConfig(environment = process.env): AppConfig {
  const production = environment.NODE_ENV === "production";
  const tokens = parseTokens(environment.LIFEOS_API_TOKENS);
  const allowedOrigins = (environment.CORS_ORIGIN ?? "").split(",").map((origin) => origin.trim()).filter(Boolean);
  if (production && Object.keys(tokens).length === 0) throw new Error("LIFEOS_API_TOKENS is required in production");
  if (production && allowedOrigins.length === 0) throw new Error("CORS_ORIGIN is required in production");
  return {
    tokens,
    allowedOrigins,
    maxBodyBytes: Number.parseInt(environment.MAX_BODY_BYTES ?? "1048576", 10),
    rateLimit: Number.parseInt(environment.RATE_LIMIT_PER_MINUTE ?? "120", 10),
    production,
  };
}

function safeEqual(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

function isChange(value: unknown): value is SyncChange {
  if (!value || typeof value !== "object") return false;
  const change = value as Record<string, unknown>;
  return typeof change.changeId === "string" && change.changeId.length > 0
    && typeof change.id === "string" && change.id.length > 0
    && typeof change.entity === "string" && change.entity.length > 0
    && (change.operation === "upsert" || change.operation === "delete")
    && typeof change.deviceId === "string" && typeof change.updatedAt === "string"
    && !Number.isNaN(Date.parse(change.updatedAt));
}

export function createApp(store: SyncStore, config = loadConfig()) {
  const app = new Hono<{ Variables: { userId: string; requestId: string } }>();
  const requests = new Map<string, { minute: number; count: number }>();
  let rateLimitMinute = Math.floor(Date.now() / 60_000);

  app.use("/*", async (context, next) => {
    const requestId = context.req.header("x-request-id")?.slice(0, 128) || randomUUID();
    context.set("requestId", requestId);
    context.header("x-request-id", requestId);
    await next();
  });
  app.use("/*", cors({
    origin: (origin) => config.allowedOrigins.includes(origin) ? origin : "",
    allowHeaders: ["Authorization", "Content-Type", "X-Request-Id"],
  }));

  app.get("/health", (context) => context.json({ ok: true, service: "lifeos-server", time: new Date().toISOString() }));

  app.use("/v1/*", bodyLimit({ maxSize: config.maxBodyBytes, onError: (context) => context.json({ error: "payload_too_large" }, 413) }));
  app.use("/v1/*", async (context, next) => {
    const authorization = context.req.header("authorization") ?? "";
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    const matched = Object.entries(config.tokens).find(([candidate]) => safeEqual(candidate, token));
    if (!matched) return context.json({ error: "unauthorized" }, 401);
    context.set("userId", matched[1]);

    const minute = Math.floor(Date.now() / 60_000);
    if (minute !== rateLimitMinute) {
      requests.clear();
      rateLimitMinute = minute;
    }
    const key = `${matched[1]}:${minute}`;
    const state = requests.get(key) ?? { minute, count: 0 };
    state.count += 1;
    requests.set(key, state);
    if (state.count > config.rateLimit) return context.json({ error: "rate_limit_exceeded" }, 429);

    await next();
  });

  app.get("/v1/devices", async (context) => context.json({ devices: await store.listDevices(context.get("userId")) }));

  app.post("/v1/sync/push", async (context) => {
    const payload = await context.req.json<PushRequest>();
    if (!payload.deviceId || !Array.isArray(payload.changes) || payload.changes.length > 500 || !payload.changes.every(isChange)) {
      return context.json({ error: "invalid_push_request" }, 400);
    }
    if (payload.changes.some((change) => change.deviceId !== payload.deviceId)) return context.json({ error: "device_mismatch" }, 400);
    return context.json(await store.push(context.get("userId"), payload));
  });

  app.post("/v1/sync/pull", async (context) => {
    const payload = await context.req.json<PullRequest>();
    if (!payload.deviceId || (payload.limit !== undefined && (!Number.isInteger(payload.limit) || payload.limit < 1))) return context.json({ error: "invalid_pull_request" }, 400);
    return context.json(await store.pull(context.get("userId"), payload));
  });

  app.post("/v1/ai/run", async (context) => context.json({ error: "AI provider is not configured", code: "AI_NOT_CONFIGURED" }, 501));
  app.notFound((context) => context.json({ error: "not_found" }, 404));
  app.onError((error, context) => {
    console.error(`[${context.get("requestId")}]`, error);
    return context.json(config.production ? { error: "internal_error" } : { error: "internal_error", message: error.message }, 500);
  });
  return app;
}
