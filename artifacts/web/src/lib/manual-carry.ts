import type { RunOutput } from "../components/ExerciseRun.tsx";

/**
 * Camera-to-tapping fallback (criteria: docs/camera-evidence/2026-12-23_manual-fallback-carryover-criteria.md).
 * When the camera fails mid-exercise the camera run finishes its own part first and hands it here, so the tapping run
 * continues from the same set and count, and the saved result keeps the camera's measured reps, video and track.
 * Tapped reps and holds are counted in the totals only and recorded apart (capture.manualReps / manualHolds): they are
 * never presented as camera measurements.
 */
export interface CameraCarry {
  out: RunOutput;
  /** Where tapping continues: the overall set (1-based, across sides) and what that set already counted. */
  setNo: number;
  count: number;
}

/** The camera counted or recorded something worth keeping. */
export function carryHasWork(out: RunOutput): boolean {
  const r = out.result;
  return r.reps.length > 0 || r.holds.length > 0 || r.repsFull + r.repsPartial + r.holdsDone > 0 || !!out.video || !!r.track;
}

/**
 * Where tapping resumes. `globalSet` is the camera's current overall set. Counted reps are the full reps (or completed
 * holds) already saved for that set; an alternating exercise counts a left and a right as one tap.
 */
export function carryPosition(out: RunOutput, globalSet: number, perSet: number, alternating: boolean): { setNo: number; count: number } {
  const r = out.result;
  const full = r.reps.filter((x) => x.set === globalSet && x.full).length + r.holds.filter((h) => h.set === globalSet && h.completed).length;
  const count = alternating ? Math.floor(full / 2) : full;
  // A set the camera already completed ends there: tapping goes on with the next set.
  if (count >= perSet) return { setNo: globalSet + 1, count: 0 };
  return { setNo: Math.max(1, globalSet), count: Math.max(0, count) };
}

/** What the tapping run did after the camera part. */
export interface TappedPart {
  status: "done" | "stopped";
  repsTapped: number;
  holdsTapped: number;
  setsDone: number;
  durationSeconds: number;
  cameraFallback: string | null;
  /** Alternating exercise: one tap is a left and a right (the camera counts each side). */
  alternating: boolean;
}

/** One saved result: the camera part plus the tapped part. */
export function mergeCarry(carry: CameraCarry, tapped: TappedPart, manualOnly: RunOutput): RunOutput {
  if (!carryHasWork(carry.out)) return manualOnly;
  const c = carry.out.result;
  const reps = tapped.repsTapped * (tapped.alternating ? 2 : 1);
  return {
    ...carry.out,
    // The camera's end-of-exercise summary covers only its own part: the screen shows the combined totals instead.
    summary: null,
    result: {
      ...c,
      status: tapped.status,
      setsDone: Math.max(c.setsDone, tapped.setsDone),
      repsFull: c.repsFull + reps,
      holdsDone: c.holdsDone + tapped.holdsTapped,
      durationSeconds: c.durationSeconds + tapped.durationSeconds,
      capture: {
        ...(c.capture ?? { engine: null, engineVersion: null, appBuild: "", trackingLosses: null, lostSeconds: null }),
        cameraFallback: tapped.cameraFallback,
        manualReps: reps,
        manualHolds: tapped.holdsTapped,
      },
    },
  };
}
