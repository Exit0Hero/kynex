import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, beforeEach, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

/** The small Replit project that wakes the app (replit-reminder-job), against a stand-in app on this computer. */
const FILE = new URL("../../../replit-reminder-job/index.mjs", import.meta.url);
const { run } = (await import(FILE.href)) as { run: (env: Record<string, string>, timing?: object) => Promise<{ ok: boolean; line: string }> };

const KEY = randomBytes(32).toString("hex");
const quick = { callMs: 150, totalMs: 2000, retryMs: [10, 10] };
const fine = { on: true, sent: 2, skipped: 1, waiting: 0, failed: 0, more: false, problems: 0 };
const json = (res: ServerResponse, body: unknown, status = 200) => void res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));

let calls = 0;
let app: (req: IncomingMessage, res: ServerResponse) => void = () => {};
const server = createServer((req, res) => {
  calls += 1;
  if (req.method !== "POST" || req.url !== "/api/notifications/run" || req.headers["x-kynex-run-key"] !== KEY) return json(res, { error: "Not found" }, 404);
  app(req, res);
});
let env: Record<string, string> = {};

before(async () => {
  server.listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  env = { KYNEX_APP_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, KYNEX_NOTIFY_RUN_KEY: KEY };
});
after(() => (server.close(), server.closeAllConnections()));
beforeEach(() => ((calls = 0), (app = (_, res) => json(res, fine))));

const asReplit = (extra: Record<string, string> = {}) =>
  new Promise<{ code: number; out: string }>((done) =>
    execFile(process.execPath, [fileURLToPath(FILE)], { env: { SystemRoot: process.env.SystemRoot ?? "", ...env, ...extra } }, (err, stdout, stderr) => done({ code: err ? Number(err.code) : 0, out: stdout + stderr })),
  );

describe("the Replit job that wakes the app", () => {
  test("run the way Replit runs it: one line, and it ends well", async () => {
    const { code, out } = await asReplit();
    assert.equal(code, 0);
    assert.match(out, /^OK: sent 2, for later 0, not needed 1, not delivered 0, \d+ s\n$/);
  });
  test("a wrong key: ends badly at once, and the log never holds a key", async () => {
    const wrong = randomBytes(32).toString("hex");
    const { code, out } = await asReplit({ KYNEX_NOTIFY_RUN_KEY: wrong });
    assert.equal(code, 1);
    assert.equal(calls, 1, "no second try");
    assert.match(out, /^FAILED: Kynex did not accept the key.*\n$/);
    assert.ok(!out.includes(wrong) && !out.includes(KEY));
  });
  test("an app that wakes up slowly, or answers with an error first, is tried again", async () => {
    app = (_, res) => (calls === 1 ? void setTimeout(() => res.end(), 400) : calls === 2 ? json(res, {}, 503) : json(res, fine));
    assert.equal((await run(env, quick)).ok, true);
    assert.equal(calls, 3);
  });
  test("an app that stays slow or down: three tries, then it ends badly", async () => {
    app = () => {};
    assert.deepEqual(await run(env, quick), { ok: false, line: "FAILED: Kynex took too long to answer." });
    assert.equal(calls, 3);
    const gone = createServer().listen(0, "127.0.0.1");
    await new Promise<void>((r) => gone.once("listening", r));
    const port = (gone.address() as AddressInfo).port;
    await new Promise((r) => gone.close(r));
    assert.match((await run({ ...env, KYNEX_APP_URL: `http://127.0.0.1:${port}` }, quick)).line, /^FAILED: Kynex could not be reached/);
  });
  test("when there is more to send it calls again, and stops before the next run", async () => {
    app = (_, res) => json(res, { ...fine, more: calls < 3 });
    assert.match((await run(env, quick)).line, /^OK: sent 6,/);
    app = (_, res) => void setTimeout(() => json(res, { ...fine, more: true }), 20);
    const long = await run(env, { ...quick, totalMs: 200 });
    assert.equal(long.ok, true);
    assert.match(long.line, /The rest goes in the next run$/);
  });
  test("switched off in the app is said, and is not a failure; a part that can't be read is", async () => {
    app = (_, res) => json(res, { ...fine, on: false, sent: 0 });
    assert.deepEqual(await run(env, quick), { ok: true, line: "OK: Kynex is awake, but notifications are switched off there (KYNEX_PUSH)." });
    app = (_, res) => json(res, { ...fine, problems: 1 });
    assert.equal((await run(env, quick)).ok, false);
  });
  test("the key goes only to the address in the Secret, and only over https", async () => {
    app = (_, res) => void res.writeHead(307, { location: "/elsewhere" }).end();
    assert.match((await run(env, quick)).line, /another one/);
    assert.equal(calls, 1);
    assert.match((await run({ ...env, KYNEX_APP_URL: "http://kynex.example" }, quick)).line, /must start with https/);
    assert.match((await run({ ...env, KYNEX_APP_URL: "kynex" }, quick)).line, /not a web address/);
    assert.match((await run({ KYNEX_APP_URL: env.KYNEX_APP_URL! }, quick)).line, /Secret is missing/);
    app = (_, res) => void res.writeHead(200, { "content-type": "text/html" }).end("<html>");
    assert.match((await run(env, quick)).line, /not the newest Kynex/);
  });
});
