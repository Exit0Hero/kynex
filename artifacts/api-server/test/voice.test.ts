import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";

// Tests use a throwaway in-memory database, never the local or live one.
delete process.env.DATABASE_URL;
process.env.LOCAL_DB_DIR = "memory://";
// No Google key in tests: nothing here may call the voice service.
delete process.env.GEMINI_API_KEY;

const { createApp } = await import("../src/app.ts");
const { voiceAllowed } = await import("../src/routes/voice.ts");

let base = "";
let close: () => void = () => {};

before(async () => {
  const server = createApp().listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  close = () => server.close();
});
after(() => close());

test("a voice pass is only given to someone who is signed in", async () => {
  const res = await fetch(`${base}/api/voice/token`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
  assert.equal(res.status, 401);
  const body = (await res.json()) as { token?: string };
  assert.equal(body.token, undefined);
});

test("fork policy: the voice trial is for staff and test patients only, never real patients", () => {
  assert.equal(voiceAllowed({ role: "patient", mobile: "+919999900001" }), true);
  assert.equal(voiceAllowed({ role: "patient", mobile: "+919812345678" }), false);
  assert.equal(voiceAllowed({ role: "patient", mobile: null }), false);
  assert.equal(voiceAllowed({ role: "clinician", mobile: null }), true);
  assert.equal(voiceAllowed({ role: "admin", mobile: null }), true);
});
