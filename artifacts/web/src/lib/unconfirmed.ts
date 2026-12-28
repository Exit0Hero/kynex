/**
 * 26 Dec 2026 (owner: "attempted, detected, range achieved, range not achieved, incorrect technique and insufficient
 * tracking confidence" kept apart). The engine already keeps movements it could not confirm (`uncertain`, never
 * counted); until now only their number was saved. This saves each one with when, how far it went and why, so the
 * clinician report can show them. Counting is the engine's and is not changed here. Engineering values, never findings.
 */
export type UnconfirmedRep = { startMs: number; endMs: number; side: "left" | "right" | null; peak: number; progress: number; uncertainReason?: string; reason?: string };
export type SavedUnconfirmed = { startMs: number; endMs: number; side: "left" | "right" | null; peak: number; progress: number; reason: string };

const MAX = 100;

/** The saved form ({} when there are none, so older readers see nothing new). `rel` maps engine time to track time. */
export function unconfirmedOf(list: readonly UnconfirmedRep[], rel: (t: number) => number): { unconfirmed?: SavedUnconfirmed[] } {
  const out = savedOf(list, rel);
  return out.length ? { unconfirmed: out } : {};
}

/** 27 Dec 2026: movements that started but never became an attempt (engine `small`), saved in the same form. */
export function smallOf(list: readonly UnconfirmedRep[], rel: (t: number) => number): { small?: SavedUnconfirmed[] } {
  const out = savedOf(list, rel);
  return out.length ? { small: out } : {};
}

function savedOf(list: readonly UnconfirmedRep[], rel: (t: number) => number): SavedUnconfirmed[] {
  if (!list.length) return [];
  const out = [...list]
    .sort((a, b) => a.startMs - b.startMs)
    .slice(0, MAX)
    .map((x) => {
      const startMs = Math.min(7200000, Math.max(0, Math.round(rel(x.startMs))));
      return {
        startMs,
        endMs: Math.min(7200000, Math.max(startMs, Math.round(rel(x.endMs)))),
        side: x.side,
        peak: Number.isFinite(x.peak) ? Math.round(x.peak * 10) / 10 : 0,
        progress: Number.isFinite(x.progress) ? Math.round(x.progress * 100) / 100 : 0,
        reason: (x.uncertainReason ?? x.reason ?? "not recorded").slice(0, 160),
      };
    });
  return out;
}

/** One line per movement for the clinician report, e.g. "18.0 s, left: knee rising too small (reached 62 % of the goal)". */
export function unconfirmedLines(list: readonly SavedUnconfirmed[] | undefined): string[] {
  return (list ?? []).map(
    (u) => `${(u.startMs / 1000).toFixed(1)} s${u.side ? `, ${u.side}` : ""}: ${u.reason} (reached ${Math.round(u.progress * 100)} % of the goal)`,
  );
}

/**
 * 29 Dec 2026 whole-rep identity check: how many movements the engine discarded after the start signal, as a number
 * only. Discarded movements carry no measurement and none is saved (owner: no unverified measurement in records).
 */
export function discardedCount(sets: readonly { r: object; goT: number }[]): number {
  return sets.reduce((n, { r, goT }) => n + ((r as { discarded?: { endMs: number }[] }).discarded ?? []).filter((d) => d.endMs >= goT).length, 0);
}
