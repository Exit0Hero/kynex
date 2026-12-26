/**
 * 26 Dec 2026, owner-approved mockup ("9 seen · not full range yet"): a patient whose movements are all short of the
 * prescribed range should not see only "0 / 10". Under the counter, once something was seen but not counted in this set,
 * one short line says how many movements were seen and why they did not count. Counting is unchanged: the engine's
 * partial (range not reached) and uncertain (camera could not confirm) attempts are only shown, never counted.
 */
type Lang = "en" | "hi";
type SnapLike = { reps: { full: number; partial: number }; uncertain?: number; holdsCompleted: number };

/** Partial and unconfirmed attempts at the start of a set (so the line is about this set only). */
export type SeenMark = { full: number; partial: number; uncertain: number };
export const NO_SEEN: SeenMark = { full: 0, partial: 0, uncertain: 0 };
export const seenMarkOf = (s: SnapLike): SeenMark => ({ full: s.reps.full, partial: s.reps.partial, uncertain: s.uncertain ?? 0 });

/**
 * The line under the counter, or null when every movement seen in this set was counted (or none was seen).
 * `notHeld`: partial attempts in this set that reached the range but were not held long enough (phone check 27 Dec 2026:
 * such a raise must not be called short of range); they get the app's existing hold tip.
 */
export function seenLine(s: SnapLike | null, m: SeenMark, counting: boolean, lang: Lang, notHeld = 0): string | null {
  if (!s || !counting) return null;
  const full = Math.max(0, s.reps.full - m.full), partial = Math.max(0, s.reps.partial - m.partial), unsure = Math.max(0, (s.uncertain ?? 0) - m.uncertain);
  if (!partial && !unsure) return null;
  const seen = full + partial + unsure;
  const short = Math.max(0, partial - notHeld);
  if (short) return lang === "en" ? `${seen} seen · not full range yet` : `${seen} दिखे · अभी पूरी सीमा नहीं`;
  if (partial) return lang === "en" ? `${seen} seen · hold the top a little longer` : `${seen} दिखे · ऊपर थोड़ा और रुकिए`;
  return lang === "en" ? `${seen} seen · ${unsure} not confirmed by the camera` : `${seen} दिखे · ${unsure} कैमरा पक्का नहीं कर पाया`;
}

/**
 * End-of-exercise card (same mockup): "Your furthest movement reached about 80 % of your target range", for an exercise
 * with partial reps. A share of the physio's target (the engine's own progress, already at the plan's range level), in
 * steps of 5 %, never a clinical angle (angles are not validated against a reference yet). Below 100 % only: a partial
 * that went far enough but was not held is not described as short of range.
 */
export function furthestLine(reps: readonly { full: boolean; progress: number }[], lang: Lang): string | null {
  const p = reps.filter((r) => !r.full && Number.isFinite(r.progress)).map((r) => r.progress);
  if (!p.length) return null;
  const best = Math.max(...p);
  if (!(best > 0) || best >= 1) return null;
  const pct = Math.max(5, Math.min(95, Math.round((best * 100) / 5) * 5));
  return lang === "en" ? `Your furthest movement reached about ${pct} % of your target range` : `आपकी सबसे लंबी हरकत आपकी लक्ष्य सीमा के लगभग ${pct} % तक पहुँची`;
}
