/**
 * Start signal (owner request, 11 Dec 2026, after the Windows Chrome test): reps finished while "Good, you're in place.
 * Begin." was still being said were counted but not announced (the coach dropped "1" and "2" as stale). Counting now
 * starts only after the "in place" instruction has finished, with one start sound and a "Begin" on screen at the same
 * moment, so the person knows exactly when to start. Reps before the signal are not counted.
 *
 * waiting -> (first placement) announcing -> (instruction finished) counting. Counting never starts while the
 * instruction is still being spoken; a stuck voice cannot block it beyond MAX_MS.
 */
export const MIN_MS = 800; // the instruction has had time to start speaking
export const NO_VOICE_MS = 1500; // voice off: time to read "Get ready"
export const MAX_MS = 8000; // never wait longer than this for the voice

export type StartStage = "waiting" | "announcing" | "counting";

export class StartGate {
  stage: StartStage = "waiting";
  private placedAt = 0;

  /** The person is in place for the first time. Returns true if the instruction should be said now. */
  placed(now: number): boolean {
    if (this.stage !== "waiting") return false;
    this.stage = "announcing";
    this.placedAt = now;
    return true;
  }

  /**
   * A later set or the other side: the person was already placed and the line for it ("Now the right side. Start on
   * the beep.") starts now. Counting again waits for the start signal (phone test, 11 Dec 2026: on the second side the
   * balance timer ran before any beep or "Begin", because the gate had already opened for the first side).
   */
  announce(now: number): void {
    this.stage = "announcing";
    this.placedAt = now;
  }

  /**
   * Call every frame. Returns "go" once, on the frame the start signal should play and counting begin.
   *
   * `placed` (default true): the person is in place on this frame. The signal never comes while they are out of place
   * (phone test, 11 Dec 2026: the beep came at the moment the person stepped out and they were back only 10 s later);
   * it waits, past MAX_MS too, until they are in place again.
   *
   * `holding` (default false): a hold (e.g. the foot already lifted) is in progress. A hold must start after the
   * signal, so the signal waits, past MAX_MS too; "wait-hold" says the signal is due but held back by it.
   */
  update(now: number, speaking: boolean, voiceOn: boolean, placed = true, holding = false): "go" | "wait-hold" | null {
    if (this.stage !== "announcing" || !placed) return null;
    const t = now - this.placedAt;
    const done = voiceOn ? t >= MIN_MS && !speaking : t >= NO_VOICE_MS;
    if (done || t >= MAX_MS) {
      if (holding) return "wait-hold";
      this.stage = "counting";
      return "go";
    }
    return null;
  }

  get counting(): boolean {
    return this.stage === "counting";
  }
}

export const START_TEXT = {
  inPlace: { en: "Good, you're in place. Start on the beep.", hi: "ठीक है, आप सही जगह पर हैं। बीप पर शुरू कीजिए।" },
  begin: { en: "Begin.", hi: "शुरू कीजिए।" },
  getReady: { en: "Get ready: start on the beep", hi: "तैयार रहिए: बीप पर शुरू कीजिए" },
  go: { en: "Begin", hi: "शुरू" },
} as const;

/** Said (once) when the start signal is due but a hold is already in progress: it must start after the signal. */
export const WAIT_HOLD_TEXT = {
  "timed-balance": { en: "Put your foot down first. Then start on the beep.", hi: "पहले पैर नीचे रखिए। फिर बीप पर शुरू कीजिए।" },
  hold: { en: "Relax first. Then start on the beep.", hi: "पहले आराम कीजिए। फिर बीप पर शुरू कीजिए।" },
} as const;

/** A hold is in progress in this snapshot (either engine): one side in the hold zone, or hold time accumulating. */
export function holdInProgress(s: { status: string; holdSeconds?: number }): boolean {
  return s.status === "holding" || (s.holdSeconds ?? 0) > 0;
}

/** The hold time to show: none before the start signal (a hold then is not part of the set). */
export function shownHoldSeconds(s: { holdSeconds?: number } | null, counting: boolean): number {
  return counting ? s?.holdSeconds ?? 0 : 0;
}

/**
 * Only what ended at or after the start signal belongs to the set: reps and holds done while the instruction was
 * still playing are left out of the saved result (they were never shown or announced). Before the signal (`goT`
 * Infinity) nothing counts.
 */
export function afterStart<T extends { endMs: number }>(xs: readonly T[], goT: number): T[] {
  return xs.filter((x) => x.endMs >= goT);
}

/** Fault counts without the faults seen in reps left out by `afterStart` (never below zero). */
export function faultCountsAfterStart(counts: Record<string, number>, dropped: readonly { faults: readonly string[] }[]): Record<string, number> {
  const out = { ...counts };
  for (const r of dropped) for (const f of r.faults) if (out[f] !== undefined) out[f] = Math.max(0, out[f] - 1);
  for (const k of Object.keys(out)) if (out[k] === 0) delete out[k];
  return out;
}
