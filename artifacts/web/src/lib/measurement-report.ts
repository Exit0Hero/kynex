import type { SessionResult } from "@kynex/motion-experimental";

/** One saved movement episode (API MeasuredEpisode). Times are ms from the track start, like reps. */
export interface SavedEpisode {
  set: number; side: "left" | "right"; status: "measured" | "not-measurable"; reason: string | null;
  startMs: number; peakMs: number; endMs: number; startValue: number | null; peakValue: number | null; activeRange: number | null;
  reachedCountingTarget: boolean | null; links: ("counted" | "partial" | "unconfirmed" | "small")[];
  visibility: "fully-seen" | "partly-seen" | "hidden"; turnAtPeak: number | null; confidence: number | null; reliable: boolean; exclusions: string[];
}
export interface SavedMeasurement { tier: "SIMULATED"; clinicallyValidated: false; frames: number; measuredFrames: number; episodes: SavedEpisode[] }

type Episode = NonNullable<SessionResult["measurement"]>["episodes"][number];
const r1 = (v: number | null) => (v === null || !Number.isFinite(v) ? null : Math.round(v * 10) / 10);
const ms = (v: number) => Math.min(7_200_000, Math.max(0, Math.round(v)));

/**
 * Sprint 3 Day 4 (O-2, criteria bench/results/2026-12-31-sprint3-day4/CRITERIA.md): the post-session report block of
 * every measured movement, with camera orientation, joint visibility, confidence and reliability. Built only when the
 * tracker ran with `measurementEpisodes` (test switch, off for everyone); otherwise null and nothing is saved.
 * Movements before the counting start (`goT`) are left out, like reps. SIMULATED; not clinically validated.
 */
export function savedMeasurement(
  sets: readonly { r: SessionResult; goT: number }[],
  rel: (t: number) => number,
  setOf: (t: number) => number,
): SavedMeasurement | null {
  const blocks = sets.filter(({ r }) => r.measurement);
  if (!blocks.length) return null;
  const episodes: SavedEpisode[] = blocks.flatMap(({ r, goT }) =>
    (r.measurement!.episodes as Episode[]).filter((e) => e.endMs >= goT).map((e) => ({
      set: Math.min(20, Math.max(1, setOf(e.startMs))), side: e.side, status: e.status, reason: e.reason,
      startMs: ms(rel(Math.max(e.startMs, goT))), peakMs: ms(rel(e.peakMs)), endMs: ms(rel(e.endMs)),
      startValue: r1(e.startValue), peakValue: r1(e.peakValue), activeRange: r1(e.activeRange),
      reachedCountingTarget: e.reachedCountingTarget, links: [...e.links].slice(0, 4),
      visibility: e.visibility, turnAtPeak: e.turnAtPeak === null ? null : Math.max(-180, Math.min(180, Math.round(e.turnAtPeak))),
      confidence: e.confidence === null ? null : Math.max(0, Math.min(1, e.confidence)),
      reliable: e.reliable, exclusions: e.exclusions.slice(0, 6).map((x) => x.slice(0, 160)),
    })),
  ).slice(0, 300);
  return {
    tier: "SIMULATED", clinicallyValidated: false,
    frames: blocks.reduce((n, { r }) => n + r.measurement!.frames, 0),
    measuredFrames: blocks.reduce((n, { r }) => n + r.measurement!.measured, 0),
    episodes,
  };
}
