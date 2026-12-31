import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";

// Mobility test (31 Dec 2026, docs/mobility/): trial accounts only, forward bend only with the physio's permission.
delete process.env.DATABASE_URL;
process.env.TEST_MOBILE_NUMBERS = "+919811700031";
delete process.env.SMS_PROVIDER;
process.env.LOCAL_DB_DIR = "memory://";
process.env.DEMO_PASSWORD = "test-password-123";
process.env.SIGN_IN_LIMIT = "1000";
const { createApp } = await import("../src/app.ts");
const { prepareDatabase } = await import("../src/setup.ts");

let base = "", close: () => void = () => {};
before(async () => {
  await prepareDatabase();
  const server = createApp().listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  close = () => server.close();
});
after(() => close());
const call = (method: string, path: string, cookie?: string, body?: unknown) =>
  fetch(`${base}/api${path}`, { method, headers: { ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
const cookieOf = (r: Response) => (r.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
const signedIn = new Map<string, string>();
/** Signs in once per number: codes are limited, and one session is enough. */
async function patient(mobile: string) {
  const before = signedIn.get(mobile);
  if (before) return before;
  assert.equal((await call("POST", "/auth/code", undefined, { mobile })).status, 202);
  const cookie = cookieOf(await call("POST", "/auth/code/verify", undefined, { mobile, code: "123456" }));
  await call("POST", "/me/consent", cookie, { terms: true, healthDetails: true, improveKynex: true });
  signedIn.set(mobile, cookie);
  return cookie;
}
const doctor = async () => cookieOf(await call("POST", "/auth/sign-in", undefined, { email: "clinician1@kynex.test", password: "test-password-123" }));
const neck = [{ joint: "neck", side: "left", best: 38, tries: [35.2, 38.1], missed: 0 }, { joint: "neck", side: "right", best: null, tries: [], missed: 2 }];
const hip = { joint: "hip", side: null, best: 86, tries: [86], missed: 0 };
const input = (o: Record<string, unknown> = {}) => ({ protocol: 1, status: "done", stoppedDuring: null, painAfter: "same", results: neck, appBuild: "test", ...o });
interface Mobility { available: boolean; forwardBend: boolean; tests: { id: string; status: string; results: unknown[] }[] }
const mobility = async (r: Response) => { assert.equal(r.status, 200); return (await r.json()) as Mobility; };

describe("mobility tests", () => {
  test("a test account saves a test and reads it back, newest first; its physio sees the same", async () => {
    const p = await patient("+919999900001"), d = await doctor();
    const id = ((await (await call("GET", "/auth/me", p)).json()) as { id: string }).id;
    assert.deepEqual(await mobility(await call("GET", "/me/mobility", p)), { available: true, forwardBend: false, tests: [] });
    assert.equal((await call("POST", "/me/mobility", p, input())).status, 200);
    const mine = await mobility(await call("GET", "/me/mobility", p));
    assert.deepEqual(mine.tests[0]!.results, neck);
    assert.deepEqual(await mobility(await call("GET", `/patients/${id}/mobility`, d)), mine);
  });
  test("a forward bend result is kept only while the physio allows it; the rest is always saved", async () => {
    const p = await patient("+919999900001"), d = await doctor();
    const id = ((await (await call("GET", "/auth/me", p)).json()) as { id: string }).id;
    const withHip = input({ results: [...neck, hip] });
    const kept = async () => ((await (await call("POST", "/me/mobility", p, withHip)).json()) as { results: { joint: string }[] }).results;
    assert.deepEqual(await kept(), neck);
    assert.equal((await call("PUT", `/patients/${id}/mobility`, p, { forwardBend: true })).status, 403, "a patient cannot allow it");
    assert.equal((await mobility(await call("PUT", `/patients/${id}/mobility`, d, { forwardBend: true }))).forwardBend, true);
    assert.deepEqual(await kept(), [...neck, hip]);
    await call("PUT", `/patients/${id}/mobility`, d, { forwardBend: false });
    assert.deepEqual(await kept(), neck);
  });
  test("stopping for pain tells the physio", async () => {
    const p = await patient("+919999900001"), d = await doctor();
    const id = ((await (await call("GET", "/auth/me", p)).json()) as { id: string }).id;
    assert.equal((await call("POST", "/me/mobility", p, input({ status: "stopped", stoppedDuring: "shoulder", painAfter: null }))).status, 200);
    const o = (await (await call("GET", `/patients/${id}`, d)).json()) as { symptoms: { text: string }[] };
    assert.ok(o.symptoms.some((s) => s.text.includes("Stop, it hurts") && s.text.includes("shoulder")));
  });
  test("the research neck measurement is kept with the test, left out when absent, and refused when it claims too much", async () => {
    const p = await patient("+919999900001");
    const result = { exerciseId: "mobility-neck", movementType: "lateral-flexion", direction: "left", neutralAngleDegrees: 1.2, peakROMDegrees: 31.4, averagePeakROMDegrees: 30.1, prescribedROMDegrees: null, targetAchievementPercent: null, detectedRepetitions: 2, completedRepetitions: 2, measurementMethod: "3D_HEAD_TORSO", confidenceLevel: "high", confidenceReasons: [], validFramePercentage: 98, torsoCompensationDegrees: 2.1, shoulderCompensationDetected: null, offAxisMovementDegrees: 4, neckLeverDegrees: 22.3, calibrationValid: true, longitudinalComparisonEligible: true, timestamp: "2026-12-31T10:00:00.000Z", algorithmVersion: "crom-1.0.0" };
    const cervical = { results: [result], repetitions: [{ direction: "left", startedAtMs: 4000, endedAtMs: 7000, romDegrees: 31.4, neckLeverDegrees: 22.3, completed: true, compensations: [], validFramePercentage: 98, confidenceLevel: "high", confidenceReasons: [] }] };
    assert.equal((await call("POST", "/me/mobility", p, input({ cervical }))).status, 200);
    const newest = async () => (await mobility(await call("GET", "/me/mobility", p))).tests[0] as unknown as { cervical?: unknown };
    assert.deepEqual((await newest()).cervical, cervical);
    assert.equal((await call("POST", "/me/mobility", p, input())).status, 200);
    assert.equal("cervical" in (await newest()), false);
    for (const o of [{ peakROMDegrees: null }, { measurementMethod: "UNAVAILABLE" }, { confidenceLevel: "low" }, { calibrationValid: false }, { detectedRepetitions: 1 }, { peakROMDegrees: 150 }, { algorithmVersion: undefined }])
      assert.equal((await call("POST", "/me/mobility", p, input({ cervical: { ...cervical, results: [{ ...result, ...o }] } }))).status, 400, JSON.stringify(o));
  });
  test("malformed results are refused", async () => {
    const p = await patient("+919999900001");
    for (const o of [
      { results: [neck[0], neck[0]] },
      { results: [{ ...neck[0], best: 90 }] },
      { results: [{ ...neck[1], best: 20 }] },
      { results: [{ ...neck[0], side: null }] },
      { results: [{ ...neck[0], best: 999, tries: [999] }] },
      { status: "stopped" },
    ]) assert.equal((await call("POST", "/me/mobility", p, input(o))).status, 400, JSON.stringify(o));
  });
  test("a patient outside the trial gets nothing and cannot save; signed out and other patients are refused", async () => {
    const real = await patient("+919811700031");
    assert.deepEqual(await mobility(await call("GET", "/me/mobility", real)), { available: false, forwardBend: false, tests: [] });
    assert.equal((await call("POST", "/me/mobility", real, input())).status, 403);
    assert.equal((await call("GET", "/me/mobility")).status, 401);
    const id = ((await (await call("GET", "/auth/me", await patient("+919999900001"))).json()) as { id: string }).id;
    assert.equal((await call("GET", `/patients/${id}/mobility`, real)).status, 403);
  });
});
