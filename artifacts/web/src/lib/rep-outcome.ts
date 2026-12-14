/**
 * Prescription integrity R3, clarified with owner approval on 12 Dec 2026 (docs/PRESCRIPTION-INTEGRITY.md): every recorded
 * movement is counted, target reached but not counted, target not reached, or unverified. Reasons come only from what
 * the saved record shows (hold time against the engine's requirement; form faults where that engine lets them stop a
 * count). Counting itself is the engine's and is never changed here.
 */
export type Outcome = "counted" | "reached-not-counted" | "not-reached" | "unverified";
export type Reason = "hold-too-short" | "form" | "not-recorded";
type Rep = { full: boolean; reached?: boolean; heldMs: number; faults: string[] };
type Target = { holdMs?: number | null; formBlocksCount?: boolean | null };

export function repOutcome(r: Rep, t: Target): { outcome: Outcome; reasons: Reason[] } {
  if (r.full) return { outcome: "counted", reasons: [] };
  if (r.reached === undefined) return { outcome: "unverified", reasons: [] }; // saved before the engine's comparison was recorded
  if (!r.reached) return { outcome: "not-reached", reasons: [] };
  const reasons: Reason[] = [];
  if (typeof t.holdMs === "number" && r.heldMs < t.holdMs) reasons.push("hold-too-short");
  if (t.formBlocksCount === true && r.faults.length) reasons.push("form");
  return { outcome: "reached-not-counted", reasons: reasons.length ? reasons : ["not-recorded"] };
}

export function outcomeSummary(reps: Rep[], t: Target, uncertainAttempts = 0): { counted: number; reachedNotCounted: number; notReached: number; unverified: number; reasons: Record<Reason, number> } {
  const s = { counted: 0, reachedNotCounted: 0, notReached: 0, unverified: uncertainAttempts, reasons: { "hold-too-short": 0, form: 0, "not-recorded": 0 } as Record<Reason, number> };
  for (const r of reps) {
    const o = repOutcome(r, t);
    if (o.outcome === "counted") s.counted++;
    else if (o.outcome === "not-reached") s.notReached++;
    else if (o.outcome === "unverified") s.unverified++;
    else { s.reachedNotCounted++; for (const x of o.reasons) s.reasons[x]++; }
  }
  return s;
}

const REASON_TEXT: Record<Reason, string> = { "hold-too-short": "hold too short", form: "form", "not-recorded": "reason not recorded" };
export function outcomeText(s: ReturnType<typeof outcomeSummary>): string {
  const parts = [`${s.counted} counted`];
  if (s.reachedNotCounted) parts.push(`${s.reachedNotCounted} reached the target but not counted (${Object.entries(s.reasons).filter(([, n]) => n).map(([k, n]) => `${REASON_TEXT[k as Reason]} ${n}`).join(", ")})`);
  if (s.notReached) parts.push(`${s.notReached} target not reached`);
  if (s.unverified) parts.push(`${s.unverified} unverified`);
  return parts.join(" · ");
}
export const repNote = (r: Rep, t: Target): string => {
  const o = repOutcome(r, t);
  return o.outcome === "counted" ? "Counted" : o.outcome === "not-reached" ? "Target not reached" : o.outcome === "unverified" ? "Not counted (outcome not recorded)" : `Target reached, not counted: ${o.reasons.map((x) => REASON_TEXT[x]).join(", ")}`;
};
