import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import express from "express";
import { applyStaging, parseBasicAuth, stagingCommit } from "../src/staging.ts";

async function serve(env: NodeJS.ProcessEnv) {
  const app = express();
  applyStaging(app, env);
  app.get("/page", (_req, res) => void res.send("page"));
  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  return { base: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, close: () => server.close() };
}
const basic = (s: string) => `Basic ${Buffer.from(s).toString("base64")}`;

test("no staging settings: nothing changes", async () => {
  const s = await serve({});
  const res = await fetch(`${s.base}/page`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("x-kynex-commit"), null);
  assert.equal(res.headers.get("x-robots-tag"), null);
  s.close();
});

test("staging gate asks for the name and password, except /healthz", async () => {
  const s = await serve({ STAGING_BASIC_AUTH: "kynex:correct-horse-9", KYNEX_COMMIT: "abc1234def" });
  const open = await fetch(`${s.base}/page`);
  assert.equal(open.status, 401);
  assert.match(open.headers.get("www-authenticate") ?? "", /Basic/);
  assert.equal(open.headers.get("x-kynex-commit"), "abc1234def");
  assert.equal((await fetch(`${s.base}/page`, { headers: { authorization: basic("kynex:wrong-password-1") } })).status, 401);
  assert.equal((await fetch(`${s.base}/page`, { headers: { authorization: basic("other:correct-horse-9") } })).status, 401);
  assert.equal((await fetch(`${s.base}/page`, { headers: { authorization: basic("Kynex :correct-horse-9 ") } })).status, 200);
  assert.equal((await fetch(`${s.base}/page`, { headers: { authorization: basic("kynex:Correct-horse-9") } })).status, 401);
  const ok = await fetch(`${s.base}/page`, { headers: { authorization: basic("kynex:correct-horse-9") } });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-robots-tag"), "noindex, nofollow");
  const health = await fetch(`${s.base}/healthz`);
  assert.equal(health.status, 200);
  assert.equal(await health.text(), "ok");
  s.close();
});

test("gate settings are checked", () => {
  assert.equal(parseBasicAuth(undefined), null);
  assert.throws(() => parseBasicAuth("nocolon"));
  assert.throws(() => parseBasicAuth("kynex:short"));
  assert.deepEqual(parseBasicAuth("kynex:a:long:password"), { user: "kynex", password: "a:long:password" });
});

test("deployed commit comes from KYNEX_COMMIT or the host's variable", () => {
  assert.equal(stagingCommit({}), null);
  assert.equal(stagingCommit({ RENDER_GIT_COMMIT: "0123456789abcdef" }), "0123456789abcdef");
  assert.equal(stagingCommit({ KYNEX_COMMIT: "aaa", RENDER_GIT_COMMIT: "bbb" }), "aaa");
});
