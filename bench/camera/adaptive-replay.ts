/**
 * DEVELOPMENT ONLY (24 Dec 2026): replays person selection on adaptive-composite.mjs output for any two-person check
 * interval V (0 = two-person every frame, the shipped baseline), through the app's chain (SubjectContinuity, readiness,
 * PoseIntegrity, PoseSmoother, ExerciseTracker with the app's options), and reports per scenario: wrong-person frames,
 * availability, blind time after the newcomer enters, interruptions, two-person share, an estimated phone model cost
 * (31 ms one-person, 54 ms two-person, +11 ms for the first one-person frame after a two-person one: 14 Dec phone
 * measurements), and full reps.
 * V = -1 (24 Dec 2026): the scene sentinel schedule (scene-sentinel.ts; needs composites with `luma`, see
 * docs/camera-evidence/2026-12-24_scene-sentinel-criteria.md).
 *
 *   node bench/camera/adaptive-replay.ts <dir with *.adaptive.json.gz> <patient exercise> [V,V,...]
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { unpackDiagFrame } from "../../lib/motion-experimental/src/replay.ts";
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { ExerciseTracker, framingFor } from "../../lib/motion-experimental/src/tracker.ts";
import { getExercise } from "../../lib/motion-experimental/src/exercises/index.ts";
import { START_FOOT_ROOM } from "../../lib/motion-experimental/src/framing.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";
import { SubjectContinuity } from "../../artifacts/web/src/lib/subject-continuity.ts";
import { SceneSentinel, SentinelSchedule, poseRegion, type Region } from "../../artifacts/web/src/lib/scene-sentinel.ts";
import { PoseIntegrity } from "../../artifacts/web/src/lib/pose-integrity.ts";
import { ReacquisitionReadiness } from "../../artifacts/web/src/lib/camera-continuity.ts";

const [dir, exercise, vArg] = process.argv.slice(2);
if (!process.env.NO_MAIN && (!dir || !exercise)) throw new Error("usage: adaptive-replay.ts <dir> <exercise> [V,...]");
const VS = (vArg ?? "0,200,300,500").split(",").map(Number);
const def = getExercise(process.env.EXERCISE ?? exercise!)!;
type Pt = [number, number];
const d2 = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const torso = (f: PoseFrame): Pt => { const i = f.image; return [(i[11]!.x + i[12]!.x + i[23]!.x + i[24]!.x) / 4, (i[11]!.y + i[12]!.y + i[23]!.y + i[24]!.y) / 4]; };

export interface Row { scenario: string; V: number; wrong: number; avail: number | null; blindMs: number | null; interruptions: number; twoShare: number; estMs: number; reps: number }
export interface Trace { k: number; one: boolean; n: number; reason: string; who: "patient" | "other" | "none" | "-" }
export function replay(doc: { truth: { patient: Pt | null; others: Pt[] }[]; two: number[][][]; one: number[][][]; ke: number; fps: number; k: number; scenario: string; luma?: string[] }, V: number, trace?: Trace[]): Row {
  const sentinel = V < 0 ? new SceneSentinel() : null, schedule = V < 0 ? new SentinelSchedule() : null;
  if (sentinel && !doc.luma) throw new Error("composite has no luma: rebuild it with the current adaptive-composite.mjs");
  let region: Region | null = null;
  const DT = 1000 / doc.fps;
  const sc = new SubjectContinuity({ multiple: "continuity" });
  const readiness = new ReacquisitionReadiness(false), integrity = new PoseIntegrity(), smoother = new PoseSmoother();
  const tracker = new ExerciseTracker(def, { placement: true, framing: framingFor(def), startFootRoom: START_FOOT_ROOM, peakRefinement: true, resetCycleOnReacquisition: true });
  let last2 = -Infinity, wrong = 0, present = 0, delivered = 0, two = 0, est = 0, prevOne = false, reps = 0, firstTwoAfter: number | null = null;
  let gap = 0, interruptions = 0;
  for (let k = 0; k < doc.k; k++) {
    const t = Math.round(k * DT);
    const one = sentinel
      ? schedule!.decide(t, sentinel.update(Uint8Array.from(atob(doc.luma![k]!), (ch) => ch.charCodeAt(0)), region), region !== null && !sc.needsVerification) === "one"
      : V > 0 && !sc.needsVerification && t - last2 < V;
    const cand = (one ? doc.one[k]! : doc.two[k]!).map((a) => unpackDiagFrame(a));
    if (!one) { last2 = t; two++; est += 54; if (k >= doc.ke && firstTwoAfter === null) firstTwoAfter = (k - doc.ke) * DT; } else est += prevOne ? 31 : 42;
    prevOne = one;
    const sel = one ? sc.selectPrimaryOnly(cand) : sc.select(cand);
    if (schedule && !one && cand.length > 1) schedule.doubt();
    region = sel ? poseRegion(sel.image) : null;
    const tr = doc.truth[k]!;
    if (tr.patient) present++;
    if (trace) {
      let who: Trace["who"] = "-";
      if (sel) { const p = torso(sel); who = tr.others.length && (!tr.patient || Math.min(...tr.others.map((o) => d2(p, o))) < d2(p, tr.patient)) ? "other" : tr.patient ? "patient" : "none"; }
      trace.push({ k, one, n: cand.length, reason: sc.lastReason ?? "", who });
    }
    if (sel) {
      delivered += tr.patient ? 1 : 0;
      const p = torso(sel);
      if (tr.others.length && (!tr.patient || Math.min(...tr.others.map((o) => d2(p, o))) < d2(p, tr.patient))) wrong++;
      if (gap && k > gap) interruptions++;
      gap = 0;
      if (sc.needsReadiness) readiness.require();
      if (readiness.pending) { integrity.reset(); smoother.reset(); }
      const f = readiness.deliver(smoother.apply(integrity.apply(sel)));
      for (const e of tracker.update(f)) if (e.type === "rep" && e.rep.full) reps++;
    } else { gap++; tracker.miss(); }
  }
  return { scenario: doc.scenario, V, wrong, avail: present ? Math.round((100 * delivered) / present) : null, blindMs: firstTwoAfter, interruptions, twoShare: Math.round((100 * two) / doc.k), estMs: Math.round((est / doc.k) * 10) / 10, reps };
}

if (!process.env.NO_MAIN && (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, "/")}` || process.argv[1]?.endsWith("adaptive-replay.ts"))) {
  console.log("scenario        V    wrong  avail%  blind ms  interrupt  two%  est ms  reps");
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".adaptive.json.gz")).sort()) {
    const doc = JSON.parse(gunzipSync(readFileSync(join(dir, f))).toString());
    for (const V of VS) {
      const r = replay(doc, V);
      console.log(`${r.scenario.padEnd(14)} ${String(V).padStart(4)} ${String(r.wrong).padStart(7)} ${String(r.avail).padStart(7)} ${String(r.blindMs ?? "-").padStart(9)} ${String(r.interruptions).padStart(10)} ${String(r.twoShare).padStart(5)} ${String(r.estMs).padStart(7)} ${String(r.reps).padStart(5)}`);
    }
  }
}
