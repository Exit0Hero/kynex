/**
 * Weekly assessment engine: initial exercise-specific calibration from a still window. Accepted only if EVERY sample
 * of every assessed side is within the engine's steadiness tolerance (8 deg / 3 cm) of its median for at least the
 * capture time: stricter than the tracker's 80 % rule, which lets a slow movement held at the top through (H11).
 * Stores numbers only (no landmarks, no images).
 */
import { bodyTurn } from "../geometry.ts";
import { LM } from "../landmarks.ts";
import { viewOf, type ViewClass } from "../reliability.ts";
import type { ExerciseDefinition, PoseFrame } from "../types.ts";
import type { Side } from "../landmarks.ts";

export const CALIBRATION_MIN_MS = 1500;
export const STEADY: Record<string, number> = { deg: 8, cm: 3 };

export interface CalibrationSide {
  side: Side | null;
  /** Median of the exercise's metric over the window (its starting value). */
  start: number;
  /** Largest distance of a sample from the median, metric units. */
  maxDeviation: number;
  /** Exercises with a standing reference (MetricDefinition.baselineOf): its median over the window. */
  reference: number | null;
}

export interface Calibration {
  exerciseId: string;
  accepted: boolean;
  reasons: string[];
  durationMs: number;
  frames: number;
  sides: CalibrationSide[];
  /** Median body turn, degrees (0 = facing the camera), and its view class. */
  turnDeg: number | null;
  view: ViewClass | null;
  /** Shoulder width / torso length from world landmarks (for comparability across weeks), or null. */
  shoulderToTorso: number | null;
}

const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };

function shoulderToTorso(f: PoseFrame): number | null {
  const w = f.world, ok = (i: number) => w[i] && (w[i]!.visibility ?? 1) >= 0.5;
  if (![LM.leftShoulder, LM.rightShoulder, LM.leftHip, LM.rightHip].every(ok)) return null;
  const d = (a: number, b: number) => Math.hypot(w[a]!.x - w[b]!.x, w[a]!.y - w[b]!.y, w[a]!.z - w[b]!.z);
  const sh = d(LM.leftShoulder, LM.rightShoulder);
  const mid = (a: number, b: number) => ({ x: (w[a]!.x + w[b]!.x) / 2, y: (w[a]!.y + w[b]!.y) / 2, z: (w[a]!.z + w[b]!.z) / 2 });
  const s = mid(LM.leftShoulder, LM.rightShoulder), h = mid(LM.leftHip, LM.rightHip);
  const torso = Math.hypot(s.x - h.x, s.y - h.y, s.z - h.z);
  return torso > 1e-3 ? sh / torso : null;
}

export function calibrate(def: ExerciseDefinition, frames: readonly PoseFrame[]): Calibration {
  const reasons: string[] = [];
  const sides: (Side | null)[] = def.laterality === "bilateral" ? [null] : ["left", "right"];
  const durationMs = frames.length > 1 ? frames[frames.length - 1]!.t - frames[0]!.t : 0;
  if (durationMs < CALIBRATION_MIN_MS) reasons.push(`still window ${Math.round(durationMs)} ms, needs ${CALIBRATION_MIN_MS} ms`);
  const tol = STEADY[def.metric.unit] ?? Infinity;
  if (!Number.isFinite(tol)) reasons.push(`no steadiness tolerance for unit "${def.metric.unit}"`);
  const out: CalibrationSide[] = [];
  for (const side of sides) {
    const s: Side = side ?? "left";
    const refs = def.metric.baselineOf ? frames.map((f) => def.metric.baselineOf!(f, s)) : [];
    const reference = refs.length && refs.every((v) => v !== null && Number.isFinite(v)) ? median(refs as number[]) : null;
    if (def.metric.baselineOf && reference === null) reasons.push(`${side ?? "both"}: standing reference not measurable on every frame`);
    const vals = frames.map((f) => def.metric.compute(f, s, { baseline: reference }));
    if (!vals.length || vals.some((v) => v === null || !Number.isFinite(v))) { reasons.push(`${side ?? "both"}: metric not measurable on every frame`); continue; }
    const v = vals as number[], m = median(v);
    const maxDeviation = Math.max(...v.map((x) => Math.abs(x - m)));
    if (maxDeviation > tol) reasons.push(`${side ?? "both"}: moved ${maxDeviation.toFixed(1)} ${def.metric.unit} during the still window (limit ${tol})`);
    out.push({ side, start: m, maxDeviation, reference });
  }
  const turns = frames.map(bodyTurn).filter((x): x is number => x !== null);
  const turnDeg = turns.length ? median(turns) : null;
  const props = frames.map(shoulderToTorso).filter((x): x is number => x !== null);
  return { exerciseId: def.id, accepted: reasons.length === 0, reasons, durationMs, frames: frames.length, sides: out, turnDeg, view: viewOf(turnDeg), shoulderToTorso: props.length ? median(props) : null };
}
