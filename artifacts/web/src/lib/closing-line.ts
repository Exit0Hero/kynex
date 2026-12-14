/**
 * FIX-07 (desktop browser test, 11 Dec 2026): the set's last rep number was never spoken. The coach queues "5", but the
 * set ends on the same frame and the closing line ("Set done…" / "Well done. Exercise complete.") is spoken instead, and
 * the waiting number is cleared on purpose so nothing is said after it. The closing line now starts with that number, so
 * every confirmed rep is announced exactly once. Only rep exercises are numbered; holds and timed balance keep their own closing line.
 */
export interface Line {
  en: string;
  hi: string;
}

export function withFinalCount(line: Line, kind: string, lastCount: number): Line {
  if (kind !== "reps" || !Number.isInteger(lastCount) || lastCount <= 0) return line;
  return { en: `${lastCount}. ${line.en}`, hi: `${lastCount}। ${line.hi}` };
}
