/** Recorded-video research preflight. Warm-up observations are never evidence. */
type Stats = { submitted: number; processed: number; delivered: number; superseded: number; stale: number; errors: number; maxConcurrent: number; primaryErrors?: number };
type Frame = { image: unknown };
interface Runner<F extends Frame> {
  stats: Stats;
  submit(frame: F): void;
  flush(): Promise<void>;
  setExercise(id: string): Promise<void>;
}
export async function prepareRecordedCapture<F extends Frame>(
  runner: Runner<F>, exerciseId: string, first: F,
  clone: (image: F["image"]) => Promise<F["image"]>,
): Promise<void> {
  const initial = { ...runner.stats };
  const image = await clone(first.image);
  // submit takes ownership of the clone, never the original frame.
  runner.submit({ ...first, image });
  await runner.flush();
  // P0 (19 Dec 2026): only the primary decides readiness; an optional model's error is reported, not fatal.
  const primaryFailed = runner.stats.primaryErrors !== undefined ? runner.stats.primaryErrors !== initial.primaryErrors : runner.stats.errors !== initial.errors;
  if (primaryFailed || runner.stats.delivered !== initial.delivered + 1)
    throw new Error("Model readiness preflight failed");
  // Begin an independent evidence generation, retaining loaded model warm-up timings.
  await runner.setExercise(exerciseId);
  Object.assign(runner.stats, initial);
}
