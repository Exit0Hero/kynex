// Sprint 2, Day 1 (30 Dec 2026): "measurements contaminated by another person", the measurement-level identity
// metric recommended at the end of Sprint 1 (docs/camera-evidence/2026-12-29_identity-safety-research-plan.md, §2).
//
// Definition, frozen before any value was computed:
// - A counted rep is contaminated when its span [startMs, endMs] contains at least one frame of another person that
//   reached measurement. Its range-of-motion peak belongs to the rep and is contaminated with it.
// - A fault (form warning) is contaminated when it was raised on another person's frame, or within FAULT_WINDOW_MS
//   after one (the measurement smoother and integrity windows are at most 500 ms; the window doubles that).
// - Contaminated measurements = contaminated reps + contaminated faults. Discarded reps are not measurements.

export const FAULT_WINDOW_MS = 1000;

export interface CountedRep { startMs: number; endMs: number }
export interface RaisedFault { t: number; onWrongFrame: boolean }
export interface Contamination { reps: number; faults: number; total: number }

/** wrongTimes: times (ms) of other-person frames that reached measurement, in any order. */
export function contamination(reps: CountedRep[], faults: RaisedFault[], wrongTimes: number[]): Contamination {
  const w = [...wrongTimes].sort((a, b) => a - b);
  const anyIn = (lo: number, hi: number) => {
    let a = 0, b = w.length;
    while (a < b) { const m = (a + b) >> 1; if (w[m]! < lo) a = m + 1; else b = m; }
    return a < w.length && w[a]! <= hi;
  };
  const r = reps.filter((x) => anyIn(x.startMs, x.endMs)).length;
  const f = faults.filter((x) => x.onWrongFrame || anyIn(x.t - FAULT_WINDOW_MS, x.t)).length;
  return { reps: r, faults: f, total: r + f };
}
