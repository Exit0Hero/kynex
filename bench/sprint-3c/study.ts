/**
 * Sprint 3C study (docs/sprint-3c/ACCEPTANCE-CRITERIA.md). SIMULATED. One part per process, JSON on stdout.
 *   node bench/sprint-3c/study.ts <still|detect|views|repeat|arm> <exercise> <seedFrom-seedTo> [old] [unseen]
 * "old" uses the Sprint 3 detector on the same sessions (for comparison); "unseen" also runs the held-out sets U1 and U2.
 */
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { ExerciseTracker, type MeasurementSummary } from "../../lib/motion-experimental/src/tracker.ts";
import { getExercise } from "../../lib/motion-experimental/src/exercises/index.ts";
import { makeRecord, protocolFor, protocolHash, summarise, trialsFromEpisodes, weeklyVerdicts, type AssessmentRecord } from "../../lib/motion-experimental/src/assessment/index.ts";
import { generate, PERTURBATIONS, type Perturbations, type ScenarioSpec, type Sequence } from "../src/synthetic.ts";

const [part, exercise, range, ...flags] = process.argv.slice(2) as [string, ScenarioSpec["exercise"], string, ...string[]];
const [S0, S1] = range.split("-").map(Number) as [number, number];
const robust = !flags.includes("old"), unseen = flags.includes("unseen");
const LEAD = 10_000;
/** Held-out conditions, defined in the criteria before any code. */
const UNSEEN: Record<string, { fps: number; perturb: Perturbations }> = {
  U1: { fps: 24, perturb: { noise: 0.0045, depthSpikes: { rate: 0.05, size: 0.18 }, intervals: { jitter: 0.4, drop: 0.12 } } },
  U2: { fps: 20, perturb: { noise: 0.0055, depthSpikes: { rate: 0.015, size: 0.35 }, occlusion: { count: 3, durationMs: 600, visibility: 0.35, drift: 0.03 } } },
};
/** Attempt 2 development conditions: mixed frame rates (values differ from the held-out U1 and U2). */
const MIXED: Record<string, { fps: number; perturb: Perturbations }> = {
  D1: { fps: 20, perturb: PERTURBATIONS.combined! },
  D2: { fps: 24, perturb: { noise: 0.005, depthSpikes: { rate: 0.04, size: 0.22 }, intervals: { jitter: 0.5, drop: 0.1 } } },
  D3: { fps: 15, perturb: { noise: 0.005, depthSpikes: { rate: 0.03, size: 0.25 } } },
};
const mixed = flags.includes("mixed");
type Case = { set: string; fps: number; perturb: Perturbations };
const cases = (sets: string[], fps: number[]): Case[] => [
  ...sets.flatMap((set) => fps.map((f) => ({ set, fps: f, perturb: PERTURBATIONS[set]! }))),
  ...(mixed ? Object.entries(MIXED).map(([set, u]) => ({ set, ...u })) : []),
  ...(unseen ? Object.entries(UNSEEN).map(([set, u]) => ({ set, ...u })) : []),
];
const ALL = Object.keys(PERTURBATIONS);
const seeds = Array.from({ length: S1 - S0 + 1 }, (_, i) => S0 + i);

function measure(seq: Sequence, edit?: (f: Sequence["frames"][number]) => Sequence["frames"][number] | null): MeasurementSummary {
  const tr = new ExerciseTracker(getExercise(exercise)!, { peakRefinement: true, measurementEpisodes: true, robustEpisodes: robust });
  const filter = new PoseSmoother({ keepUnsmoothed: true });
  for (const f0 of seq.frames) {
    const f = edit ? edit(f0) : f0;
    if (!f) { tr.miss(); continue; }
    const g = filter.apply(f);
    tr.update(f.identityDoubt ? { ...g, identityDoubt: true } : g); // H18: the smoother drops the flag
  }
  return tr.finish().measurement!;
}
const make = (o: Partial<ScenarioSpec>) => generate({ exercise, fps: 30, speed: "normal", seed: 1, leadMs: LEAD, ...o } as ScenarioSpec);
const truthRange = (seq: Sequence, a: number, b: number) => { const w = (seq.labels.truth ?? []).filter((x) => x.t >= a - 300 && x.t <= b + 300).map((x) => x.v); return w.length < 2 ? NaN : Math.max(...w.map((v) => Math.abs(v - w[0]!))); };
const overlaps = (e: { startMs: number; endMs: number }, l: { startMs: number; endMs: number }) => e.startMs <= l.endMs && e.endMs >= l.startMs;
const out: Record<string, unknown>[] = [];

if (part === "still") {
  for (const c of cases(ALL, [30])) {
    let eps = 0, rel = 0, min = 0;
    for (const seed of seeds) {
      const seq = make({ fps: c.fps, seed, reps: exercise === "squat" ? 17 : exercise === "marching" ? 27 : 20, fixedPeak: 0, perturb: c.perturb });
      const e = measure(seq).episodes.filter((x) => x.status === "measured" && x.endMs > LEAD);
      eps += e.length; rel += e.filter((x) => x.reliable).length; min += (seq.frames.at(-1)!.t - LEAD) / 60000;
    }
    out.push({ rule: "still", set: c.set, min, eps, rel });
  }
  for (const kind of ["identity doubt", "loss"]) {
    let bad = 0, n = 0;
    for (const seed of seeds) {
      const seq = make({ seed, reps: exercise === "squat" ? 3 : 6, fixedPeak: exercise === "squat" ? 30 : 50, perturb: {} });
      const wins = seq.labels.reps.map((l) => ({ startMs: l.startMs + 0.3 * (l.endMs - l.startMs), endMs: l.startMs + 0.7 * (l.endMs - l.startMs) }));
      const m = measure(seq, (f) => (wins.some((w) => f.t >= w.startMs && f.t <= w.endMs) ? (kind === "loss" ? null : { ...f, identityDoubt: true }) : f));
      bad += m.episodes.filter((e) => e.status === "measured" && wins.some((w) => overlaps(e, w))).length; n += wins.length;
    }
    out.push({ rule: "doubt", set: kind, n, bad });
  }
  if (exercise !== "squat") for (const c of cases(ALL, [30])) {
    // The resting limb: every raise is on one side at a time; a reliable episode on the other side during it is false.
    let rel = 0, min = 0;
    for (const seed of seeds) {
      const seq = make({ fps: c.fps, seed, reps: 12, fixedPeak: exercise === "marching" ? 75 : 145, perturb: c.perturb });
      const eps = measure(seq).episodes.filter((e) => e.status === "measured" && e.reliable);
      for (const l of seq.labels.reps) min += (l.endMs - l.startMs) / 60000;
      rel += eps.filter((e) => { const own = seq.labels.reps.some((l) => l.side === e.side && overlaps(e, l)); return !own && seq.labels.reps.some((l) => l.side !== e.side && overlaps(e, l)); }).length;
    }
    out.push({ rule: "resting", set: c.set, min, rel });
  }
}
if (part === "detect") {
  const peaks = exercise === "squat" ? [10, 15, 20, 30, 40] : exercise === "marching" ? [20, 35, 50] : [20, 30, 50, 70];
  for (const peak of peaks) for (const c of cases(["clean", "noise", "spikes", "irregular"], [15, 30])) {
    let n = 0, found = 0; const errs: number[] = [];
    for (const seed of seeds) {
      const seq = make({ fps: c.fps, seed, reps: exercise === "squat" ? 3 : 6, fixedPeak: peak, perturb: c.perturb });
      const eps = measure(seq).episodes;
      for (const l of seq.labels.reps) {
        n++;
        const hit = eps.find((e) => e.status === "measured" && overlaps(e, l) && (!l.side || e.side === l.side));
        if (hit) { found++; errs.push(Math.round(100 * Math.abs(hit.activeRange! - truthRange(seq, l.startMs, l.endMs))) / 100); }
      }
    }
    out.push({ rule: "detect", peak, set: c.set, fps: c.fps, n, found, errs });
  }
}
if (part === "views") {
  const band = exercise === "marching" ? 15 : 6.5;
  for (const speed of ["slow", "normal", "fast"] as const) for (const c of cases(ALL, [15, 30])) {
    let matched = 0, labelled = 0, kept = 0, beyond = 0, hiddenIn = 0;
    for (const seed of seeds) {
      const seq = make({ fps: c.fps, seed, speed, perturb: c.perturb });
      const eps = measure(seq).episodes;
      hiddenIn += eps.filter((e) => e.visibility === "hidden" && e.reliable).length;
      for (const l of seq.labels.reps) {
        labelled++;
        const hit = eps.find((e) => e.status === "measured" && overlaps(e, l) && (!l.side || e.side === l.side));
        if (!hit) continue;
        matched++;
        if (!hit.reliable) continue;
        kept++; if (Math.abs(hit.activeRange! - truthRange(seq, l.startMs, l.endMs)) > band) beyond++;
      }
    }
    out.push({ rule: "views", speed, set: c.set, fps: c.fps, labelled, matched, kept, beyond, hiddenIn });
  }
}
if (part === "repeat") {
  const FULL: Record<string, [number, number]> = { squat: [90, 30], "shoulder-abduction": [145, 50], marching: [75, 35] };
  const half = Math.floor(seeds.length / 2), extra = Number(flags.find((f) => f.startsWith("change="))?.slice(7) ?? 0);
  const session = async (peak: number, c: Case, seed: number, prev: AssessmentRecord | null) => {
    const { trials } = trialsFromEpisodes(measure(make({ fps: c.fps, seed, reps: exercise === "squat" ? 4 : 8, fixedPeak: peak, perturb: c.perturb })).episodes);
    const p = protocolFor(exercise, { view: "front", laterality: exercise === "squat" ? "bilateral" : "alternating" });
    return makeRecord({ kind: prev ? "weekly" : "baseline", week: prev ? 1 : 0, createdAt: "2026-12-31T00:00:00Z", exerciseId: exercise, protocolId: p.id, protocolHash: await protocolHash(p), engineVersion: "s3c",
      calibration: { accepted: true, reasons: [], sides: [], turnDeg: 0, view: "front", shoulderToTorso: null }, summaries: summarise(exercise, "deg", trials, null), evidence: { tier: "SIMULATED", clinicallyValidated: false } }, prev);
  };
  for (const who of ["full", "limited"] as const) for (const c of cases(ALL, [15, 30])) {
    const diffs: number[] = []; let n = 0, fc = 0, ic = 0;
    const base = FULL[exercise]![who === "full" ? 0 : 1];
    for (let k = 0; k < half; k++) {
      const a = await session(base, c, seeds[k]!, null), b = await session(base + (who === "full" ? -extra : extra), c, seeds[half + k]!, a);
      for (const sa of a.summaries) { const sb = b.summaries.find((s) => s.side === sa.side); if (sa.usable && sb?.usable && sa.trials >= 3 && sb.trials >= 3 && sa.activeRange && sb.activeRange) diffs.push(sb.activeRange.median - sa.activeRange.median); }
      for (const v of weeklyVerdicts(a, [b])) { n++; if (v.verdict === "improvement" || v.verdict === "possible deterioration") fc++; if (v.verdict === "insufficient confidence") ic++; }
    }
    out.push({ rule: "repeat", who, set: c.set, fps: c.fps, change: extra, n, fc, ic, diffs });
  }
}
if (part === "arm") {
  // Shapley shares need the error of every combination of sources; the report averages each source's marginal effect.
  const names = ["depth", "torso", "hidden", "other"] as const;
  for (const fps of [15, 30]) for (const [h, ss] of [["A", seeds.slice(0, seeds.length / 2)], ["B", seeds.slice(seeds.length / 2)]] as const) {
    const mse: number[] = [], errs: number[] = [];
    for (let mask = 0; mask < 16; mask++) {
      const comp = Object.fromEntries(names.map((x, i) => [x, !!(mask & (1 << i))])) as unknown as NonNullable<Perturbations["components"]>;
      const e: number[] = [];
      for (const seed of ss) {
        const seq = make({ fps, seed, perturb: { ...PERTURBATIONS.combined, components: comp } });
        const eps = measure(seq).episodes;
        for (const l of seq.labels.reps) { const hit = eps.find((x) => x.status === "measured" && overlaps(x, l) && x.side === l.side); if (hit) { const d = hit.activeRange! - truthRange(seq, l.startMs, l.endMs); e.push(d * d); if (mask === 15 && hit.reliable) errs.push(Math.abs(d)); } }
      }
      mse.push(e.reduce((a, b) => a + b, 0) / e.length);
    }
    out.push({ rule: "arm", half: h, fps, mse, errs });
  }
}
console.log(JSON.stringify(out));
