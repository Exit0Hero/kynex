/**
 * Sprint 3 Day 3-4: per-exercise view limits shared by the tracker (episode reliability) and the assessment engine.
 * SIMULATED engineering limits, not clinical thresholds (clinicallyValidated: false).
 */
/**
 * Sprint 3 Day 3, S3-5 (bench/results/2026-12-31-sprint3-day3/view-sweep.md): body turn (absolute degrees from facing
 * the camera) in which the exercise's peak error stays within 2 deg of its intended view and at least 90 % of reps are
 * found, at low, waist and high camera heights. SIMULATED (orthographic synthetic skeleton, existing noise models).
 * Exercises not listed have no measured limit and are unchanged.
 */
export const VIEW_LIMITS: Record<string, { minTurn: number; maxTurn: number; tier: "SIMULATED"; clinicallyValidated: false; source: string }> = {
  squat: { minTurn: 0, maxTurn: 45, tier: "SIMULATED", clinicallyValidated: false, source: "view-sweep 31 Dec 2026, seeds 501-520" },
  "shoulder-abduction": { minTurn: 0, maxTurn: 30, tier: "SIMULATED", clinicallyValidated: false, source: "view-sweep 31 Dec 2026, seeds 501-520" },
  marching: { minTurn: 0, maxTurn: 45, tier: "SIMULATED", clinicallyValidated: false, source: "view-sweep 31 Dec 2026, seeds 501-520" },
};

/** Reason the session's body turn is outside the exercise's measured view limit, or null (inside, unknown turn, or no limit). */
export function viewLimitReason(exerciseId: string, turnDeg: number | null): string | null {
  const lim = VIEW_LIMITS[exerciseId];
  if (!lim || turnDeg === null || !Number.isFinite(turnDeg)) return null;
  const a = Math.abs(turnDeg);
  return a < lim.minTurn || a > lim.maxTurn ? `body turn ${Math.round(a)} deg is outside this exercise's measured view limit (${lim.minTurn}-${lim.maxTurn} deg, ${lim.tier})` : null;
}

