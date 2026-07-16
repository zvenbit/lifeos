import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { createStore } from "./store.js";

const port = Number.parseInt(process.env.PORT ?? "8787", 10);
const store = await createStore();
const app = createApp(store);

const server = serve({ fetch: app.fetch, port }, (info) => {
  console.log(`LifeOS server listening on http://localhost:${info.port}`);
  console.log(process.env.DATABASE_URL ? "storage: postgres" : "storage: memory (set DATABASE_URL for PostgreSQL)");
});

async function shutdown() {
  await store.close?.();
  server.close();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
