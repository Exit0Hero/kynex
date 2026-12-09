import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";

// Tests use a throwaway in-memory database, never the local or live one.
delete process.env.DATABASE_URL;
process.env.LOCAL_DB_DIR = "memory://";
// No Google key in tests: nothing here may call the voice service.
delete process.env.GEMINI_API_KEY;

const { createApp } = await import("../src/app.ts");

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
