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
 * V = -2 (25 Dec 2026): the NanoDet + MediaPipe hybrid gate (artifacts/web/src/lib/hybrid-gate.ts; needs composites with
 * `det`, see docs/camera-evidence/2026-12-25_hybrid-detector-criteria.md). HY_D = detector delay in frames (default 3),
 * HY_EVERY = the detector analyses every n-th frame (default 1).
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
import { HybridGate, type PersonBox } from "../../artifacts/web/src/lib/hybrid-gate.ts";
import { DetectorIdentityHold, someoneNear } from "../../artifacts/web/src/lib/identity-hold.ts";
import { patientRegion } from "../../artifacts/web/src/lib/hybrid-gate.ts";
import { DetectorSchedule } from "../src/detector-schedule.ts";
import { ReacquisitionReadiness, resetDisplay, type Stamp } from "../../artifacts/web/src/lib/camera-continuity.ts";
import { scoreSelection, type SourceFrame } from "../src/subject-score.ts";
import { IdentityAnchor } from "../../lib/motion-experimental/src/identity-anchor.ts";
import { contamination, type Contamination, type CountedRep, type RaisedFault } from "../sprint-2/contamination.ts";

const [dir, exercise, vArg] = process.argv.slice(2);
if (!process.env.NO_MAIN && (!dir || !exercise)) throw new Error("usage: adaptive-replay.ts <dir> <exercise> [V,...]");
const VS = (vArg ?? "0,200,300,500").split(",").map(Number);
const def = getExercise(process.env.EXERCISE ?? exercise!)!;
type Pt = [number, number];
const torso = (f: PoseFrame): Pt => { const i = f.image; return [(i[11]!.x + i[12]!.x + i[23]!.x + i[24]!.x) / 4, (i[11]!.y + i[12]!.y + i[23]!.y + i[24]!.y) / 4]; };

export interface Row { discardedReps?: number; discardedWrongReps?: number; detRunShare?: number | null; scenario: string; V: number; wrong: number; absent: number; unknown: number; avail: number | null; blindMs: number | null; interruptions: number; twoShare: number; estMs: number; reps: number; suspectReps: number; suspectFaults: number; wrongReps?: number; wrongFaults?: number; wrongAngles?: number; contam?: Contamination; anchorHeld?: number; patientFrames?: number; patientMeasured?: number; held?: number; recoverMs?: number | null }
export interface Trace { k: number; one: boolean; n: number; reason: string; who: ReturnType<typeof scoreSelection>["who"] }
export function replay(doc: { truth: SourceFrame[]; two: number[][][]; one: number[][][]; ke: number; fps: number; k: number; scenario: string; luma?: string[]; det?: PersonBox[][] }, V: number, trace?: Trace[]): Row {
  if (V !== 0 && doc.one.length !== doc.k) throw new Error("One-person replay needs both model outputs");
  const mp = V === -7; // 29 Dec 2026 (bench/results/2026-12-29-multi-person/CRITERIA.md)
  const sentinel = V < 0 && !mp ? new SceneSentinel() : null, schedule = V < 0 && !mp ? new SentinelSchedule() : null;
  if (sentinel && !doc.luma) throw new Error("composite has no luma: rebuild it with the current adaptive-composite.mjs");
  const gate = V === -2 ? new HybridGate() : null; gate?.ready(); // replays have detections from the first frame
  if (gate && !doc.det) throw new Error("composite has no det: rebuild it with DETECTOR= (adaptive-composite.mjs)");
  // V = -5 (28 Dec 2026, H1 detector identity hold, bench/results/2026-12-28-detector-hold/CRITERIA.md): V = -4 plus the hold.
  const dh = V === -5 ? new DetectorIdentityHold() : null;
  if (dh && !doc.det) throw new Error("composite has no det");
  const measuredPatientK: number[] = [];
  // V = -7 (MP): two-person model every frame, continuity association, the attempt-2 hold fed with the OTHER poses'
  // outline boxes on the same frame, and the whole-rep check (a rep spanning any doubt is discarded, never counted).
  const mpHold = mp ? new DetectorIdentityHold() : null;
  const doubtTimes: number[] = []; let discardedReps = 0, discardedWrongReps = 0;
  // 29 Dec 2026 (bench/results/2026-12-29-whole-rep/CRITERIA.md): WR=1 on V = -4: whole-rep check on the guard's own signals.
  const wr = V === -4 && process.env.WR === "1";
  // 29 Dec 2026 (CRITERIA-schedule.md): DH_SCHED=every|P<n>|P<n>+T runs the detector only on scheduled/triggered frames.
  const sched = dh && process.env.DH_SCHED ? new DetectorSchedule(process.env.DH_SCHED) : null;
  const ran = new Set<number>(); let prevHold = false;
  const HY_D = Number(process.env.HY_D ?? 3), HY_EVERY = Number(process.env.HY_EVERY ?? 1);
  const hyReasons: Record<string, number> = {};
  let region: Region | null = null;
  const DT = 1000 / doc.fps;
  const sc = new SubjectContinuity({ multiple: "continuity", hardenedRecovery: process.env.HARDENED === "1", poseAwareIdentity: process.env.POSE_AWARE === "1", identityLock: process.env.IL === "1" });
  const sc1 = new SubjectContinuity({ multiple: "withhold" });
  let held = 0; const ilReasons: Record<string, number> = {};
  const readiness = new ReacquisitionReadiness(false), integrity = new PoseIntegrity(), smoother = new PoseSmoother({ keepUnsmoothed: true });
  let previous: Stamp | null = null;
  const tracker = new ExerciseTracker(def, { placement: true, framing: framingFor(def), startFootRoom: START_FOOT_ROOM, peakRefinement: true, resetCycleOnReacquisition: true, ...(V === -4 && process.env.WR === "2" ? { wholeRepIdentity: true } : {}) });
  let last2 = -Infinity, wrong = 0, present = 0, delivered = 0, two = 0, est = 0, prevOne = false, reps = 0, firstTwoAfter: number | null = null;
  let gap = 0, interruptions = 0;
  let absent = 0, unknown = 0, suspectReps = 0, suspectFaults = 0, lastSuspect = -Infinity;
  // P0 identity investigation (25 Dec 2026): reps whose span holds ANY wrong-person frame, faults on wrong frames, and
  // wrong frames that reached the tracker as a measured (non-held) frame.
  const wrongTimes: number[] = []; let wrongReps = 0, wrongFaults = 0, wrongAngles = 0;
  // Sprint 2 Day 1: measurement-level contamination (bench/sprint-2/contamination.ts).
  // Sprint 2 candidate A (ANCHOR=1, V=-4 only): start-zone identity anchor; held frames are never measured and the
  // first frame after a suspension carries identity doubt (whole-rep check voids a rep spanning the pause).
  const anchor = V === -4 && process.env.ANCHOR === "1" ? new IdentityAnchor(def.id, { axis: process.env.ANCHOR_AXIS === "sideways" ? "sideways" : "full" }) : null; let anchorResumed = false, anchorHeld = 0;
  const countedReps: CountedRep[] = [], raisedFaults: RaisedFault[] = [], measuredWrongTimes: number[] = [];
  for (let k = 0; k < doc.k; k++) {
    const t = Math.round(k * DT);
    if (gate) { const j = k - HY_D; if (j >= 0 && j % HY_EVERY === 0) gate.detector({ t: Math.round(j * DT), boxes: doc.det![j]! }); }
    if (dh) { const j = k - HY_D; if (j >= 0 && (!sched || ran.has(j))) dh.detector({ t: Math.round(j * DT), boxes: doc.det![j]! }); }
    // V = -3 (P0 identity investigation, 25 Dec 2026): the original upstream camera for patients: one-person model, no
    // identity guard; whatever MediaPipe returns is measured.
    // V = -4 (25 Dec 2026 jitter trial): one-person model WITH the identity guard, as the app runs with twoPersonDetection
    // off (SubjectContinuity multiple "withhold", select() on the single candidate).
    const one = mp ? false : V === -3 || V === -4 || V === -5 ? true : gate ? gate.decide(t, { needsVerification: sc.needsVerification }) === "one" : sentinel
      ? schedule!.decide(t, sentinel.update(Uint8Array.from(atob(doc.luma![k]!), (ch) => ch.charCodeAt(0)), region), region !== null && !sc.needsVerification) === "one"
      : V > 0 && !sc.needsVerification && t - last2 < V;
    const cand = (one ? doc.one[k]! : doc.two[k]!).map((a) => unpackDiagFrame(a));
    if (!one) { last2 = t; two++; est += 54; if (k >= doc.ke && firstTwoAfter === null) firstTwoAfter = (k - doc.ke) * DT; } else est += prevOne ? 31 : 42;
    prevOne = one;
    const picked = V === -3 ? (cand[0] ?? null) : V === -4 || V === -5 ? sc1.select(cand) : one ? sc.selectPrimaryOnly(cand) : sc.select(cand);
    // IL (identityLock): a held frame is tracked but never measured.
    if (sched && sched.decide(k, picked, { reacquired: sc1.needsReadiness || !!dh?.needsReadiness, holding: prevHold })) ran.add(k);
    let mpHeld = false;
    if (mpHold) {
      const boxes = cand.filter((c) => c !== picked).map((c) => patientRegion(c)?.box).filter((b): b is NonNullable<typeof b> => !!b).map((b) => [b[0], b[1], b[2], b[3], 1] as PersonBox);
      mpHold.detector({ t, boxes });
      mpHeld = mpHold.hold(t, picked);
      if (mpHeld || sc.needsVerification || sc.needsReadiness || (picked && sc.held)) doubtTimes.push(t);
    }
    const dhHold = (dh ? dh.hold(t, picked) : false) || mpHeld;
    if (wr && (!picked || sc1.needsVerification || sc1.needsReadiness)) doubtTimes.push(t);
    prevHold = dhHold;
    let sel = (picked && V !== -3 && sc.held) || dhHold ? null : picked;
    if (sel && anchor) { if (anchor.update(sel).hold) { sel = null; anchorResumed = true; anchorHeld++; if (wr) doubtTimes.push(t); } }
    if (picked && !sel) held++;
    if (process.env.IL_TRACE && sc.holdReason && sc.held) ilReasons[sc.holdReason] = (ilReasons[sc.holdReason] ?? 0) + 1;
    if (gate) { if (!one) gate.ranTwo(t); else if (!sel) gate.refused(t); if (sel) gate.accepted(sel); }
    if (gate && process.env.HY_TRACE) hyReasons[`${gate.lastReason}${one ? "" : sc.needsVerification ? "(nv)" : ""}`] = (hyReasons[`${gate.lastReason}${one ? "" : sc.needsVerification ? "(nv)" : ""}`] ?? 0) + 1;
    if (schedule && !one && cand.length > 1) schedule.doubt();
    region = sel ? poseRegion(sel.image) : null;
    const { visible, who } = scoreSelection(doc.truth[k]!, sel ? torso(sel) : null, sel?.aspect ?? 1);
    if (visible) present++;
    trace?.push({ k, one, n: cand.length, reason: sc.lastReason ?? "", who });
    if (sel) {
      if (who === "patient") delivered++;
      if (who === "unknown") unknown++;
      if (who === "absent") absent++;
      if (who === "other" || who === "absent") { wrong++; lastSuspect = sel.t; wrongTimes.push(sel.t); }
      if (gap && k > gap) interruptions++;
      gap = 0;
      if (V !== -3 && (V === -4 || V === -5 ? sc1 : sc).needsReadiness) readiness.require();
      if (dh?.needsReadiness) { readiness.require(); dh.needsReadiness = false; }
      if (mpHold?.needsReadiness) { readiness.require(); mpHold.needsReadiness = false; doubtTimes.push(t); }
      if (readiness.pending) integrity.reset();
      if (resetDisplay(previous, sel, readiness.pending)) smoother.reset();
      previous = sel;
      let f = readiness.deliver(smoother.apply(integrity.apply(sel)));
      // WR=2: the tracker's own wholeRepIdentity option, fed exactly as the app feeds it (pose.ts).
      if (f && V === -4 && process.env.WR === "2" && (sc1.needsVerification || sc1.needsReadiness || anchorResumed)) f = Object.assign({ ...f }, { identityDoubt: true });
      if (f) anchorResumed = false;
      const isWrong = who === "other" || who === "absent";
      if (isWrong && f) { wrongAngles++; measuredWrongTimes.push(sel.t); }
      // 29 Dec 2026 (WRONG_LOG=1): why a wrong-person frame reached measurement: the detector's boxes 3 frames earlier
      // (what the hold saw) and on this frame, and whether either counted as "someone near" for the measured person.
      if (isWrong && f && process.env.WRONG_LOG && doc.det) {
        const pb = patientRegion(sel)?.box, near = (j: number) => (j >= 0 && pb ? someoneNear(pb, doc.det![j]!) : null);
        console.error(`WRONG V${V} ${doc.scenario} k=${k} sinceEntry=${k - doc.ke} who=${who} truthOthers=${doc.truth[k]!.others.length} boxesSeen(k-${HY_D})=${doc.det[k - HY_D]?.filter((b) => b[4] >= 0.3).length ?? "-"} nearSeen=${near(k - HY_D)} boxesNow=${doc.det[k].filter((b) => b[4] >= 0.3).length} nearNow=${near(k)}`);
      }
      if (f && who === "patient") measuredPatientK.push(k);
      for (const e of tracker.update(f)) {
        if (e.type === "rep" && e.rep.full && (mp || wr) && doubtTimes.some((d) => d >= e.rep.startMs && d <= e.rep.endMs)) {
          discardedReps++;
          if (wrongTimes.some((w) => w >= e.rep.startMs && w <= e.rep.endMs)) discardedWrongReps++;
          continue;
        }
        if (e.type === "rep" && e.rep.full) {
          reps++; countedReps.push({ startMs: e.rep.startMs, endMs: e.rep.endMs });
          if (lastSuspect >= e.rep.startMs && lastSuspect <= e.rep.endMs) suspectReps++;
          if (wrongTimes.some((w) => w >= e.rep.startMs && w <= e.rep.endMs)) wrongReps++;
        }
        if (e.type === "fault" && sel.t === lastSuspect) suspectFaults++;
        if (e.type === "fault" && isWrong) wrongFaults++;
        if (e.type === "fault") raisedFaults.push({ t: sel.t, onWrongFrame: isWrong });
      }
    } else { gap++; tracker.miss(); }
  }
  if (process.env.IL_TRACE) console.error(doc.scenario, "IL holds by trigger", JSON.stringify(ilReasons));
  if (gate && process.env.HY_TRACE) console.error(doc.scenario, JSON.stringify(hyReasons), "reason of the last guard doubt:", sc.lastReason);
  // Recovery (DH-4): from the other person's last frame to the first measured patient frame after it.
  let lastOther = -1;
  for (let k = 0; k < doc.k; k++) if (doc.truth[k]!.others.length) lastOther = k;
  const back = lastOther >= 0 && lastOther < doc.k - 1 ? measuredPatientK.find((k) => k > lastOther) : undefined;
  const recoverMs = back === undefined ? null : Math.round((back - lastOther) * DT);
  return { discardedReps, discardedWrongReps, detRunShare: sched ? sched.stats.runs / sched.stats.frames : dh ? 1 : null, scenario: doc.scenario, V, recoverMs, wrong, absent, unknown, avail: present ? Math.round((100 * delivered) / present) : null, blindMs: firstTwoAfter, interruptions, twoShare: Math.round((100 * two) / doc.k), estMs: Math.round((est / doc.k) * 10) / 10, reps, suspectReps, suspectFaults, wrongReps, wrongFaults, wrongAngles, contam: contamination(countedReps, raisedFaults, measuredWrongTimes), anchorHeld, patientFrames: present, patientMeasured: measuredPatientK.length, held };
}

if (!process.env.NO_MAIN && (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, "/")}` || process.argv[1]?.endsWith("adaptive-replay.ts"))) {
  console.log("scenario        V    wrong  avail%  blind ms  interrupt  two%  est ms  reps  absent  unknown  suspectReps  suspectFaults  wrongReps  wrongFaults  wrongMeasd  held");
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".adaptive.json.gz")).sort()) {
    const doc = JSON.parse(gunzipSync(readFileSync(join(dir, f))).toString());
    for (const V of VS) {
      const r = replay(doc, V);
      console.log(`${r.scenario.padEnd(14)} ${[V, r.wrong, r.avail ?? "-", r.blindMs ?? "-", r.interruptions, r.twoShare, r.estMs, r.reps, r.absent, r.unknown, r.suspectReps, r.suspectFaults, r.wrongReps ?? 0, r.wrongFaults ?? 0, r.wrongAngles ?? 0, r.held ?? 0].map((v, i) => String(v).padStart([4, 7, 7, 9, 10, 5, 7, 5, 7, 8, 12, 14, 10, 11, 11, 6][i]!)).join(" ")}`);
    }
  }
}
