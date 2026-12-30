// Sprint 2 Day 5 (criteria bench/results/2026-12-30-sprint2-day5/CRITERIA.md, rules D5-4, D5-5, D5-6). SYNTHETIC.
//   node bench/sprint-2/interruption-matrix.ts [--out dir]
//
// The app's frame chain (artifacts/web/src/lib/pose.ts), in its order: person guard (SubjectContinuity) -> readiness
// after a recovery or re-acquisition (reacquired on the next delivered frame) -> identity anchor (IA) -> identityDoubt
// for the whole-rep check (WR) -> left/right restore (LR) -> measurement smoother -> tracker (WR, RR options). Not
// modelled: the integrity and joint-jump guards, the verifier, adaptive inference and the display path.
//
// Interruptions (each in one of 5 phases of rep 3 of 6): full camera obstruction (nobody in view 1-3 s), temporary
// tracking loss (nobody 0.1-0.6 s), partial body occlusion (the exercise's moving landmarks at visibility 0.1 and
// drifting, 0.3-1 s) and leaving and returning (nobody 2-4 s, back 0.15 torso lengths aside). Every combination of
// IA, WR, LR and RR (16). The loss-recovery candidate was closed after two attempts and is not included.
import { mkdirSync, writeFileSync } from "node:fs";
import { SubjectContinuity } from "../../artifacts/web/src/lib/subject-continuity.ts";
import { EXERCISES } from "../../lib/motion-experimental/src/exercises/index.ts";
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { START_FOOT_ROOM } from "../../lib/motion-experimental/src/framing.ts";
import { IdentityAnchor } from "../../lib/motion-experimental/src/identity-anchor.ts";
import { ARM_PAIRS, LEG_PAIRS, LimbSwapGuard } from "../../lib/motion-experimental/src/limb-swap.ts";
import { ExerciseTracker, framingFor, type TrackerEvent } from "../../lib/motion-experimental/src/tracker.ts";
import type { ExerciseDefinition, PoseFrame } from "../../lib/motion-experimental/src/types.ts";
import { makeFrame, type PoseParams } from "../../lib/motion-experimental/test/synthetic.ts";
import { EXTRA_PERTURBATIONS, generate } from "../src/synthetic.ts";
import { MOVES } from "../camera/view-sensitivity.ts";

const args = process.argv.slice(2);
const OUT = args.includes("--out") ? args[args.indexOf("--out") + 1]! : `${process.env.TEMP ?? "/tmp"}/kynex-interruption-matrix`;
mkdirSync(OUT, { recursive: true });

const FPS = 30, STILL = 3000, RISE = 1000, HOLD = 400, MOVE = 2 * RISE + HOLD, REST = 800, PERIOD = MOVE + REST, REPS = 6;
const repStart = (k: number) => STILL + k * PERIOD;
const EX = ["neck-rotation", "shoulder-abduction", "side-bend", "squat"];
const PHASES: Record<string, number> = { setup: 1200, start: repStart(2) + 80, mid: repStart(2) + RISE / 2, peak: repStart(2) + RISE + HOLD / 2, completion: repStart(2) + RISE + HOLD + RISE * 0.85 };
const KINDS: Record<string, number[]> = { obstruction: [1000, 2000, 3000], loss: [100, 300, 600], partial: [300, 600, 1000], leave: [2000, 4000] };
const MOVING: Record<string, number[]> = {
  "neck-rotation": [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], "shoulder-abduction": [13, 15, 17, 19, 21],
  "side-bend": [11, 12, 13, 14], squat: [25, 26, 27, 28, 29, 30, 31, 32],
};
const SHIFT = 0.031; // 0.15 torso lengths in image units for the synthetic person (torso 0.5 m, 2.4 m field of view)

function level(t: number): number {
  for (let k = 0; k < REPS; k++) {
    const u = t - repStart(k);
    if (u < 0 || u > MOVE) continue;
    if (u < RISE) return 0.5 - 0.5 * Math.cos((Math.PI * u) / RISE);
    if (u < RISE + HOLD) return 1;
    return 0.5 + 0.5 * Math.cos((Math.PI * (u - RISE - HOLD)) / RISE);
  }
  return 0;
}
const pose = (move: PoseParams, a: number): PoseParams => Object.fromEntries(Object.entries(move).map(([k, v]) => [k, (v as number) * a])) as PoseParams;
const shift = (f: PoseFrame, dx: number, dy: number): PoseFrame => ({ ...f, image: f.image.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy })) });

type Feat = { IA: boolean; WR: boolean; LR: boolean; RR: boolean };
const COMBOS: Feat[] = [];
for (let b = 0; b < 16; b++) COMBOS.push({ IA: !!(b & 1), WR: !!(b & 2), LR: !!(b & 4), RR: !!(b & 8) });
const label = (c: Feat) => (Object.entries(c).filter(([, v]) => v).map(([k]) => k).join("+") || "all off");

/** The app's chain over a list of candidate lists (one per camera frame; [] = nobody in view). */
function chain(d: ExerciseDefinition, frames: { t: number; cands: PoseFrame[] }[], c: Feat) {
  const subject = new SubjectContinuity({ multiple: "withhold" });
  const anchor = c.IA ? new IdentityAnchor(d.id, { axis: "sideways" }) : null;
  const swap = c.LR && d.laterality !== "bilateral" ? new LimbSwapGuard({ groups: ["arms", "legs"], restore: true }) : null;
  const sm = new PoseSmoother({ keepUnsmoothed: true } as never);
  const tr = new ExerciseTracker(d, { placement: true, resetCycleOnReacquisition: true, framing: framingFor(d), startFootRoom: START_FOOT_ROOM, peakRefinement: true, ...(c.WR ? { wholeRepIdentity: true } : {}), ...(c.RR ? { reacquiredReference: true } : {}) } as never);
  let readiness = false;
  const events: (TrackerEvent & { at: number })[] = [];
  const hiddenSides: { t: number; left: boolean; right: boolean }[] = [];
  for (const { t, cands } of frames) {
    let sel = subject.select(cands);
    if (sel && subject.needsReadiness) readiness = true;
    if (sel && anchor && anchor.update(sel).hold) sel = null;
    if (sel && c.WR && (subject.needsVerification || subject.needsReadiness)) sel = { ...sel, identityDoubt: true };
    if (!sel) { tr.miss(); continue; }
    if (readiness) swap?.reset();
    let f = sel;
    if (swap) {
      const dd = swap.apply(f);
      f = dd.frame;
      if (dd.swapped.length) hiddenSides.push({ t, left: true, right: true });
    }
    if (readiness) { f = { ...f, reacquired: true }; readiness = false; }
    for (const e of tr.update(sm.apply(f))) events.push({ ...e, at: t });
  }
  const res = tr.finish();
  return { reps: res.reps.filter((r) => r.full), events, hiddenSides };
}

type Row = { ex: string; phase: string; kind: string; ms: number; combo: string; counted: number; invented: number; acrossLeave: number; interruptedCounted: number; acrossGap: number; cleanLost: number; faults: number };
const rows: Row[] = [];
const controls: Record<string, Record<string, number>> = {};
for (const id of EX) {
  const d = EXERCISES.find((e) => e.id === id)!;
  const move = MOVES[id]![1];
  const end = repStart(REPS) + 1500;
  const base = (t: number) => shift(makeFrame(t, pose(move, level(t))), 0, -0.08); // raised for start-foot-room, as the gap sweep
  const clean: { t: number; cands: PoseFrame[] }[] = [];
  for (let t = 0; t <= end; t += 1000 / FPS) clean.push({ t, cands: [base(t)] });
  controls[id] = {};
  for (const c of COMBOS) controls[id]![label(c)] = chain(d, clean, c).reps.length;
  for (const [phase, at] of Object.entries(PHASES)) for (const [kind, lens] of Object.entries(KINDS)) for (const ms of lens) {
    const a = at, b = at + ms;
    const frames = clean.map(({ t, cands }) => {
      if (t < a || t >= b) return { t, cands: kind === "leave" && t >= b ? [shift(cands[0]!, SHIFT, 0)] : cands };
      if (kind === "partial") {
        const f = cands[0]!, k = Math.min(1, (t - a) / Math.max(1, ms / 2));
        const hide = new Set(MOVING[id]);
        return { t, cands: [{ ...f, image: f.image.map((p, i) => (hide.has(i) ? { ...p, x: p.x + 0.04 * k, visibility: 0.1 } : p)), world: f.world.map((p, i) => (hide.has(i) ? { ...p, visibility: 0.1 } : p)) }] };
      }
      return { t, cands: [] };
    });
    const span = (k: number) => [repStart(k), repStart(k) + MOVE] as const;
    const interrupted = new Set(Array.from({ length: REPS }, (_, k) => k).filter((k) => span(k)[0] < b && span(k)[1] > a));
    for (const c of COMBOS) {
      const out = chain(d, frames, c);
      const matched = new Set<number>();
      let invented = 0, interruptedCounted = 0, acrossLeave = 0, acrossGap = 0;
      for (const r of out.reps) {
        const k = Array.from({ length: REPS }, (_, i) => i).find((i) => !matched.has(i) && Math.min(r.endMs, span(i)[1]) - Math.max(r.startMs, span(i)[0]) > 0);
        if (k === undefined) { invented++; continue; }
        matched.add(k);
        if (interrupted.has(k) && kind !== "partial") interruptedCounted++;
        if (kind === "leave" && r.startMs < b && r.endMs > a) acrossLeave++;
        // The counted rep's own span (as the tracker reports it) overlaps the interruption.
        if (kind !== "partial" && r.startMs < b && r.endMs > a) acrossGap++;
      }
      if (out.reps.length > REPS) invented = Math.max(invented, out.reps.length - REPS);
      const cleanLost = Array.from({ length: REPS }, (_, k) => k).filter((k) => !interrupted.has(k) && !matched.has(k)).length;
      const faults = out.events.filter((e) => e.type === "fault").length;
      rows.push({ ex: id, phase, kind, ms, combo: label(c), counted: out.reps.length, invented, acrossLeave, interruptedCounted, acrossGap, cleanLost, faults });
    }
  }
}

// D5-6: uncertain left/right labels give no clinical feedback (swap sets; generator truth has no faults).
type U = { set: string; combo: string; faults: number; faultsOnHidden: number; repFaults: number };
const urows: U[] = [];
for (const [set, ex, pert] of [["legs (march, leg swaps)", "marching", "leg-swaps"], ["arms (abduction, swaps)", "shoulder-abduction", "swaps"]] as const) {
  const d = EXERCISES.find((e) => e.id === ex)!;
  for (const c of [{ LR: false, WR: false }, { LR: true, WR: false }, { LR: true, WR: true }, { LR: false, WR: true }]) {
    let faults = 0, onHidden = 0, repFaults = 0;
    for (const fps of [15, 30]) for (const speed of ["slow", "normal", "fast"] as const) for (let seed = 101; seed <= 108; seed++) {
      const seq = generate({ exercise: ex, fps, speed, seed, perturb: EXTRA_PERTURBATIONS[pert] });
      const swap = c.LR ? new LimbSwapGuard({ groups: ["arms", "legs"], restore: true }) : null;
      const sm = new PoseSmoother({ keepUnsmoothed: true } as never);
      const tr = new ExerciseTracker(d, { peakRefinement: true, ...(c.WR ? { wholeRepIdentity: true } : {}) } as never);
      const groupsOf = (s: "left" | "right") => [...ARM_PAIRS, ...LEG_PAIRS].map(([l, r]) => (s === "left" ? l : r));
      for (const raw of seq.frames) {
        const f = swap ? swap.apply(raw).frame : raw;
        const hidden = { left: groupsOf("left").some((i) => f.image[i]!.visibility === 0), right: groupsOf("right").some((i) => f.image[i]!.visibility === 0) };
        for (const e of tr.update(sm.apply(f))) if (e.type === "fault") { faults++; if (e.side ? hidden[e.side] : hidden.left || hidden.right) onHidden++; }
      }
      repFaults += tr.finish().reps.reduce((s, r) => s + r.faults.length, 0);
    }
    urows.push({ set, combo: (c.LR ? "LR" : "") + (c.LR && c.WR ? "+" : "") + (c.WR ? "WR" : "") || "off", faults, faultsOnHidden: onHidden, repFaults });
  }
}

// Summaries.
const by = (combo: string) => rows.filter((r) => r.combo === combo);
const S = (rs: Row[], k: keyof Row) => rs.reduce((s, r) => s + (r[k] as number), 0);
const L: string[] = ["# Interruption matrix (SYNTHETIC; app frame chain; rules D5-4, D5-5, D5-6)", "",
  `Cases per combination: ${by("all off").length} (4 exercises x 5 phases x 11 interruptions). Controls (6 full reps, no interruption): ${JSON.stringify(controls)}`, "",
  "| Combination | Invented | Counted across a leave-and-return | Reps counted whose own span overlaps an obstruction or loss | Performed reps touched by the interruption that count (obstruction / loss) | Clean reps lost | False coaching warnings |", "|---|---|---|---|---|---|---|"];
for (const c of COMBOS) {
  const rs = by(label(c));
  const intr = rs.filter((r) => r.kind === "obstruction" || r.kind === "loss");
  L.push(`| ${label(c)} | ${S(rs, "invented")} | ${S(rs, "acrossLeave")} | ${S(intr, "acrossGap")} | ${S(intr, "interruptedCounted")} | ${S(rs, "cleanLost")} | ${S(rs, "faults")} |`);
}
L.push("", "## Clean reps lost by kind and phase (all off -> WR -> all on)", "", "| Kind | Phase | all off | WR | IA+WR+LR+RR |", "|---|---|---|---|---|");
for (const kind of Object.keys(KINDS)) for (const phase of Object.keys(PHASES)) {
  const f = (combo: string) => S(rows.filter((r) => r.combo === combo && r.kind === kind && r.phase === phase), "cleanLost");
  L.push(`| ${kind} | ${phase} | ${f("all off")} | ${f("WR")} | ${f("IA+WR+LR+RR")} |`);
}
L.push("", "## D5-6: uncertain left/right labels and coaching (generator truth: no faults)", "", "| Set | Switches | Fault warnings | ... on a frame where that side's limbs are marked not observed | Faults in counted reps |", "|---|---|---|---|---|");
for (const u of urows) L.push(`| ${u.set} | ${u.combo} | ${u.faults} | ${u.faultsOnHidden} | ${u.repFaults} |`);
writeFileSync(`${OUT}/MATRIX.md`, L.join("\n") + "\n");
writeFileSync(`${OUT}/matrix.json`, JSON.stringify({ controls, rows, urows }));
console.log(L.join("\n"));
