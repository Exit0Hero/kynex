/**
 * Time limit for setting up a model on the GPU (22 Dec 2026). On the owner's phone (Adreno 740) GPU set-up of the pose
 * model twice never finished and raised no error, so a loader that waits only for an error would wait for ever.
 * Evidence: bench/results/2026-12-22-heavy-phone. 20 s matches the worker path (pose-worker.ts INIT_TIMEOUT_MS); the
 * slowest successful set-up measured on that phone took 16.6 s.
 */
export const GPU_SETUP_LIMIT_MS = 20000;

export class GpuSetupTimeout extends Error {
  constructor(ms: number) {
    super(`GPU set-up did not finish in ${Math.round(ms / 1000)} s`);
    this.name = "GpuSetupTimeout";
  }
}

/**
 * Resolves with the GPU model if `start` finishes within `ms`; rejects with its error, or with GpuSetupTimeout when the
 * limit passes first. A model that arrives after the limit is closed so it does not hold GPU memory; a late error is
 * ignored (no unhandled rejection).
 */
export function gpuSetupWithin<T extends { close(): void }>(start: Promise<T>, ms: number = GPU_SETUP_LIMIT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let late = false;
    const timer = setTimeout(() => { late = true; reject(new GpuSetupTimeout(ms)); }, ms);
    start.then(
      (model) => {
        if (late) { try { model.close(); } catch { /* already unusable */ } return; }
        clearTimeout(timer);
        resolve(model);
      },
      (err) => {
        if (late) return;
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}
