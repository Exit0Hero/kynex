/**
 * Set completion (physical baseline 12 Dec 2026, workstream 2). A set the patient ends early ("End set") is kept with
 * whatever was counted, never counted as a completed set, and makes the exercise "stopped", never "done".
 * No reps are added or removed here.
 */
export type SetWindow = { end: number; early?: boolean };

/** Sets that reached their target (ended by the counter, not by the patient). */
export function setsDoneOf(windows: readonly SetWindow[]): number {
  return windows.filter((w) => w.end > 0 && !w.early).length;
}

/** The saved status: "done" only when no set was ended early. */
export function savedStatusOf(requested: "done" | "stopped", windows: readonly SetWindow[]): "done" | "stopped" {
  return requested === "done" && windows.some((w) => w.early) ? "stopped" : requested;
}
