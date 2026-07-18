import assert from "node:assert/strict";
import test from "node:test";

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);
  return worker.fetch(
    new Request("http://localhost/", { headers: { accept: "text/html" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("server-renders the LifeOS dashboard", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
  const html = await response.text();
  assert.match(html, /<title>LifeOS/);
  assert.match(html, /仪表盘/);
  assert.match(html, /<p class="eyebrow">今天<\/p>/);
  assert.match(html, /工作管理/);
  assert.match(html, /任务管理/);
  assert.match(html, /生活管理/);
  assert.match(html, /Skill 管理/);
  assert.doesNotMatch(html, /驾驶舱|引擎/);
  assert.doesNotMatch(html, /codex-preview|react-loading-skeleton/);
});
