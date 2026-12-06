import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";

// The AI feature flag is OFF for this entire file, set before the app module loads.
delete process.env.DATABASE_URL;
process.env.LOCAL_DB_DIR = "memory://";
process.env.DEMO_PASSWORD = "test-password-123";
process.env.TEST_SIGN_IN_CODE = "482915";
process.env.AI_CARE_ENABLED = "0";

const { createApp } = await import("../src/app.ts");
const { prepareDatabase } = await import("../src/setup.ts");

let base = "";
let close: () => void = () => {};
let cookie = "";

before(async () => {
  await prepareDatabase();
  const server = createApp().listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  close = () => server.close();
  const res = await fetch(`${base}/api/auth/sign-in`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "admin@kynex.test", password: "test-password-123" }),
  });
  cookie = (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
});
after(() => close());

const call = (method: string, path: string) =>
  fetch(`${base}/api${path}`, {
    method,
    headers: { ...(cookie ? { cookie } : {}), ...(method === "POST" ? { "content-type": "application/json" } : {}) },
    body: method === "POST" ? JSON.stringify({ kind: "chat", text: "hi" }) : undefined,
  });

describe("AI_CARE_ENABLED=0", () => {
  test("status reports the feature as off", async () => {
    const res = await call("GET", "/ai/status");
    assert.equal(res.status, 200);
    const body = (await res.json()) as { enabled: boolean };
    assert.equal(body.enabled, false);
  });

  test("every data route answers 503 with a clear reason", async () => {
    const paths: [string, string][] = [
      ["GET", "/ai/conversations"],
      ["POST", "/ai/conversations"],
      ["GET", "/ai/memories"],
      ["DELETE", "/ai/memories"],
      ["GET", "/ai/escalations"],
      ["GET", "/ai/recovery"],
      ["POST", "/ai/flareups"],
      ["POST", "/ai/conversations/any/messages"],
    ];
    for (const [method, path] of paths) {
      const res = await call(method, path);
      assert.equal(res.status, 503, `${method} ${path} should be 503`);
      const body = (await res.json()) as { error?: string };
      assert.match(body.error ?? "", /care assistant isn't available/i, `${method} ${path} message`);
    }
  });

  test("the rest of the API is unaffected", async () => {
    const res = await fetch(`${base}/api/health`);
    assert.equal(res.status, 200);
    assert.equal((await call("GET", "/ai/conversations")).status, 503);
  });
});
