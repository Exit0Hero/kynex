import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";

// Project head, 30 Dec 2026: the made-up "taken" centre times (KYNEX_SAMPLE_CENTRE_TIMES, on until the centres' own
// booking system is connected) are shown to test accounts only. A regular patient sees only real rules and real bookings.
delete process.env.DATABASE_URL;
process.env.TEST_MOBILE_NUMBERS = "+919811800001"; // allowed the test code, but not a listed test account
delete process.env.SMS_PROVIDER;
delete process.env.GEMINI_API_KEY;
delete process.env.KYNEX_SAMPLE_CENTRE_TIMES;
process.env.LOCAL_DB_DIR = "memory://";
process.env.DEMO_PASSWORD = "test-password-123";
process.env.SIGN_IN_LIMIT = "1000";

const { createApp } = await import("../src/app.ts");
const { prepareDatabase } = await import("../src/setup.ts");
const { seesSampleTimes } = await import("../src/bookings/centre-visits.ts");
const { isTestAccount } = await import("../src/auth/reset-journey.ts");
const { addDays, today, weekdayOf } = await import("../src/care/time.ts");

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

async function signedIn(mobile: string) {
  await fetch(`${base}/api/auth/code`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mobile }) });
  const res = await fetch(`${base}/api/auth/code/verify`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mobile, code: "123456" }) });
  assert.equal(res.status, 200, mobile);
  return (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
}
type Times = { test: boolean; days: { day: string; slots: { state: string }[] }[] };
const states = async (cookie: string, day: string) => {
  const t = (await (await fetch(`${base}/api/centres/powai/times?from=${day}&to=${day}`, { headers: { cookie } })).json()) as Times;
  return { test: t.test, states: new Set(t.days[0]!.slots.map((s) => s.state)) };
};
/** A weekday a week or more ahead: every time is past the notice and inside the booking window. */
const openDay = () => {
  let d = addDays(today(), 7);
  while (weekdayOf(d) === 0) d = addDays(d, 1);
  return d;
};

test("only a listed test account is shown made-up taken times", () => {
  assert.equal(isTestAccount("+919811800001"), false);
  assert.equal(seesSampleTimes({ role: "patient", mobile: "+919811800001" }), false, "regular patient");
  assert.equal(seesSampleTimes({ role: "patient", mobile: "+919999900001" }), true, "listed test patient");
  assert.equal(seesSampleTimes({ role: "clinician", mobile: "+919999900001" }), false, "not a patient");
  assert.equal(seesSampleTimes(null), false);
  process.env.KYNEX_SAMPLE_CENTRE_TIMES = "off";
  try {
    assert.equal(seesSampleTimes({ role: "patient", mobile: "+919999900001" }), false, "switch off: nobody");
  } finally {
    delete process.env.KYNEX_SAMPLE_CENTRE_TIMES;
  }
});

test("a regular patient's calendar has no invented taken times; a test account's does; bookings stay marked test", async () => {
  const day = openDay();
  const regular = await states(await signedIn("+919811800001"), day);
  assert.deepEqual([...regular.states], ["free"], "nothing booked, nothing made up");
  assert.equal(regular.test, true, "while the centres' system is not connected, bookings are still marked test");
  const tester = await states(await signedIn("+919999900001"), day);
  assert.ok(tester.states.has("taken") && tester.states.has("free"), "test accounts keep the sample gaps");
});
