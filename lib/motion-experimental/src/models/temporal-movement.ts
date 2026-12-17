/** Day 7B. Observed image-plane excursions, not exercise repetitions or clinical assessments. */
import { measureFrame, type BioFrame } from './biomechanics.ts';

export interface TemporalSample {
  frameId: number; t: number; generation: number; exerciseId: string;
  imageWidth: number; imageHeight: number; value: number | null;
}
export interface ExcursionConfig { lowDeg: number; highDeg: number; minPartialDeg: number; minDurationMs: number; minIntervals: number }
export const RESEARCH_GATE: Readonly<ExcursionConfig> = Object.freeze({ lowDeg: 20, highDeg: 60, minPartialDeg: 10, minDurationMs: 300, minIntervals: 4 });
const MAX_GAP_MS = 250, MIN_DT_MS = 10, DEADBAND = 5;
export interface Excursion {
  startMs: number; endMs: number; peakMs: number; durationMs: number;
  amplitudeDeg: number; peakDeg: number; timeToPeakMs: number; timeFromPeakMs: number; intervals: number;
}
interface OpenExcursion { startMs: number; startDeg: number; peakMs: number; peakDeg: number; intervals: number }
interface Velocity { value: number; midpointMs: number }
function valid(s: TemporalSample): s is TemporalSample & { value: number } {
  return s.value !== null && Number.isFinite(s.value) && s.value >= 0 && s.value <= 180 && Number.isFinite(s.t)
    && Number.isSafeInteger(s.frameId) && s.frameId >= 0 && Number.isSafeInteger(s.generation)
    && Number.isFinite(s.imageWidth) && s.imageWidth > 0 && Number.isFinite(s.imageHeight) && s.imageHeight > 0;
}
function adjacent(a: TemporalSample, b: TemporalSample) {
  const dt = b.t - a.t;
  return dt >= MIN_DT_MS && dt <= MAX_GAP_MS && b.frameId === a.frameId + 1 && b.generation === a.generation
    && b.exerciseId === a.exerciseId && b.imageWidth === a.imageWidth && b.imageHeight === a.imageHeight;
}
function spread(v: number[]) {
  if (v.length < 2) return null;
  const min = Math.min(...v), max = Math.max(...v);
  return { min, max, spread: max - min };
}
export function analyseTrajectory(samples: readonly TemporalSample[], gate?: Readonly<ExcursionConfig>) {
  if (gate && (!Object.values(gate).every(Number.isFinite) || gate.lowDeg < 0 || gate.highDeg > 180 || gate.highDeg <= gate.lowDeg
    || gate.minPartialDeg <= 0 || gate.minPartialDeg > gate.highDeg - gate.lowDeg || gate.minDurationMs <= 0
    || !Number.isInteger(gate.minIntervals) || gate.minIntervals < 2)) throw Error('Invalid experimental excursion thresholds');
  let prev: (TemporalSample & { value: number }) | undefined;
  let velocity: Velocity | undefined;
  let armed: (TemporalSample & { value: number }) | undefined;
  let open: OpenExcursion | undefined;
  let observed = 0, segments = 0, intervals = 0, accelerationIntervals = 0, increasingMs = 0, decreasingMs = 0, deadbandMs = 0;
  let peakSpeed: number | null = null, peakSampledAcceleration: number | null = null;
  let partial = 0, undersampled = 0, interrupted = 0, unfinished = 0;
  const cycles: Excursion[] = [];
  const reset = () => {
    if (open && gate && open.peakDeg >= gate.lowDeg + gate.minPartialDeg) interrupted++;
    open = undefined; armed = undefined; prev = undefined; velocity = undefined;
  };
  for (const s of samples) {
    if (!valid(s)) { reset(); continue; }
    observed++;
    if (prev && !adjacent(prev, s)) reset();
    if (!prev) {
      segments++;
      if (gate && s.value <= gate.lowDeg) armed = s;
      prev = s; continue;
    }
    const dt = s.t - prev.t;
    const v = (s.value - prev.value) * 1000 / dt;
    const midpointMs = prev.t + dt / 2;
    intervals++;
    peakSpeed = Math.max(peakSpeed ?? 0, Math.abs(v));
    if (v > DEADBAND) increasingMs += dt;
    else if (v < -DEADBAND) decreasingMs += dt;
    else deadbandMs += dt;
    if (velocity) {
      const a = (v - velocity.value) * 1000 / (midpointMs - velocity.midpointMs);
      if (Number.isFinite(a)) { accelerationIntervals++; peakSampledAcceleration = Math.max(peakSampledAcceleration ?? 0, Math.abs(a)); }
    }
    velocity = { value: v, midpointMs };
    if (gate) {
      if (s.value <= gate.lowDeg) {
        if (open) {
          open.intervals++;
          const durationMs = s.t - open.startMs;
          if (open.peakDeg >= gate.lowDeg + gate.minPartialDeg) {
            if (durationMs < gate.minDurationMs || open.intervals < gate.minIntervals) undersampled++;
            else if (open.peakDeg < gate.highDeg) partial++;
            else cycles.push({ startMs: open.startMs, endMs: s.t, peakMs: open.peakMs, durationMs,
              amplitudeDeg: open.peakDeg - Math.min(open.startDeg, s.value), peakDeg: open.peakDeg,
              timeToPeakMs: open.peakMs - open.startMs, timeFromPeakMs: s.t - open.peakMs, intervals: open.intervals });
          }
          open = undefined;
        }
        armed = s;
      } else if (open) {
        open.intervals++;
        if (s.value > open.peakDeg) { open.peakDeg = s.value; open.peakMs = s.t; }
      } else if (armed) {
        open = { startMs: armed.t, startDeg: armed.value, peakMs: s.t, peakDeg: s.value, intervals: 1 };
        armed = undefined;
      }
    }
    prev = s;
  }
  if (open && gate && open.peakDeg >= gate.lowDeg + gate.minPartialDeg) unfinished++;
  return { offered: samples.length, observed, segments, intervals, accelerationIntervals, peakSpeed, peakSampledAcceleration,
    increasingMs, decreasingMs, deadbandMs, cycles, partial, undersampled, interrupted, unfinished,
    cycleAmplitudeSpread: spread(cycles.map(c => c.amplitudeDeg)), cycleDurationSpread: spread(cycles.map(c => c.durationMs)) };
}
// Only these explicit exercises receive the experimental low/high/low gate. Other channels report dynamics, not cycles.
const CYCLE_CHANNELS: Readonly<Record<string, string>> = Object.freeze({ squat: 'knee flexion', 'elbow-flexion': 'elbow flexion', 'shoulder-abduction': 'shoulder abduction proxy' });
export function summariseTemporalMovement(frames: readonly BioFrame[], view: string) {
  const series = new Map<string, TemporalSample[]>();
  const exerciseId = frames[0]?.exerciseId;
  const singleExercise = !!exerciseId && frames.every(f => f.exerciseId === exerciseId);
  const cycleChannel = singleExercise ? CYCLE_CHANNELS[exerciseId!] : undefined;
  for (const f of frames) {
    const ids = f.observations.map((o,i) => o.role === 'primary' ? i : -1).filter(i => i >= 0);
    const p = ids.length === 1 ? f.anatomy[ids[0]!] : undefined;
    for (const m of measureFrame(f, view)) {
      let a = series.get(m.id); if (!a) { a = []; series.set(m.id,a); }
      a.push({ frameId: f.frameId, t: f.t, generation: f.generation, exerciseId: f.exerciseId,
        imageWidth: p?.imageWidth ?? 0, imageHeight: p?.imageHeight ?? 0, value: m.value });
    }
  }
  return { delivered: frames.length, view, exerciseId: singleExercise ? exerciseId : undefined,
    rows: [...series].map(([id,samples]) => {
      const enabled = !!cycleChannel && (id === `left ${cycleChannel}` || id === `right ${cycleChannel}`);
      return { id, cycleEnabled: enabled, ...analyseTrajectory(samples, enabled ? RESEARCH_GATE : undefined) };
    }) };
}
