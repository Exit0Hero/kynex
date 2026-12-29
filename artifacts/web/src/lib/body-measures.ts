/**
 * Height and weight at sign-up (owner, 29 Dec 2026): a slider's starting position is never saved as the patient's measurement.
 * Each measurement is either a number the patient set by moving the slider, or "unknown" when they tapped "I don't know".
 * Until one of the two happens it is not answered (null) and the screen cannot go on. Age is never asked here: it is worked
 * out from the date of birth on the profile.
 */
export const UNKNOWN = "unknown" as const;
export type Measure = number | typeof UNKNOWN | null;

/** What the screen starts with: only what was saved before. A starting slider position is not an answer. */
export function savedMeasure(saved: unknown): Measure {
  if (typeof saved === "number" && Number.isFinite(saved)) return saved;
  return saved === UNKNOWN ? UNKNOWN : null;
}

/** Every measurement on the screen is a number the patient set or an explicit "I don't know". */
export function allAnswered(values: readonly Measure[]): boolean {
  return values.every((v) => v !== null);
}

/** The number to use in any calculation, or undefined when it is unknown or not answered. Never a default. */
export function measuredNumber(v: unknown): number | undefined {
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}

/** How an answer reads on a summary or a clinician's screen. */
export function measureText(v: unknown, unit: string, en: boolean): string {
  const n = measuredNumber(v);
  if (n !== undefined) return `${n} ${unit}`;
  if (v === UNKNOWN) return en ? "Not known" : "पता नहीं";
  return en ? "Not answered" : "जवाब नहीं दिया";
}
