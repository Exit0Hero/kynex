/**
 * Phase 4 E2E1 (CAMERA_ROADMAP.md): movement detection -> saved session -> clinician report, through the real server
 * with an in-memory database. SIMULATED frames (synthetic squats; one rep with a 700 ms tracking gap so not-assessed
 * values are carried as null). Checks: the experimental engine's analysis is saved and read back unchanged, in the exact
 * saved format the app uses (toSavedAnalysis); the Original engine's reps carry no analysis.
 */
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { ExerciseTracker as OriginalTracker, getExercise as getOriginal } from "@kynex/motion";
import { ExerciseTracker, getExercise, toSavedAnalysis } from "@kynex/motion-experimental";
import { run } from "../../../lib/motion-experimental/test/synthetic.ts";

delete process.env.DATABASE_URL;
process.env.LOCAL_DB_DIR = "memory://";
const PASSWORD = "test-password-123";
process.env.DEMO_PASSWORD = PASSWORD;
process.env.TEST_SIGN_IN_CODE = "482915";
const { createApp } = await import("../src/app.ts");
const { prepareDatabase } = await import("../src/setup.ts");
const { clock } = await import("../src/care/time.ts");
const api = await import("@kynex/api-zod");
clock.now = () => new Date("2026-11-23T02:30:00Z");

let base = "";
let close: () => void = () => {};
const cookies: Record<string, string> = {};
const ids: Record<string, string> = {};
before(async () => {
  await prepareDatabase();
  const server = createApp().listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  close = () => server.close();
  const post = (path: string, body: unknown) => fetch(`${base}/api${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  await post("/auth/code", { mobile: "+919999900001" });
  for (const [who, res] of [
    ["patient1", await post("/auth/code/verify", { mobile: "+919999900001", code: "482915" })],
    ["clinician1", await post("/auth/sign-in", { email: "clinician1@kynex.test", password: PASSWORD })],
  ] as const) {
    cookies[who] = (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
    ids[who] = ((await res.json()) as { id: string }).id;
  }
});
after(() => close());
const call = (method: string, path: string, who: string, body?: unknown) =>
  fetch(`${base}/api${path}`, { method, headers: { ...(body !== undefined ? { "content-type": "application/json" } : {}), cookie: cookies[who]! }, body: body === undefined ? undefined : JSON.stringify(body) });
const json = async <T>(res: Response, status = 200): Promise<T> => {
  const text = await res.text();
  assert.equal(res.status, status, text);
  return (text ? JSON.parse(text) : null) as T;
};

/** Three squats (1 s down to 90 deg, 0.6 s at the bottom, 1 s up, 1.5 s standing); frames of rep 2's bottom dropped for 700 ms. */
const CYCLE = 4100;
const flex = (t: number) => {
  if (t < 1500) return 0;
  const u = (t - 1500) % CYCLE;
  return u < 1000 ? (u / 1000) * 90 : u < 1600 ? 90 : u < 2600 ? ((2600 - u) / 1000) * 90 : 0;
};
const frames = run(1500 + CYCLE * 3, (t) => ({ kneeFlex: flex(t) })).filter((f) => !(f.t > 1500 + CYCLE + 1100 && f.t < 1500 + CYCLE + 1800));
const track = { fps: 10, joints: [11, 12], frames: 300, data: Buffer.alloc(300 * 2 * 6).toString("base64") };
const savedRep = (r: { side: "left" | "right" | null; startMs: number; endMs: number; peak: number; progress: number; full: boolean; heldMs: number; faults: string[]; quality: number }) => ({
  set: 1, side: r.side, startMs: Math.round(r.startMs), endMs: Math.round(r.endMs), peak: Math.round(r.peak * 10) / 10,
  progress: Math.round(r.progress * 100) / 100, full: r.full, heldMs: Math.round(r.heldMs), faults: r.faults, quality: Math.round(r.quality),
});

test("E2E1: experimental analysis saved and read back unchanged; Original reps carry none", async () => {
  // Detection (experimental engine).
  const tr = new ExerciseTracker(getExercise("squat")!, {});
  for (const f of frames) tr.update(f);
  const exp = tr.finish().reps;
  assert.equal(exp.length, 3);
  const reps = exp.map((r) => ({ ...savedRep(r), analysis: toSavedAnalysis(r.analysis!) }));
  assert.equal(reps[1]!.analysis.phases, null, "the rep with the gap carries no timing");
  assert.equal(reps[1]!.analysis.rom.excursion, null);
  assert.equal(reps[1]!.analysis.assessed!.timing, "low-confidence");
  assert.ok(reps[0]!.analysis.phases && reps[0]!.analysis.speed!.out! > 0 && reps[0]!.analysis.muscle);

  // Original engine on the same frames: no analysis on any rep, so the app saves none.
  const orig = new OriginalTracker(getOriginal("squat")!, {});
  for (const f of frames) orig.update(f as never);
  const origReps = orig.finish().reps;
  assert.ok(origReps.length >= 2, `Original counted ${origReps.length}`);
  assert.ok(origReps.every((r) => !("analysis" in r)), "Original reps have no analysis");

  // Plan, session, save, finish (patient), then the report as the patient and as the clinician.
  const MON = [1, 2, 3, 4, 5, 6];
  await json(await call("PUT", `/patients/${ids.patient1}/plan`, "clinician1", { startDate: "2026-11-20", endDate: null, note: "", items: [{ exerciseSlug: "squat", sets: 1, reps: 3, holdSeconds: null, restSeconds: 45, weekdays: MON, timesPerDay: 1, side: "both", note: "" }] }));
  const today = api.GetTodayResponse.parse(await json(await call("GET", "/me/today", "patient1")));
  const s = api.StartSessionResponse.parse(await json(await call("POST", "/sessions", "patient1", { pain: 2, redFlags: [] })));
  const body = { itemId: today.plan!.items[0]!.id, exerciseSlug: "squat", mode: "camera", status: "done", setsDone: 1, repsFull: exp.filter((r) => r.full).length, repsPartial: exp.filter((r) => !r.full).length, holdsDone: 0, best: 90, quality: 100, feeling: "ok", reps, holds: [], faultCounts: {}, visibleRatio: 1, videoOnPhone: false, durationSeconds: 14, track };
  await json(await call("POST", `/sessions/${s.id}/exercises`, "patient1", body));
  const report = api.FinishSessionResponse.parse(await json(await call("POST", `/sessions/${s.id}/finish`, "patient1", { painAfter: 2, status: "completed" })));
  const e = report.exercises.find((x) => x.exercise.slug === "squat")!;
  assert.deepEqual(e.reps.map((r) => r.analysis), reps.map((r) => r.analysis), "read back exactly as saved");
  // Earlier format (Phase 3, no Phase 4 fields) still accepted alongside.
  const s2 = api.StartSessionResponse.parse(await json(await call("POST", "/sessions", "patient1", { pain: 2, redFlags: [] })));
  const old = reps.map((r) => {
    const { durationMs, speed, muscle, hold, assessed, turnDeg, symmetry, formChecks, ...v1 } = r.analysis;
    void [durationMs, speed, muscle, hold, assessed, turnDeg, symmetry, formChecks];
    return { ...r, analysis: { ...v1, phases: v1.phases ?? { outMs: 0, peakMs: 0, returnMs: 0 } } };
  });
  await json(await call("POST", `/sessions/${s2.id}/exercises`, "patient1", { ...body, reps: old }));
  const r2 = api.FinishSessionResponse.parse(await json(await call("POST", `/sessions/${s2.id}/finish`, "patient1", { painAfter: 2, status: "completed" })));
  assert.deepEqual(r2.exercises[0]!.reps.map((r) => r.analysis), old.map((r) => r.analysis));
});

test("Recap (24 Dec 2026): confirmed form faults are saved with a camera result and read back; manual results never keep them", async () => {
  const today = api.GetTodayResponse.parse(await json(await call("GET", "/me/today", "patient1")));
  const formEvents = [{ fault: "knee-valgus", side: null, startMs: 1200, endMs: 1900, joints: [23, 25, 27] }];
  const base = { itemId: today.plan!.items[0]!.id, exerciseSlug: "squat", status: "done", setsDone: 1, repsFull: 0, repsPartial: 0, holdsDone: 0, best: null, quality: null, feeling: "ok", reps: [], holds: [], faultCounts: {}, visibleRatio: null, videoOnPhone: false, durationSeconds: 10, track: null, formEvents };
  const s = api.StartSessionResponse.parse(await json(await call("POST", "/sessions", "patient1", { pain: 2, redFlags: [] })));
  await json(await call("POST", `/sessions/${s.id}/exercises`, "patient1", { ...base, mode: "camera" }));
  const r = api.FinishSessionResponse.parse(await json(await call("POST", `/sessions/${s.id}/finish`, "patient1", { painAfter: 2, status: "completed" })));
  assert.deepEqual((r.exercises[0] as { formEvents?: unknown }).formEvents, formEvents);
  const s2 = api.StartSessionResponse.parse(await json(await call("POST", "/sessions", "patient1", { pain: 2, redFlags: [] })));
  await json(await call("POST", `/sessions/${s2.id}/exercises`, "patient1", { ...base, mode: "manual" }));
  const r2 = api.FinishSessionResponse.parse(await json(await call("POST", `/sessions/${s2.id}/finish`, "patient1", { painAfter: 2, status: "completed" })));
  assert.equal((r2.exercises[0] as { formEvents?: unknown }).formEvents, undefined);
  // Out-of-range input is refused by the schema.
  const s3 = api.StartSessionResponse.parse(await json(await call("POST", "/sessions", "patient1", { pain: 2, redFlags: [] })));
  const bad = await call("POST", `/sessions/${s3.id}/exercises`, "patient1", { ...base, mode: "camera", formEvents: [{ ...formEvents[0], joints: [40] }] });
  assert.equal(bad.status, 400);
});

test("Sprint 3 Day 4 (31 Dec 2026): the measurement block (orientation, visibility, reliability) is saved with a camera result and read back; manual results and old payloads never keep one", async () => {
  const today = api.GetTodayResponse.parse(await json(await call("GET", "/me/today", "patient1")));
  const ep = { set: 1, side: "left", status: "measured", reason: null, startMs: 1200, peakMs: 1800, endMs: 2500, startValue: 31.2, peakValue: 61.0, activeRange: 29.8, reachedCountingTarget: false, links: [], visibility: "fully-seen", turnAtPeak: 3, confidence: 0.97, reliable: true, exclusions: [] };
  const hidden = { ...ep, startMs: 4000, peakMs: 4600, endMs: 5200, visibility: "hidden", reliable: false, exclusions: ["joints hidden at the peak or for most of the movement"] };
  const measurement = { tier: "SIMULATED", clinicallyValidated: false, frames: 300, measuredFrames: 290, episodes: [ep, hidden] };
  const base = { itemId: today.plan!.items[0]!.id, exerciseSlug: "squat", status: "done", setsDone: 1, repsFull: 0, repsPartial: 0, holdsDone: 0, best: null, quality: null, feeling: "ok", reps: [], holds: [], faultCounts: {}, visibleRatio: null, videoOnPhone: false, durationSeconds: 10, track: null };
  const s = api.StartSessionResponse.parse(await json(await call("POST", "/sessions", "patient1", { pain: 2, redFlags: [] })));
  await json(await call("POST", `/sessions/${s.id}/exercises`, "patient1", { ...base, mode: "camera", measurement }));
  const r = api.FinishSessionResponse.parse(await json(await call("POST", `/sessions/${s.id}/finish`, "patient1", { painAfter: 2, status: "completed" })));
  assert.deepEqual((r.exercises[0] as { measurement?: unknown }).measurement, measurement, "read back exactly as saved, unreliable episode marked");
  const s2 = api.StartSessionResponse.parse(await json(await call("POST", "/sessions", "patient1", { pain: 2, redFlags: [] })));
  await json(await call("POST", `/sessions/${s2.id}/exercises`, "patient1", { ...base, mode: "manual", measurement }));
  const r2 = api.FinishSessionResponse.parse(await json(await call("POST", `/sessions/${s2.id}/finish`, "patient1", { painAfter: 2, status: "completed" })));
  assert.equal((r2.exercises[0] as { measurement?: unknown }).measurement, undefined, "manual: never kept");
  const s3 = api.StartSessionResponse.parse(await json(await call("POST", "/sessions", "patient1", { pain: 2, redFlags: [] })));
  await json(await call("POST", `/sessions/${s3.id}/exercises`, "patient1", { ...base, mode: "camera" }));
  const r3 = api.FinishSessionResponse.parse(await json(await call("POST", `/sessions/${s3.id}/finish`, "patient1", { painAfter: 2, status: "completed" })));
  assert.equal((r3.exercises[0] as { measurement?: unknown }).measurement, undefined, "old payload: unchanged report");
  // A block that claims clinical validation, or an unknown visibility class, is refused.
  for (const badBlock of [{ ...measurement, clinicallyValidated: true }, { ...measurement, episodes: [{ ...ep, visibility: "seen" }] }]) {
    const s4 = api.StartSessionResponse.parse(await json(await call("POST", "/sessions", "patient1", { pain: 2, redFlags: [] })));
    assert.equal((await call("POST", `/sessions/${s4.id}/exercises`, "patient1", { ...base, mode: "camera", measurement: badBlock })).status, 400);
  }
});

test("26 Dec 2026: each unconfirmed camera movement is saved with time, range and reason and read back; over 100 is refused", async () => {
  const today = api.GetTodayResponse.parse(await json(await call("GET", "/me/today", "patient1")));
  const unconfirmed = [{ startMs: 18000, endMs: 19400, side: "left", peak: 61.5, progress: 0.62, reason: "no forward step seen (feet together at the bottom)" }];
  const capture = { engine: "experimental", engineVersion: "test", appBuild: "test", trackingLosses: 0, lostSeconds: 0, cameraFallback: null, uncertainAttempts: 1, unconfirmed };
  const body = { itemId: today.plan!.items[0]!.id, exerciseSlug: "squat", mode: "camera", status: "done", setsDone: 1, repsFull: 0, repsPartial: 0, holdsDone: 0, best: null, quality: null, feeling: "ok", reps: [], holds: [], faultCounts: {}, visibleRatio: null, videoOnPhone: false, durationSeconds: 10, track: null, capture };
  const s = api.StartSessionResponse.parse(await json(await call("POST", "/sessions", "patient1", { pain: 2, redFlags: [] })));
  await json(await call("POST", `/sessions/${s.id}/exercises`, "patient1", body));
  const r = api.FinishSessionResponse.parse(await json(await call("POST", `/sessions/${s.id}/finish`, "patient1", { painAfter: 2, status: "completed" })));
  assert.deepEqual((r.exercises[0]!.capture as { unconfirmed?: unknown }).unconfirmed, unconfirmed);
  const s2 = api.StartSessionResponse.parse(await json(await call("POST", "/sessions", "patient1", { pain: 2, redFlags: [] })));
  const bad = await call("POST", `/sessions/${s2.id}/exercises`, "patient1", { ...body, capture: { ...capture, unconfirmed: Array.from({ length: 101 }, () => unconfirmed[0]) } });
  assert.equal(bad.status, 400);
});

test("27 Dec 2026: movements that never became an attempt are saved apart from unconfirmed ones and read back", async () => {
  const today = api.GetTodayResponse.parse(await json(await call("GET", "/me/today", "patient1")));
  const small = [{ startMs: 5400, endMs: 5900, side: null, peak: 1.3, progress: 0.37, reason: "movement too small" }];
  const capture = { engine: "experimental", engineVersion: "test", appBuild: "test", trackingLosses: 0, lostSeconds: 0, cameraFallback: null, uncertainAttempts: 0, small };
  const body = { itemId: today.plan!.items[0]!.id, exerciseSlug: "squat", mode: "camera", status: "done", setsDone: 1, repsFull: 0, repsPartial: 0, holdsDone: 0, best: null, quality: null, feeling: "ok", reps: [], holds: [], faultCounts: {}, visibleRatio: null, videoOnPhone: false, durationSeconds: 10, track: null, capture };
  const s = api.StartSessionResponse.parse(await json(await call("POST", "/sessions", "patient1", { pain: 2, redFlags: [] })));
  await json(await call("POST", `/sessions/${s.id}/exercises`, "patient1", body));
  const r = api.FinishSessionResponse.parse(await json(await call("POST", `/sessions/${s.id}/finish`, "patient1", { painAfter: 2, status: "completed" })));
  const c = r.exercises[0]!.capture as { small?: unknown; unconfirmed?: unknown };
  assert.deepEqual(c.small, small);
  assert.equal(c.unconfirmed, undefined);
});
