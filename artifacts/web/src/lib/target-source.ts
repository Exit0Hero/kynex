/** Prescription integrity R5/R8/R11: one line saying what the saved target is, where it came from and which engine used it. */
type T = { goal: number | null; unit: string; engine?: string | null; rangeLevel?: string | null; rangeApplied?: boolean | null; tolerance?: number | null; source?: string | null; goalReason?: string | null };
const fmt = (v: number) => (Math.abs(v) >= 10 ? Math.round(v) : Math.round(v * 10) / 10);
const unitText = (u: string) => (u === "deg" || u === "°" ? "°" : u ? ` ${u}` : "");

export function targetSourceText(t: T): string {
  if (!t.source && t.goalReason) return `No movement target: ${t.goalReason}.`;
  if (!t.source) return "Target source unknown (recorded before 12 Dec 2026).";
  const engine = t.engine === "experimental" ? "experimental engine" : "original engine";
  const goal = t.goal === null ? `No movement target${t.goalReason ? ` (${t.goalReason})` : ""}` : `Target ${fmt(t.goal)}${unitText(t.unit)}`;
  const range = !t.rangeLevel || t.rangeLevel === "standard" ? "" : t.rangeApplied ? `, ${t.rangeLevel} range applied` : `, ${t.rangeLevel} range set but not applied by this engine`;
  const tol = t.goal !== null && t.tolerance ? `; counted as reached from ${Math.round(t.tolerance * 100)} % of the movement` : "";
  return `${goal}: ${engine}'s built-in value${range}${tol}. Not a clinician-set target.`;
}

/** R11: the clinician progress chart's target label. */
export function chartTargetLabel(goal: number, unit: string, g: { source: string | null; engine: string | null; rangeLevel: string | null; rangeApplied: boolean | null; varies: boolean }): string {
  const who = !g.source ? "source unknown" : `${g.engine === "experimental" ? "experimental" : "original"} engine built-in${g.rangeLevel && g.rangeLevel !== "standard" ? (g.rangeApplied ? `, ${g.rangeLevel} range` : `, ${g.rangeLevel} range not applied`) : ""}`;
  return `Target ${fmt(goal)}${unitText(unit)} (${who}${g.varies ? "; latest session, varied" : ""})`;
}
