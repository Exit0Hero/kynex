/**
 * Labelled synthetic sequences with realistic perturbations. Exact labels come from the generator, so results on these
 * sequences are SYNTHETIC evidence: they show how a pipeline behaves under controlled conditions, not real accuracy.
 *
 * Perturbations: temporally correlated landmark noise (image and world, depth noisier), isolated depth spikes, irregular
 * frame intervals and dropped frames, and occlusion windows in which joints are scored low and their coordinates drift
 * (as the model does when it guesses), then recover.
 */
import { makeFrame, type PoseParams } from "../../lib/motion-experimental/test/synthetic.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";
import { LM } from "../../lib/motion-experimental/src/landmarks.ts";
import { gauss, rng } from "./stats.ts";
import type { RepKind, RepLabel, SequenceLabels } from "./labels.ts";

export type Speed = "slow" | "normal" | "fast";
/** Nominal rep duration per exercise and speed (each rep varies +-15%). Squat "fast" stays above the squat's own
 * minRepMs (900 ms between its start and return thresholds); faster squats are probed separately (repMs override). */
export const REP_MS: Record<ScenarioSpec["exercise"], Record<Speed, number>> = {
  squat: { slow: 4500, normal: 2800, fast: 1800 },
  "shoulder-abduction": { slow: 4000, normal: 2400, fast: 1400 },
  // Standing march (Sprint 2 Day 4): one knee lift; the app's minRepMs is 400.
  marching: { slow: 2400, normal: 1400, fast: 800 },
};
const REST_MS: Record<Speed, number> = { slow: 1200, normal: 800, fast: 600 };

export interface Perturbations {
  /** Landmark noise SD in normalised image units (world noise is scaled to metres; depth x2). AR(1) rho 0.5. */
  noise?: number;
  /** Per-frame probability of a one-frame depth spike on a random leg or arm joint, and its size in metres. */
  depthSpikes?: { rate: number; size: number };
  /** Frame interval jitter as a fraction of the nominal interval (uniform +-), and probability a frame is dropped. */
  intervals?: { jitter: number; drop: number };
  /** Occlusion windows at the bottom of randomly chosen reps: joints scored `visibility` and drifting `drift` (image units). */
  occlusion?: { count: number; durationMs: number; visibility: number; drift: number };
  /**
   * Left/right label exchange episodes (the model swaps the arm or leg chains while the body has not moved): rate per
   * second, episode length in frames. Swaps elbows-to-hands or knees-to-feet, image and world, visibility unchanged.
   */
  swaps?: { perSecond: number; minFrames: number; maxFrames: number; group: "arms" | "legs" | "both" };
  /**
   * Sprint 3 Day 3 (bench/results/2026-12-31-sprint3-day3/CRITERIA.md): which parts of the disturbances are applied.
   * Every random draw is still made in the same order (common random numbers); absent = everything applied, identical
   * to before. depth: z noise and depth spikes; torso: x/y noise on shoulders and hips; hidden: occlusion windows;
   * other: x/y noise on every other joint, image-plane noise and frame timing (jitter and drops).
   */
  components?: { depth?: boolean; torso?: boolean; hidden?: boolean; other?: boolean };
}

/** Sprint 3 Day 3: camera heights (camera 2.5 m from a body centre 1.0 m high); pitch in degrees, positive looking down. */
export const CAMERA_HEIGHTS = { low: 0.3, waist: 1.0, high: 1.9 } as const;
export const cameraPitch = (h: keyof typeof CAMERA_HEIGHTS) => (Math.atan2(CAMERA_HEIGHTS[h] - 1.0, 2.5) * 180) / Math.PI;

export interface ScenarioSpec {
  exercise: "squat" | "shoulder-abduction" | "marching";
  fps: number;
  speed: Speed;
  seed: number;
  reps?: number;
  /** Override the nominal rep duration (ms), e.g. to probe the shortest rep that counts. */
  repMs?: number;
  perturb?: Perturbations;
  /** Shoulder abduction and marching: "alternating" (default, right then left) or "left" (every raise on the left: one-sided). */
  sides?: "alternating" | "left";
  /** Sprint 2 Day 7 repeatability: every rep peaks at this value (degrees of flexion / abduction) instead of a drawn depth.
   * The random draws are made as usual, so every other sequence is unchanged. */
  fixedPeak?: number;
  /** Sprint 3 Day 3: whole-body turn about the vertical axis, degrees (absent = 0, unchanged). */
  turn?: number;
  /** Sprint 3 Day 3: camera height; the skeleton is pitched by the camera's angle before disturbances (absent or waist = unchanged). */
  cameraHeight?: keyof typeof CAMERA_HEIGHTS;
  /** Sprint 3C: standing still before the first movement, ms (absent = 1500, unchanged). */
  leadMs?: number;
}

export interface Sequence {
  spec: ScenarioSpec;
  frames: PoseFrame[];
  labels: SequenceLabels;
}

/** Depth classes drawn per rep; the label kind is then decided from the exercise's own progress thresholds. */
const SQUAT_FLEX: Record<"deep" | "nearFull" | "partial" | "small", [number, number]> = {
  deep: [85, 95], nearFull: [72, 78], partial: [48, 58], small: [12, 25],
};
/** Marching hip flexion (rest 12, target 75: full from 65.6, partial from 43.5). */
const MARCH: Record<"deep" | "nearFull" | "partial" | "small", [number, number]> = {
  deep: [72, 82], nearFull: [66, 70], partial: [47, 58], small: [15, 30],
};
const ABD: Record<"deep" | "nearFull" | "partial" | "small", [number, number]> = {
  deep: [145, 160], nearFull: [135, 140], partial: [95, 115], small: [40, 55],
};

/** Exercise definitions' rep rules (rest/target, full 0.85, partial 0.5), duplicated here as the labelling rule. */
function kindOf(exercise: ScenarioSpec["exercise"], peakValue: number): RepKind {
  const [rest, target] = exercise === "squat" ? [168, 100] : exercise === "marching" ? [12, 75] : [30, 150];
  const p = (peakValue - rest) / (target - rest);
  return p >= 0.85 ? "full" : p >= 0.5 ? "partial" : "none";
}

export function generate(spec: ScenarioSpec): Sequence {
  const r = rng(spec.seed * 7919 + spec.fps * 31 + REP_MS[spec.exercise][spec.speed]);
  const n = spec.reps ?? 8;
  const repMs = spec.repMs ?? REP_MS[spec.exercise][spec.speed], restMs = REST_MS[spec.speed];
  const lead = spec.leadMs ?? 1500;
  type Plan = { start: number; dur: number; peak: number; side: "left" | "right" | null };
  const plan: Plan[] = [];
  let t0 = lead;
  for (let i = 0; i < n; i++) {
    const u = r();
    const cls = u < 0.4 ? "deep" : u < 0.6 ? "nearFull" : u < 0.85 ? "partial" : "small";
    const [lo, hi] = (spec.exercise === "squat" ? SQUAT_FLEX : spec.exercise === "marching" ? MARCH : ABD)[cls];
    const dur = repMs * (0.85 + 0.3 * r());
    const drawn = lo + (hi - lo) * r();
    plan.push({ start: t0, dur, peak: spec.fixedPeak ?? drawn, side: spec.exercise === "squat" ? null : spec.sides === "left" ? "left" : i % 2 === 0 ? "right" : "left" });
    t0 += dur + restMs * (0.8 + 0.4 * r());
  }
  const total = t0 + 1000;

  const paramsAt = (t: number): { p: PoseParams; l: number; rr: number } => {
    let l = 0, rr = 0;
    for (const q of plan) {
      if (t < q.start || t > q.start + q.dur) continue;
      const v = q.peak * (0.5 - 0.5 * Math.cos((2 * Math.PI * (t - q.start)) / q.dur));
      if (spec.exercise === "squat") { l = v; rr = v; }
      else if (q.side === "left") l = v; else rr = v;
    }
    return spec.exercise === "squat" ? { p: { kneeFlex: l }, l, rr } : spec.exercise === "marching" ? { p: { hipFlexL: l, hipFlexR: rr }, l, rr } : { p: { abdL: l, abdR: rr }, l, rr };
  };

  // Frame times: nominal grid with jitter and drops, strictly increasing.
  const P = spec.perturb ?? {};
  const C = { depth: P.components?.depth ?? true, torso: P.components?.torso ?? true, hidden: P.components?.hidden ?? true, other: P.components?.other ?? true };
  const dt = 1000 / spec.fps;
  const times: number[] = [];
  for (let k = 0, last = -Infinity; k * dt <= total; k++) {
    const dropped = P.intervals ? r() < P.intervals.drop : false;
    if (dropped && C.other) continue;
    const jr = P.intervals && !dropped ? (r() * 2 - 1) * P.intervals.jitter * dt * 0.5 : 0;
    const j = C.other ? jr : 0;
    const t = Math.max(k * dt + j, last + 1);
    times.push(t);
    last = t;
  }

  // Occlusion windows centred on the peak of randomly chosen counted reps.
  const occl: { a: number; b: number; joints: number[]; dir: number }[] = [];
  if (P.occlusion) {
    const cands = plan.filter((q) => kindOf(spec.exercise, peakValueOf(spec.exercise, q.peak)) !== "none");
    for (let i = 0; i < P.occlusion.count && cands.length; i++) {
      const q = cands.splice(Math.floor(r() * cands.length), 1)[0]!;
      const mid = q.start + q.dur / 2;
      const joints = spec.exercise === "squat" ? [LM.leftAnkle, LM.rightAnkle, LM.leftHeel, LM.rightHeel, LM.leftFootIndex, LM.rightFootIndex]
        : spec.exercise === "marching" ? (q.side === "left" ? [LM.leftKnee, LM.leftAnkle, LM.leftHeel] : [LM.rightKnee, LM.rightAnkle, LM.rightHeel])
        : q.side === "left" ? [LM.leftWrist, LM.leftIndex, LM.leftElbow] : [LM.rightWrist, LM.rightIndex, LM.rightElbow];
      occl.push({ a: mid - P.occlusion.durationMs / 2, b: mid + P.occlusion.durationMs / 2, joints, dir: r() < 0.5 ? -1 : 1 });
    }
  }

  const ar = new Map<string, number>();
  const noisy = (key: string, sd: number) => {
    const prev = ar.get(key) ?? 0;
    const v = 0.5 * prev + Math.sqrt(1 - 0.25) * sd * gauss(r);
    ar.set(key, v);
    return v;
  };

  const frames: PoseFrame[] = [];
  const truth: { t: number; v: number }[] = [];
  let swapLeft = 0;
  let swapGroup: "arms" | "legs" = "arms";
  const ARMS: [number, number][] = [[13, 14], [15, 16], [17, 18], [19, 20], [21, 22]];
  const LEGS: [number, number][] = [[25, 26], [27, 28], [29, 30], [31, 32]];
  for (const t of times) {
    const { p, l, rr } = paramsAt(t);
    const f = makeFrame(t, spec.turn ? { ...p, turn: spec.turn } : p);
    if (spec.cameraHeight && spec.cameraHeight !== "waist") {
      const a = (cameraPitch(spec.cameraHeight) * Math.PI) / 180, c = Math.cos(a), sn = Math.sin(a);
      for (let i = 0; i < 33; i++) {
        const w = f.world[i]!;
        const y = w.y * c - w.z * sn, z = w.y * sn + w.z * c;
        f.world[i] = { ...w, y, z };
        f.image[i] = { ...f.image[i]!, x: 0.5 + w.x / 2.4, y: 0.55 + y / 2.4, z };
      }
    }
    truth.push({ t, v: spec.exercise === "squat" ? 180 - l : Math.max(l, rr) });
    if (P.noise) {
      for (let i = 0; i < 33; i++) {
        const im = f.image[i]!, w = f.world[i]!;
        const ix = noisy(`ix${i}`, P.noise), iy = noisy(`iy${i}`, P.noise);
        const wx = noisy(`wx${i}`, P.noise * 2.4), wy = noisy(`wy${i}`, P.noise * 2.4), wz = noisy(`wz${i}`, P.noise * 4.8);
        const xy = i === LM.leftShoulder || i === LM.rightShoulder || i === LM.leftHip || i === LM.rightHip ? C.torso : C.other;
        f.image[i] = C.other ? { ...im, x: im.x + ix, y: im.y + iy } : im;
        f.world[i] = { ...w, x: w.x + (xy ? wx : 0), y: w.y + (xy ? wy : 0), z: w.z + (C.depth ? wz : 0) };
      }
    }
    if (P.depthSpikes && r() < P.depthSpikes.rate) {
      const pool = spec.exercise !== "shoulder-abduction" ? [LM.leftKnee, LM.rightKnee, LM.leftAnkle, LM.rightAnkle] : [LM.leftElbow, LM.rightElbow, LM.leftWrist, LM.rightWrist];
      const j = pool[Math.floor(r() * pool.length)]!;
      const sz = (r() < 0.5 ? -1 : 1) * P.depthSpikes.size;
      if (C.depth) f.world[j] = { ...f.world[j]!, z: f.world[j]!.z + sz };
    }
    for (const o of occl) {
      if (t < o.a || t > o.b || !P.occlusion || !C.hidden) continue;
      const k = Math.min(1, (t - o.a) / Math.max(1, (o.b - o.a) / 2)); // drift grows over the first half, then holds
      for (const j of o.joints) {
        const im = f.image[j]!, w = f.world[j]!;
        f.image[j] = { ...im, x: im.x + o.dir * P.occlusion.drift * k, visibility: P.occlusion.visibility };
        f.world[j] = { ...w, x: w.x + o.dir * P.occlusion.drift * 2.4 * k, visibility: P.occlusion.visibility };
      }
    }
    if (P.swaps) {
      if (swapLeft <= 0 && r() < P.swaps.perSecond / spec.fps) {
        swapLeft = P.swaps.minFrames + Math.floor(r() * (P.swaps.maxFrames - P.swaps.minFrames + 1));
        swapGroup = P.swaps.group === "both" ? (r() < 0.5 ? "arms" : "legs") : P.swaps.group;
      }
      if (swapLeft > 0) {
        swapLeft--;
        for (const [a, b] of swapGroup === "arms" ? ARMS : LEGS) {
          [f.image[a], f.image[b]] = [f.image[b]!, f.image[a]!];
          [f.world[a], f.world[b]] = [f.world[b]!, f.world[a]!];
        }
      }
    }
    frames.push(f);
  }

  const reps: RepLabel[] = plan.map((q) => {
    const pv = peakValueOf(spec.exercise, q.peak);
    return { kind: kindOf(spec.exercise, pv), startMs: q.start, peakMs: q.start + q.dur / 2, endMs: q.start + q.dur, side: q.side, peakValue: pv };
  });
  const stationary: { startMs: number; endMs: number }[] = [{ startMs: 300, endMs: lead - 100 }];
  for (let i = 0; i + 1 < plan.length; i++) {
    const a = plan[i]!.start + plan[i]!.dur + 200, b = plan[i + 1]!.start - 100;
    if (b - a >= 300) stationary.push({ startMs: a, endMs: b });
  }
  return { spec, frames, labels: { exercise: spec.exercise, reps, stationary, truth, source: "synthetic-generator" } };
}

function peakValueOf(exercise: ScenarioSpec["exercise"], peak: number): number {
  return exercise === "squat" ? 180 - peak : peak;
}

/** Named perturbation sets used by the suites. Noise levels chosen so the raw knee angle jitters about 3-5 deg when
 * still, the frame-to-frame noise the roadmap reports for real recordings (Priority 4 study, finding 6). */
/** Perturbations outside the default suite (the filter study's suite stays as it was run). */
export const EXTRA_PERTURBATIONS: Record<string, Perturbations> = {
  swaps: { noise: 0.004, swaps: { perSecond: 0.5, minFrames: 2, maxFrames: 8, group: "both" } },
  // Sprint 2 Day 4: leg chains only (leg exercises).
  "leg-swaps": { noise: 0.004, swaps: { perSecond: 0.5, minFrames: 2, maxFrames: 8, group: "legs" } },
};

export const PERTURBATIONS: Record<string, Perturbations> = {
  clean: {},
  noise: { noise: 0.004 },
  spikes: { noise: 0.004, depthSpikes: { rate: 0.03, size: 0.25 } },
  irregular: { noise: 0.004, intervals: { jitter: 0.6, drop: 0.08 } },
  occlusion: { noise: 0.004, occlusion: { count: 2, durationMs: 450, visibility: 0.3, drift: 0.04 } },
  combined: { noise: 0.005, depthSpikes: { rate: 0.03, size: 0.25 }, intervals: { jitter: 0.6, drop: 0.08 }, occlusion: { count: 2, durationMs: 450, visibility: 0.3, drift: 0.04 } },
};
