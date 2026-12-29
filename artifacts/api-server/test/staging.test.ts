import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { request } from "node:http";
import { test } from "node:test";
import express from "express";
import { applyStaging, GATE_COOKIE, parseBasicAuth, stagingCommit } from "../src/staging.ts";

async function serve(env: NodeJS.ProcessEnv) {
  const app = express();
  applyStaging(app, env);
  app.get(["/page", "/favicon.ico"], (_req, res) => void res.send("page"));
  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  return { base: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, close: () => server.close() };
}
const basic = (s: string) => `Basic ${Buffer.from(s).toString("base64")}`;
// fetch() always sends its own Sec-Fetch-Mode (cors), so page loads are sent with node:http.
function pageLoad(url: string): Promise<{ status: number; challenge: string | undefined }> {
  return new Promise((resolve, reject) => {
    request(url, { headers: { "sec-fetch-mode": "navigate", accept: "text/html" } }, (res) => {
      res.resume();
      resolve({ status: res.statusCode ?? 0, challenge: res.headers["www-authenticate"] as string | undefined });
    }).on("error", reject).end();
  });
}

test("no staging settings: nothing changes", async () => {
  const s = await serve({});
  const res = await fetch(`${s.base}/page`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("x-kynex-commit"), null);
  assert.equal(res.headers.get("x-robots-tag"), null);
  s.close();
});

test("staging gate asks for the name and password on page loads, except open paths", async () => {
  const s = await serve({ STAGING_BASIC_AUTH: "kynex:correct-horse-9", KYNEX_COMMIT: "abc1234def" });
  const open = await pageLoad(`${s.base}/page`);
  assert.equal(open.status, 401);
  assert.match(open.challenge ?? "", /Basic/);
  assert.equal((await fetch(`${s.base}/page`)).headers.get("x-kynex-commit"), "abc1234def");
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
  assert.equal((await fetch(`${s.base}/favicon.ico`)).status, 200);
  s.close();
});

test("background requests without the password never show the box", async () => {
  const s = await serve({ STAGING_BASIC_AUTH: "kynex:correct-horse-9" });
  const bg = await fetch(`${s.base}/page`, { headers: { "sec-fetch-mode": "cors" } });
  assert.equal(bg.status, 401);
  assert.equal(bg.headers.get("www-authenticate"), null);
  s.close();
});

test("a correct password gives a gate cookie that lets later requests in; a changed password voids it", async () => {
  const s = await serve({ STAGING_BASIC_AUTH: "kynex:correct-horse-9" });
  const ok = await fetch(`${s.base}/page`, { headers: { authorization: basic("kynex:correct-horse-9") } });
  const set = ok.headers.get("set-cookie") ?? "";
  assert.match(set, new RegExp(`^${GATE_COOKIE}=[A-Za-z0-9_-]+; Path=/; Max-Age=2592000; HttpOnly; SameSite=Lax$`));
  const jar = set.split(";")[0]!;
  assert.equal((await fetch(`${s.base}/page`, { headers: { cookie: `a=1; ${jar}` } })).status, 200);
  assert.equal((await fetch(`${s.base}/page`, { headers: { cookie: `${GATE_COOKIE}=forged` } })).status, 401);
  s.close();
  const s2 = await serve({ STAGING_BASIC_AUTH: "kynex:another-horse-10" });
  assert.equal((await fetch(`${s2.base}/page`, { headers: { cookie: jar } })).status, 401);
  s2.close();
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

test("on Render the server will not start without the gate: staging is never left open", () => {
  assert.throws(() => applyStaging(express(), { RENDER: "true" }), /STAGING_BASIC_AUTH is not set/);
  assert.throws(() => applyStaging(express(), { RENDER: "true", RENDER_GIT_COMMIT: "abc" }), /STAGING_BASIC_AUTH is not set/);
  assert.doesNotThrow(() => applyStaging(express(), { RENDER: "true", STAGING_BASIC_AUTH: "kynex:a-long-password" }));
  assert.doesNotThrow(() => applyStaging(express(), {}), "elsewhere (Replit, laptop) nothing changes");
});
