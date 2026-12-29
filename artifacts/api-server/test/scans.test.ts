import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";

// Scan reports the patient adds (approved 24 Dec 2026): agree first, only real pictures and PDFs, only their own, and gone when removed.
delete process.env.DATABASE_URL;
// This fork has no open testing (CLAUDE.md): only listed numbers get the fixed code, and only the ready-made demo
// numbers are test accounts. Scan reports say "test app" only for those, so this file uses demo numbers +91 99999 00011-15.
delete process.env.SMS_PROVIDER;
process.env.KYNEX_NEW_SIGNUP = "twelve"; // the 12-question sign-up is opt-in in this fork (questionnaire/switch.ts)
process.env.LOCAL_DB_DIR = "memory://";
process.env.DEMO_PASSWORD = "test-password-123";
process.env.SIGN_IN_LIMIT = "1000";

const { createApp } = await import("../src/app.ts");
const { prepareDatabase } = await import("../src/setup.ts");
const { getDb, schema } = await import("@kynex/db");
const { kindOf } = await import("../src/routes/scans.ts");

let base = "";
let close: () => void = () => {};
before(async () => {
  await prepareDatabase();
  const server = createApp().listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  close = () => server.close();
});
after(() => close());

const call = (method: string, path: string, cookie?: string, body?: unknown) =>
  fetch(`${base}/api${path}`, {
    method,
    headers: { ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const send = (path: string, cookie: string, body: Uint8Array) => fetch(`${base}/api${path}`, { method: "POST", headers: { "content-type": "application/octet-stream", cookie }, body: new Blob([Buffer.from(body)]) });
async function patient(mobile: string) {
  assert.equal((await call("POST", "/auth/code", undefined, { mobile })).status, 202);
  const res = await call("POST", "/auth/code/verify", undefined, { mobile, code: "123456" });
  const cookie = (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
  assert.equal((await call("POST", "/me/consent", cookie, { terms: true, healthDetails: true, improveKynex: true })).status, 200);
  assert.equal((await call("PUT", "/me/profile", cookie, { displayName: "Asha Verma", dateOfBirth: "1980-05-01", gender: "female", city: "Mumbai", language: "en" })).status, 200);
  return cookie;
}
interface View {
  agreed: boolean;
  reports: { id: string; type: string; files: { n: number; pdf: boolean }[] }[];
  offer: string[] | null;
  testApp: boolean;
}
const view = async (cookie: string) => (await (await call("GET", "/scans", cookie)).json()) as View;
const bytes = (head: number[], size = 64) => Uint8Array.from({ length: size }, (_, i) => head[i] ?? 7);
const JPG = bytes([0xff, 0xd8, 0xff, 0xe0]);
const PDF = bytes([0x25, 0x50, 0x44, 0x46, 0x2d]);

describe("scan reports", () => {
  test("only a PDF or an ordinary picture is accepted, judged by the file itself", () => {
    assert.equal(kindOf(JPG), "image/jpeg");
    assert.equal(kindOf(PDF), "application/pdf");
    assert.equal(kindOf(bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "image/png");
    assert.equal(kindOf(new TextEncoder().encode("<html><script>alert(1)</script>")), null);
    assert.equal(kindOf(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>")), null);
    assert.equal(kindOf(new Uint8Array()), null);
  });

  test("nothing is added before the patient agrees; then pages go in order and open again byte for byte", async () => {
    const me = await patient("+919999900011");
    assert.equal((await send("/scans/new/mri", me, JPG)).status, 409);
    const v = (await (await call("POST", "/scans/agree", me)).json()) as View;
    assert.equal(v.agreed, true);
    assert.equal(v.testApp, true);
    assert.equal((await call("POST", "/scans/agree", me)).status, 200, "agreeing twice is harmless");

    const first = await send("/scans/new/mri", me, JPG);
    assert.equal(first.status, 201);
    const { id } = (await first.json()) as { id: string };
    assert.equal((await send(`/scans/${id}/files`, me, PDF)).status, 201);
    const now = await view(me);
    assert.deepEqual(now.reports.map((r) => [r.type, r.files]), [["mri", [{ n: 1, pdf: false }, { n: 2, pdf: true }]]]);

    const page = await call("GET", `/scans/${id}/files/1`, me);
    assert.equal(page.headers.get("content-type"), "image/jpeg");
    assert.equal(page.headers.get("x-content-type-options"), "nosniff");
    assert.equal(page.headers.get("cache-control"), "no-store");
    assert.deepEqual(new Uint8Array(await page.arrayBuffer()), JPG);
    assert.equal((await call("GET", `/scans/${id}/files/3`, me)).status, 404);
  });

  test("the wrong kind of file, an empty one, an unknown report and one over 10 MB are refused in plain words", async () => {
    const me = await patient("+919999900012");
    await call("POST", "/scans/agree", me);
    assert.equal((await send("/scans/new/mri", me, new TextEncoder().encode("<html>hello</html>"))).status, 415);
    assert.equal((await send("/scans/new/mri", me, new Uint8Array())).status, 400);
    assert.equal((await send("/scans/new/tooth", me, JPG)).status, 400);
    const big = await send("/scans/new/mri", me, bytes([0xff, 0xd8, 0xff], 10 * 1024 * 1024 + 1));
    assert.equal(big.status, 413);
    assert.match(((await big.json()) as { error: string }).error, /too large/);
    assert.deepEqual((await view(me)).reports, []);
  });

  test("nobody else can open, add to or remove a report", async () => {
    const me = await patient("+919999900013");
    const other = await patient("+919999900014");
    await call("POST", "/scans/agree", me);
    await call("POST", "/scans/agree", other);
    const { id } = (await (await send("/scans/new/xray", me, JPG)).json()) as { id: string };
    assert.equal((await call("GET", `/scans/${id}/files/1`, other)).status, 404);
    assert.equal((await send(`/scans/${id}/files`, other, JPG)).status, 404);
    assert.equal((await call("DELETE", `/scans/${id}`, other)).status, 404);
    assert.equal((await call("GET", `/scans/${id}/files/1`)).status, 401);
    assert.equal((await call("GET", "/scans/not-an-id/files/1", me)).status, 404);
    const staff = await call("POST", "/auth/sign-in", undefined, { email: "clinician1@kynex.test", password: "test-password-123" });
    const doctor = (staff.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
    assert.ok(doctor, "the test doctor signs in");
    assert.equal((await call("GET", `/scans/${id}/files/1`, doctor)).status, 403);
    assert.equal((await view(me)).reports.length, 1);
  });

  test("removing a report removes its files too, and so does starting again", async () => {
    const me = await patient("+919999900015");
    const { db } = await getDb();
    const files = async () => (await db.select({ id: schema.scanReportFiles.id }).from(schema.scanReportFiles)).length;
    await call("POST", "/scans/agree", me);
    const before = await files();
    const { id } = (await (await send("/scans/new/ct", me, JPG)).json()) as { id: string };
    await send(`/scans/${id}/files`, me, JPG);
    assert.equal(await files(), before + 2);
    assert.deepEqual(((await (await call("DELETE", `/scans/${id}`, me)).json()) as View).reports, []);
    assert.equal(await files(), before);
    await send("/scans/new/ct", me, JPG);
    const again = await call("POST", "/me/start-again", me);
    assert.ok(again.ok, `start again: ${again.status}`);
    assert.equal(await files(), before);
  });
});
