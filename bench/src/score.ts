/**
 * Per-sequence scoring against reference labels, and aggregation with uncertainty.
 * Counting: a predicted rep matches a label when the label's peak lies inside the predicted rep (+-250 ms), one-to-one,
 * in time order. Labels of kind "none" must not be counted: a prediction on one is a false positive.
 */
import type { RepLabel, SequenceLabels } from "./labels.ts";
import type { PipelineOutput, PredRep } from "./pipeline.ts";
import { LM } from "../../lib/motion-experimental/src/landmarks.ts";
import { bootstrapCI, mean, median, p95, sd, wilson } from "./stats.ts";

const SLACK_MS = 250;

export interface SequenceScore {
  labelled: number; // full + partial labels
  tp: number;
  fp: number; // unmatched predictions + predictions on "none" labels
  fn: number;
  /** Matched full labels predicted full / matched full labels. */
  fullOk: number;
  fullN: number;
  /** Matched partial labels predicted partial / matched partial labels. */
  partialOk: number;
  partialN: number;
  sideErrors: number;
  sideN: number;
  /** Signed peak error per matched rep, metric units (prediction minus reference). */
  peakErr: number[];
  /** Estimated lag of the metric trace behind the truth, ms (synthetic truth only). */
  lagMs: number | null;
  /** SD of the metric during stationary intervals, metric units. */
  stillMetricSd: number | null;
  /** RMS landmark jitter during stationary intervals, % of body height (hips, knees, ankles, shoulders, wrists). */
  stillLandmarkPct: number | null;
  /** Tracker "can't see" episodes. */
  interruptions: number;
}

export function matchReps(pred: PredRep[], labels: RepLabel[]): { pairs: [PredRep, RepLabel][]; unmatched: PredRep[]; missed: RepLabel[] } {
  const used = new Set<RepLabel>();
  const pairs: [PredRep, RepLabel][] = [];
  const unmatched: PredRep[] = [];
  for (const p of [...pred].sort((a, b) => a.startMs - b.startMs)) {
    const cand = labels
      .filter((l) => !used.has(l) && l.peakMs >= p.startMs - SLACK_MS && l.peakMs <= p.endMs + SLACK_MS)
      .sort((a, b) => Math.abs(a.peakMs - (p.startMs + p.endMs) / 2) - Math.abs(b.peakMs - (p.startMs + p.endMs) / 2))[0];
    if (cand) { used.add(cand); pairs.push([p, cand]); } else unmatched.push(p);
  }
  return { pairs, unmatched, missed: labels.filter((l) => !used.has(l)) };
}

function interp(tr: { t: number; v: number }[], t: number): number {
  let lo = 0, hi = tr.length - 1;
  if (!tr.length || t < tr[0]!.t || t > tr[hi]!.t) return NaN;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (tr[m]!.t <= t) lo = m; else hi = m; }
  const a = tr[lo]!, b = tr[hi]!;
  return b.t === a.t ? a.v : a.v + ((b.v - a.v) * (t - a.t)) / (b.t - a.t);
}

/** Lag (0-400 ms) minimising mean squared difference between trace(t) and truth(t - lag), over moving frames. */
export function estimateLag(trace: { t: number; v: number }[], truth: { t: number; v: number }[]): number | null {
  const moving = trace.filter((p, i) => Number.isFinite(p.v) && i > 0 && Math.abs(interp(truth, p.t) - interp(truth, p.t - 100)) > 1);
  if (moving.length < 20) return null;
  let best = 0, bestE = Infinity;
  for (let lag = 0; lag <= 400; lag += 5) {
    let e = 0, n = 0;
    for (const p of moving) { const v = interp(truth, p.t - lag); if (Number.isFinite(v)) { e += (p.v - v) ** 2; n++; } }
    if (n && e / n < bestE) { bestE = e / n; best = lag; }
  }
  return best;
}

const JITTER_JOINTS = [LM.leftShoulder, LM.rightShoulder, LM.leftHip, LM.rightHip, LM.leftKnee, LM.rightKnee, LM.leftAnkle, LM.rightAnkle, LM.leftWrist, LM.rightWrist];

export function scoreSequence(out: PipelineOutput, labels: SequenceLabels): SequenceScore {
  const { pairs, unmatched } = matchReps(out.reps, labels.reps);
  const counted = labels.reps.filter((l) => l.kind !== "none");
  const tpPairs = pairs.filter(([, l]) => l.kind !== "none");
  const fp = unmatched.length + pairs.filter(([, l]) => l.kind === "none").length;
  const s: SequenceScore = {
    labelled: counted.length, tp: tpPairs.length, fp, fn: counted.length - tpPairs.length,
    fullOk: tpPairs.filter(([p, l]) => l.kind === "full" && p.full).length, fullN: tpPairs.filter(([, l]) => l.kind === "full").length,
    partialOk: tpPairs.filter(([p, l]) => l.kind === "partial" && !p.full).length, partialN: tpPairs.filter(([, l]) => l.kind === "partial").length,
    sideErrors: tpPairs.filter(([p, l]) => l.side !== null && p.side !== null && p.side !== l.side).length,
    sideN: tpPairs.filter(([, l]) => l.side !== null).length,
    peakErr: tpPairs.flatMap(([p, l]) => (typeof l.peakValue === "number" && Number.isFinite(p.peak) ? [p.peak - l.peakValue] : [])),
    lagMs: null, stillMetricSd: null, stillLandmarkPct: null,
    interruptions: out.events.filter((e) => e.type === "visibility" && !e.ok).length,
  };
  // Lag on the side that moves (squat: both equal; one-arm reps: the larger excursion at each time).
  if (labels.truth) {
    const tr = out.trace.map((p) => ({ t: p.t, v: labels.exercise === "squat" ? p.l : Math.max(p.l, p.r) }));
    s.lagMs = estimateLag(tr, labels.truth);
  }
  const inStill = (t: number) => labels.stationary.some((w) => t >= w.startMs && t <= w.endMs);
  const sds: number[] = [];
  const lj: number[] = [];
  for (const w of labels.stationary) {
    const vals = out.trace.filter((p) => p.t >= w.startMs && p.t <= w.endMs).map((p) => p.l);
    if (vals.length >= 5) sds.push(sd(vals));
    const fr = out.frames.filter((f) => f.t >= w.startMs && f.t <= w.endMs);
    if (fr.length >= 5) {
      const h = median(fr.map((f) => Math.abs((f.image[LM.leftAnkle]!.y + f.image[LM.rightAnkle]!.y) / 2 - (f.image[LM.leftShoulder]!.y + f.image[LM.rightShoulder]!.y) / 2)));
      const per: number[] = [];
      for (const j of JITTER_JOINTS) {
        const xs = fr.map((f) => f.image[j]!.x), ys = fr.map((f) => f.image[j]!.y);
        per.push((sd(xs) ** 2 + sd(ys) ** 2) / (h * h));
      }
      lj.push(100 * Math.sqrt(mean(per)));
    }
  }
  void inStill;
  s.stillMetricSd = sds.length ? mean(sds) : null;
  s.stillLandmarkPct = lj.length ? mean(lj) : null;
  return s;
}

export interface Aggregate {
  sequences: number;
  precision: number; precisionCI: [number, number];
  recall: number; recallCI: [number, number];
  falsePositives: number; missed: number; labelled: number;
  fullAcc: number; partialAcc: number; partialAccCI: [number, number];
  sideErrorRate: number | null;
  peakAbsMedian: number; peakAbsP95: number; peakBias: number; peakBiasCI: [number, number];
  lagMedianMs: number | null; lagP95Ms: number | null;
  stillMetricSd: number | null; stillMetricSdCI: [number, number];
  stillLandmarkPct: number | null;
  interruptions: number;
}

export function aggregate(scores: SequenceScore[]): Aggregate {
  const sum = (f: (s: SequenceScore) => number) => scores.reduce((a, s) => a + f(s), 0);
  const tp = sum((s) => s.tp), fp = sum((s) => s.fp), fn = sum((s) => s.fn), lab = sum((s) => s.labelled);
  const pOk = sum((s) => s.partialOk), pN = sum((s) => s.partialN), fOk = sum((s) => s.fullOk), fN = sum((s) => s.fullN);
  const errs = scores.flatMap((s) => s.peakErr);
  const lags = scores.map((s) => s.lagMs).filter((x): x is number => x !== null);
  const still = scores.map((s) => s.stillMetricSd).filter((x): x is number => x !== null);
  const lj = scores.map((s) => s.stillLandmarkPct).filter((x): x is number => x !== null);
  const sideN = sum((s) => s.sideN);
  // Bias CI over sequences (independent units), not over reps.
  const perSeqBias = scores.map((s) => mean(s.peakErr)).filter(Number.isFinite);
  return {
    sequences: scores.length,
    precision: tp / Math.max(1, tp + fp), precisionCI: wilson(tp, tp + fp),
    recall: tp / Math.max(1, lab), recallCI: wilson(tp, lab),
    falsePositives: fp, missed: fn, labelled: lab,
    fullAcc: fOk / Math.max(1, fN), partialAcc: pOk / Math.max(1, pN), partialAccCI: wilson(pOk, pN),
    sideErrorRate: sideN ? sum((s) => s.sideErrors) / sideN : null,
    peakAbsMedian: median(errs.map(Math.abs)), peakAbsP95: p95(errs.map(Math.abs)), peakBias: mean(errs), peakBiasCI: bootstrapCI(perSeqBias),
    lagMedianMs: lags.length ? median(lags) : null, lagP95Ms: lags.length ? p95(lags) : null,
    stillMetricSd: still.length ? mean(still) : null, stillMetricSdCI: bootstrapCI(still),
    stillLandmarkPct: lj.length ? mean(lj) : null,
    interruptions: sum((s) => s.interruptions),
  };
}
