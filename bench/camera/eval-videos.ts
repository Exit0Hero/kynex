// DEVELOPMENT ONLY: replays extracted landmarks (extract-batch.mjs output) through the patient app's engine with the
// patient defaults (PoseSmoother keeping unsmoothed landmarks + ExerciseTracker with placement, framing and rep peak
// refinement, as ExerciseRun builds it) and writes a per-video and per-exercise report. Optional reference labels
// (independent annotations, never the engine's own output) give count error per video.
//
//   node bench/camera/eval-videos.ts <dir with *.pf.json.gz> <map.tsv> <out.md> [labels.tsv]
// map.tsv: "<id>\t<exercise id>\t<split>\t<kind>" (kind: demo | patient | public). labels.tsv: "<id>\t<reps>\t<note>[\t<scored|report-only>]".
import { appendFileSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseCountLabels } from "../src/count-labels.ts";
import type { RecordedClip } from "../src/recorded-events.ts";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { ExerciseTracker, framingFor, headFramingEligible, type SessionResult, type TrackerEvent } from "../../lib/motion-experimental/src/tracker.ts";
// HEAD_FRAMING=1 (23 Dec 2026 investigation): neck exercises use head-and-shoulders framing and anchoring.
const HEAD = process.env.HEAD_FRAMING === "1";
const TRACE = process.env.TRACE;
import { getExercise } from "../../lib/motion-experimental/src/exercises/index.ts";
import { hiddenLandmarks } from "../../lib/motion-experimental/src/geometry.ts";
import { START_FOOT_ROOM } from "../../lib/motion-experimental/src/framing.ts";
import { unpackDiagFrame } from "../../lib/motion-experimental/src/replay.ts";
import { JointJumpGuard } from "../../lib/motion-experimental/src/joint-jump.ts";
import { LimbSwapGuard } from "../../lib/motion-experimental/src/limb-swap.ts";
import { PoseIntegrity } from "../../artifacts/web/src/lib/pose-integrity.ts";
import { resetDisplay, type Stamp } from "../../artifacts/web/src/lib/camera-continuity.ts";
import { SubjectContinuity } from "../../artifacts/web/src/lib/subject-continuity.ts";
import { IdentityAnchor } from "../../lib/motion-experimental/src/identity-anchor.ts";
import { DetectorIdentityHold } from "../../artifacts/web/src/lib/identity-hold.ts";
import { patientRegion } from "../../artifacts/web/src/lib/hybrid-gate.ts";
import { DetectorSchedule } from "../src/detector-schedule.ts";
import { existsSync } from "node:fs";
// GUARDS=subject,integrity,swap,jump[,adaptive]|none: the stages of artifacts/web/src/lib/pose.ts before smoothing, in
// its order. Default "subject,integrity" = the patient defaults (EXPERIMENTAL_SWITCHES: subjectContinuity with
// twoPersonDetection + continuitySelection, outlierRejection on, limbSwapGuard and jointJumpGuard off). "subject" uses
// every person in the file (extra poses exist only in files extracted with NUM_POSES > 1); a withheld frame is a miss. Reports the share of frames in which the jump/swap guards flagged anything (stability, separate
// from counting).
const LOSS_RECOVERY = !!(process.env.OPTS && JSON.parse(process.env.OPTS).lossRecovery);
const GUARDS = new Set((process.env.GUARDS ?? "subject,integrity").split(",").filter((g) => g && g !== "none"));
let flaggedFrames = 0, guardedFrames = 0;

const [dir, mapPath, outPath, labelsPath] = process.argv.slice(2);
if (!dir || !mapPath || !outPath) { console.error("usage: eval-videos.ts <dir> <map.tsv> <out.md> [labels.tsv]"); process.exit(2); }
const tsv = (p: string) => readFileSync(p, "utf8").split("\n").map((l) => l.replace(/\r$/, "")).filter((l) => l && !l.startsWith("#")).map((l) => l.split("\t"));
const map = new Map(tsv(mapPath).map(([id, ex, split, kind]) => [id!, { ex: ex!, split: split ?? "dev", kind: kind ?? "demo" }]));
const labels = parseCountLabels(labelsPath ? readFileSync(labelsPath, "utf8") : "");

export interface VideoRow extends RecordedClip {
  kind: string; seconds: number; frames: number; personPct: number; requiredPct: number; trackerVisiblePct: number;
  reacquisitions: number; flaggedPct: number; withheldPct: number; full: number; partial: number; uncertain: number; label: number | null; countErr: number | null;
  faults: Record<string, number>; coverage?: SessionResult["coverage"]; coverageSpanMs: number; faultEvents: number; framingEvents: number; detectMed: number | null; detectP95: number | null; multiPerson: number;
}
const rows: VideoRow[] = [];
for (const f of readdirSync(dir).filter((x) => x.endsWith(".pf.json.gz")).sort()) {
  const id = f.replace(/\.pf\.json\.gz$/, "");
  const m = map.get(id);
  if (!m || m.ex === "-") continue;
  const def = getExercise(m.ex);
  if (!def) { console.error(`${id}: unknown exercise ${m.ex}`); continue; }
  const j = JSON.parse(gunzipSync(readFileSync(join(dir, f))).toString()) as { fps: number; frames: number[][]; extra?: Record<string, number[][]>; meta?: Record<string, unknown> };
  const head = HEAD && headFramingEligible(def);
  const subject = GUARDS.has("subject") ? new SubjectContinuity({ multiple: "continuity", anchor: head ? "head-shoulders" : "torso", hardenedRecovery: process.env.HARDENED === "1", poseAwareIdentity: process.env.POSE_AWARE === "1", identityLock: process.env.IL === "1" }) : null;
  let withheld = 0, reacquisitions = 0; const ilHolds: Record<string, number> = {};
  let previous: Stamp | null = null;
  const sm = new PoseSmoother({ keepUnsmoothed: true } as never);
  const integrity = GUARDS.has("integrity") ? new PoseIntegrity() : null;
  const swapGroups = def.laterality !== "bilateral" ? (["arms", "legs"] as const) : [];
  // H13 (28 Dec 2026): GUARDS=...,swaprestore runs the guard in restore mode (switch limbSwapRestore).
  const swap = (GUARDS.has("swap") || GUARDS.has("swaprestore")) && swapGroups.length ? new LimbSwapGuard({ groups: [...swapGroups], restore: GUARDS.has("swaprestore") }) : null;
  const jump = GUARDS.has("jump") ? new JointJumpGuard({ adaptive: GUARDS.has("adaptive") }) : null;
  let clipFlagged = 0;
  // H1 (28 Dec 2026): DH=<dir with <id>.det.json.gz> runs the detector identity hold on recorded person boxes (3 frames late).
  const detPath = process.env.DH ? join(process.env.DH, `${id}.det.json.gz`) : null;
  const det = detPath && existsSync(detPath) ? (JSON.parse(gunzipSync(readFileSync(detPath)).toString()) as { boxes: [number, number, number, number, number][][] }).boxes : null;
  const dh = det ? new DetectorIdentityHold() : null;
  if (process.env.DH && !det) console.error(`DH ${id}: no recorded boxes`);
  // 29 Dec 2026 (CRITERIA-schedule.md): DH_SCHED=every|P<n>|P<n>+T; a frame without a person counts as tracking loss.
  const sched = dh && process.env.DH_SCHED ? new DetectorSchedule(process.env.DH_SCHED) : null;
  const ran = new Set<number>(); let prevHold = false;
  // 29 Dec 2026 (bench/results/2026-12-29-multi-person/CRITERIA.md): MP=1 with a two-person extraction: the attempt-2
  // hold fed with the other poses' outline boxes on the same frame, plus the whole-rep check (a rep spanning a doubt is
  // discarded). Needs GUARDS with subject (continuity association).
  const mpHold = process.env.MP === "1" ? new DetectorIdentityHold() : null;
  // 29 Dec 2026 (bench/results/2026-12-29-whole-rep/CRITERIA.md): WR=1 whole-rep check on the guard's own signals.
  const wr = process.env.WR === "1";
  const doubt: number[] = [];
  const tr = new ExerciseTracker(def, { placement: true, resetCycleOnReacquisition: true, framing: head ? "head" : framingFor(def), startFootRoom: process.env.FOOT_ROOM ? Number(process.env.FOOT_ROOM) : START_FOOT_ROOM, peakRefinement: true, restBeforeFirstRep: process.env.REST_FIRST === "1", unseenPeakFirstRep: process.env.UNSEEN_PEAK === "1", ...(process.env.WR === "2" ? { wholeRepIdentity: true } : {}), ...(process.env.OPTS ? JSON.parse(process.env.OPTS) : {}) } as never);
  const events: TrackerEvent[] = [];
  // Sprint 2 candidate A (ANCHOR=1): start-zone identity anchor after the guard; a held frame is never measured.
  const anchor = process.env.ANCHOR === "1" ? new IdentityAnchor(m.ex, { axis: process.env.ANCHOR_AXIS === "sideways" ? "sideways" : "full" }) : null; let anchorHeld = 0;
  let person = 0, required = 0;
  const need = [...new Set(def.required("left").concat(def.required("right")))];
  // 29 Dec 2026 (bench/results/2026-12-29-whole-rep/RESULT-solo-interruptions.md): INJECT='{"spans":"<baseline.json>",
  // "pos":0.5,"ms":300}' blanks the frames of every second counted rep of the baseline run, from pos (share of the rep's
  // duration, measured from its start) for ms milliseconds: a tracking loss inserted into real recordings.
  const inj = process.env.INJECT ? JSON.parse(process.env.INJECT) as { spans: string; pos: number; ms: number } : null;
  const injWin = inj ? ((JSON.parse(readFileSync(inj.spans, "utf8")) as { id: string; predictions: { startMs: number; endMs: number; full: boolean }[] }[]).find((x) => x.id === id)?.predictions.filter((p) => p.full).filter((_, k) => k % 2 === 1).map((p) => { const a0 = p.startMs + inj.pos * (p.endMs - p.startMs); return [a0, a0 + inj.ms] as const; }) ?? []) : [];
  for (let [fi, a] of j.frames.entries()) {
    if (injWin.length && a.length > 1) { const tt = unpackDiagFrame(a).t; if (injWin.some(([x, y]) => tt >= x && tt < y)) a = [tt]; }
    if (dh && fi >= 3 && det![fi - 3] && (!sched || ran.has(fi - 3))) dh.detector({ t: unpackDiagFrame(j.frames[fi - 3]!.length > 1 ? j.frames[fi - 3]! : a).t, boxes: det![fi - 3]! });
    if (a.length <= 1) { if (wr && a.length === 1) doubt.push(a[0]!); if (sched && sched.decide(fi, null, { reacquired: false, holding: prevHold })) ran.add(fi); if (subject) subject.select([]); tr.miss("noPose"); continue; }
    person++;
    let raw = unpackDiagFrame(a);
    if (subject) {
      const cands = [raw, ...(j.extra?.[fi] ?? []).map((e) => unpackDiagFrame(e))];
      const chosen = subject.select(cands);
      if (mpHold) {
        const boxes = cands.filter((c) => c !== chosen).map((c) => patientRegion(c)?.box).filter((b): b is NonNullable<typeof b> => !!b).map((b) => [b[0], b[1], b[2], b[3], 1] as [number, number, number, number, number]);
        mpHold.detector({ t: raw.t, boxes });
        const held = mpHold.hold(raw.t, chosen);
        if (held || !chosen || subject.held || subject.needsVerification || subject.needsReadiness) doubt.push(raw.t);
        if (held) { withheld++; tr.miss(); continue; }
        if (mpHold.needsReadiness) { mpHold.needsReadiness = false; doubt.push(raw.t); if (chosen) chosen.reacquired = true; }
      }
      if (chosen && subject.held && process.env.IL_TRACE) ilHolds[subject.holdReason ?? "?"] = (ilHolds[subject.holdReason ?? "?"] ?? 0) + 1;
      if (wr && (!chosen || subject.held || subject.needsVerification || subject.needsReadiness)) doubt.push(raw.t);
      if (process.env.DOUBT_TRACE === id && (subject.needsVerification || subject.needsReadiness || subject.held)) console.error(`DT ${Math.round(raw.t)} ver=${subject.needsVerification} ready=${subject.needsReadiness} held=${subject.held} reason=${(subject as unknown as { lastReason?: string }).lastReason} slr=${subject.sameLockRecovery} flags=${JSON.stringify((({ verifyNext, anchor, interrupted, softMiss, reacq, streak, sizeDoubt }) => ({ verifyNext, anchor: !!anchor, interrupted, softMiss, reacq: !!reacq, streak, sizeDoubt }))(subject as never))}`);
      // Loss recovery attempt 2 (Sprint 2 Day 5): a frame withheld only while the same lock is re-confirmed after a no-pose
      // stretch is part of that loss for the tracker; every other withheld frame is an identity doubt as before.
      if (!chosen || subject.held) { withheld++; tr.miss(LOSS_RECOVERY && subject.sameLockRecovery === "recovering" ? "noPose" : "identity"); continue; } // IL: a held frame is never measured
      raw = subject.needsReadiness ? { ...chosen, reacquired: true } : chosen;
      // WR=2: the tracker's own wholeRepIdentity option, fed exactly as the app feeds it (pose.ts).
      if (process.env.WR === "2" && (subject.needsVerification || subject.needsReadiness) && !(LOSS_RECOVERY && subject.sameLockRecovery === "settling")) raw = Object.assign({ ...raw }, { identityDoubt: true });
    }
    if (anchor && anchor.update(raw).hold) { anchorHeld++; withheld++; tr.miss(); continue; }
    if (dh) {
      if (sched && sched.decide(fi, raw, { reacquired: !!raw.reacquired || dh.needsReadiness, holding: prevHold })) ran.add(fi);
      prevHold = dh.hold(raw.t, raw);
      if (prevHold) { withheld++; tr.miss(); continue; }
      if (dh.needsReadiness) { raw = { ...raw, reacquired: true }; dh.needsReadiness = false; }
    }
    if (raw.reacquired) {
      reacquisitions++;
      integrity?.reset();
      swap?.reset();
      jump?.reset();
    }
    if (resetDisplay(previous, raw, raw.reacquired)) sm.reset();
    previous = { t: raw.t, aspect: raw.aspect };
    if (integrity) raw = integrity.apply(raw);
    let flagged = false;
    if (swap) { const d = swap.apply(raw); raw = d.frame; if (d.swapped.length) flagged = true; }
    if (jump) { const d = jump.apply(raw); raw = d.frame; if (d.jumped.length) flagged = true; }
    if (swap || jump) { guardedFrames++; if (flagged) { flaggedFrames++; clipFlagged++; } }
    const fr = sm.apply(raw);
    const seen = def.laterality === "bilateral" ? !hiddenLandmarks(fr, need, 0.5).length : !hiddenLandmarks(fr, def.required("left"), 0.5).length || !hiddenLandmarks(fr, def.required("right"), 0.5).length;
    if (seen) required++;
    const evs = tr.update(fr);
    events.push(...evs);
    // TRACE=<clip id>: per-clip diagnosis (status twice a second, every event).
    if (TRACE === id || TRACE === "*") {
      const sn = tr.snapshot(), t = (fi / j.fps).toFixed(2);
      if (fi % Math.max(1, Math.round(j.fps / 2)) === 0) console.error(`${TRACE === "*" ? id + " " : ""}${t}s status=${sn.status} placed=${sn.placed} vis=${sn.visibility} notCounting=${JSON.stringify(sn.notCounting)} rej=${JSON.stringify(sn.lastRejection)} framing=${JSON.stringify(sn.framing)} turn=${JSON.stringify(sn.turn)} values=${JSON.stringify(Object.fromEntries(Object.entries(sn.values).map(([k, v]) => [k, v == null ? v : Math.round(v)])))} prog=${sn.progress.toFixed(2)} phase=${sn.phase} reps=${sn.reps.full}/${sn.reps.total} missing=${JSON.stringify(sn.missing)}`);
      for (const e of evs) console.error(`${TRACE === "*" ? id + " " : ""}${t}s EVENT ${JSON.stringify(e).slice(0, 220)}`);
    }
  }
  if (dh && process.env.DH_LOG) console.error(`DHLOG ${id} ${JSON.stringify(dh.stats)}${sched ? ` runs ${sched.stats.runs}/${sched.stats.frames} ${JSON.stringify(sched.stats.triggered)}` : ""}`);
  if (process.env.SWAP_LOG && swap) console.error(`SWAP ${id} restored ${JSON.stringify(swap.restoredCounts)} uncertain ${JSON.stringify(swap.counts)}`);
  if (process.env.IL_TRACE && Object.keys(ilHolds).length) console.error(`IL ${id} ${JSON.stringify(ilHolds)}`);
  const res = tr.finish();
  let mpDiscarded = 0;
  if (wr && process.env.WR_LOG) console.error(`WRLOG ${id} doubtFrames ${doubt.length} fullReps ${res.reps.filter((r) => r.full).length} repsWithDoubtInside ${res.reps.filter((r) => r.full && doubt.some((d) => d >= r.startMs && d <= r.endMs)).length}`);
  if (mpHold || wr) for (const r of res.reps) if (r.full && doubt.some((d) => d >= r.startMs && d <= r.endMs)) { (r as { full: boolean }).full = false; mpDiscarded++; }
  // MOVES=<file.jsonl> (27 Dec 2026, movement audit): every movement the engine saw in this clip, one line each, with its
  // outcome (completed, completed-deviation, partial, uncertain, or small = started but never an attempt).
  if (process.env.MOVES) {
    const t0 = res.startedAt;
    const line = (o: { startMs: number; endMs: number; side: string | null; peak: number; progress: number }, outcome: string, extra: object) =>
      appendFileSync(process.env.MOVES!, JSON.stringify({ clip: id, exercise: m.ex, start: Math.round((o.startMs - t0) / 100) / 10, end: Math.round((o.endMs - t0) / 100) / 10, side: o.side, peak: Math.round(o.peak * 10) / 10, progress: Math.round(o.progress * 100) / 100, outcome, ...extra }) + "\n");
    for (const r of res.reps) line(r, r.classification ?? (r.full ? "completed" : "partial"), { heldMs: Math.round(r.heldMs), faults: r.faults, unassessed: r.unassessed ?? [], reachedFull: r.analysis?.movement?.reachedFull, heldEnough: r.analysis?.movement?.heldEnough });
    for (const r of res.uncertain) line(r, "uncertain", { reason: r.uncertainReason, faults: r.faults });
    for (const m of res.small ?? []) line(m, "small", { reason: m.reason });
  }
  const faults: Record<string, number> = {};
  for (const e of events) if (e.type === "fault") faults[e.fault.id] = (faults[e.fault.id] ?? 0) + 1;
  const full = res.reps.filter((r) => r.full).length;
  const reference = labels.get(id);
  const lab = reference?.reportOnly ? null : reference?.reps ?? null;
  const meta = j.meta ?? {};
  rows.push({
    ...(reference?.reportOnly ? { excludedReason: reference.note, referenceCount: reference.reps } : {}),
    id, exercise: m.ex, split: m.split, kind: m.kind, seconds: Math.round(j.frames.length / j.fps), frames: j.frames.length,
    personPct: Math.round((100 * person) / Math.max(1, j.frames.length)), requiredPct: Math.round((100 * required) / Math.max(1, j.frames.length)),
    trackerVisiblePct: Math.round(100 * res.visibleRatio),
    durationMs: 1000 * j.frames.length / j.fps,
    predictions: res.reps.map(({ startMs, endMs, full, side, peak, observations }) => ({ startMs, endMs, full, side, peak, turnAtPeak: observations?.turnAtPeak ?? null })),
    placed: events.some(e => e.type === "placement" && e.ok), reacquisitions, ...(anchor || process.env.SCORECARD === "1" ? { anchorHeld, anchorSuspensions: anchor?.stats.suspensions ?? 0, measuredFrames: person - withheld, discarded: res.discarded?.length ?? 0 } : {}), ...(mpHold || wr ? { mpDiscarded, mpHeld: mpHold?.stats.heldFrames ?? 0 } : {}),
    flaggedPct: Math.round((100 * clipFlagged) / Math.max(1, person)), withheldPct: Math.round((100 * withheld) / Math.max(1, person)),
    full, partial: res.reps.length - full, uncertain: res.uncertain?.length ?? 0, label: lab, countErr: lab === null ? null : full - lab,
    faults, coverage: res.coverage, coverageSpanMs: Math.round(res.endedAt) - Math.round(res.startedAt), faultEvents: events.filter((e) => e.type === "fault").length, framingEvents: events.filter((e) => e.type === "framing").length,
    detectMed: (meta.detectMsMedian as number) ?? null, detectP95: (meta.detectMsP95 as number) ?? null, multiPerson: (meta.multiPerson as number) ?? 0,
  });
}
const md = [
  "| video | exercise | split | kind | s | person % | static definition joints % | tracker visible % of submitted poses | full | partial | uncertain | label | count err | correction events (by rule) | framing events | detect ms med / p95 | frames with 2+ people | subject withheld % |",
  "|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|",
  ...rows.map((r) => `| ${r.id} | ${r.exercise} | ${r.split} | ${r.kind} | ${r.seconds} | ${r.personPct} | ${r.requiredPct} | ${r.trackerVisiblePct} | ${r.full} | ${r.partial} | ${r.uncertain} | ${r.label ?? "–"} | ${r.countErr ?? "–"} | ${Object.entries(r.faults).map(([k, v]) => `${k} ${v}`).join(", ") || "0"} | ${r.framingEvents} | ${r.detectMed ?? "–"} / ${r.detectP95 ?? "–"} | ${r.multiPerson} | ${r.withheldPct} |`),
];
md.push("", "Placement refusals include every clip that never passed initial placement. They remain in overall counts. A refusal requires separate human review.", "",
  "| Split | Clips | Never placed | Refusal % | Reacquisitions | Accepted labelled clips | Accepted full-count absolute error |",
  "|---|---|---|---|---|---|---|");
for (const split of new Set(rows.map(r => r.split))) {
  const group = rows.filter(r => r.split === split);
  const refused = group.filter(r => !r.placed).length;
  const accepted = group.filter(r => r.placed && r.label !== null);
  md.push(`| ${split} | ${group.length} | ${refused} | ${(100 * refused / group.length).toFixed(1)} | ${group.reduce((n,r) => n + r.reacquisitions, 0)} | ${accepted.length} | ${accepted.length ? accepted.reduce((n,r) => n + Math.abs(r.countErr!), 0) : "–"} |`);
}
const excluded = rows.filter(r => r.excludedReason);
if (excluded.length) md.push("", "Report-only clips (excluded from count and event accuracy):", ...excluded.map(r => "- " + r.id + ": " + r.excludedReason));
const lab = rows.filter((r) => r.label !== null);
if (lab.length) {
  const exact = lab.filter((r) => r.countErr === 0).length, abs = lab.reduce((s, r) => s + Math.abs(r.countErr!), 0), labReps = lab.reduce((s, r) => s + r.label!, 0);
  const exactAny = lab.filter((r) => r.full + r.partial === r.label).length, absAny = lab.reduce((s, r) => s + Math.abs(r.full + r.partial - r.label!), 0);
  if (GUARDS.size) md.push("", `Guards: ${[...GUARDS].join(", ")}. Frames with a flagged joint (jump/swap): ${flaggedFrames} of ${guardedFrames} (${(100 * flaggedFrames / Math.max(1, guardedFrames)).toFixed(1)}%). Per clip: ${rows.filter((r) => r.flaggedPct > 0).map((r) => `${r.id} ${r.flaggedPct}%`).join(", ") || "none"}.`);
  md.push("", `Labelled videos: ${lab.length} (${labReps} labelled reps). Full reps only: exact ${exact}/${lab.length}, total |count error| ${abs}. Full + partial (every recorded attempt): exact ${exactAny}/${lab.length}, total |error| ${absAny}.`);
}
// Assessment coverage (28 Dec 2026, bench/results/2026-12-28-assessment-coverage): share of each clip's time in each
// tracker status. Diagnostics only. C1: the buckets must add up to the clip's span exactly.
const cov = rows.filter((r) => r.coverage);
if (cov.length) {
  const keys = ["placing", "calibrating", "not-visible", "wrong-view", "ready", "active", "holding", "untracked"] as const;
  const pct = (r: VideoRow, k: (typeof keys)[number]) => (r.coverageSpanMs ? Math.round((100 * r.coverage!.ms[k]) / r.coverageSpanMs) : 0);
  const bad = cov.filter((r) => Object.values(r.coverage!.ms).reduce((a, b) => a + b, 0) !== r.coverageSpanMs);
  md.push("", "### Assessment coverage (% of each clip's time; diagnostics only)", "",
    `| video | assessable % | ${keys.join(" | ")} | tracking gaps | re-acquired |`, `|---|---|${keys.map(() => "---").join("|")}|---|---|`,
    ...cov.map((r) => `| ${r.id} | ${Math.round(100 * r.coverage!.assessableShare)} | ${keys.map((k) => pct(r, k)).join(" | ")} | ${r.coverage!.trackingGaps} | ${r.coverage!.reacquisitions} |`),
    "", `Coverage consistency (C1): ${cov.length - bad.length}/${cov.length} clips add up exactly${bad.length ? `; mismatched: ${bad.map((r) => r.id).join(", ")}` : ""}.`);
}
// Body turn at each rep's peak (28 Dec 2026, bench/results/2026-12-28-view-at-peak): per exercise, how far from the
// intended view real reps happened. Diagnostics only.
{
  const byEx = new Map<string, { view: string; turns: number[]; unknown: number }>();
  for (const r of rows) for (const p of r.predictions as { turnAtPeak?: number | null }[]) {
    const e = byEx.get(r.exercise) ?? { view: getExercise(r.exercise)?.view ?? "?", turns: [], unknown: 0 };
    if (typeof p.turnAtPeak === "number") e.turns.push(p.turnAtPeak); else e.unknown++;
    byEx.set(r.exercise, e);
  }
  if (byEx.size) {
    const q = (xs: number[], f: number) => xs.length ? [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(f * xs.length))] : null;
    md.push("", "### Body turn at each rep's peak (degrees; 0 = facing the camera, 90 = side-on; diagnostics only)", "",
      "| exercise | intended view | reps | median | 10th pct | 90th pct | turn unknown |", "|---|---|---|---|---|---|---|",
      ...[...byEx].map(([ex, e]) => `| ${ex} | ${e.view} | ${e.turns.length + e.unknown} | ${q(e.turns, 0.5) ?? "–"} | ${q(e.turns, 0.1) ?? "–"} | ${q(e.turns, 0.9) ?? "–"} | ${e.unknown} |`));
  }
}
writeFileSync(outPath, md.join("\n") + "\n");
writeFileSync(outPath.replace(/\.md$/, ".json"), JSON.stringify(rows, null, 1));
console.log(md.join("\n"));
