import { getExercise, LM } from "@kynex/motion-experimental";
import type { DecodedTrack } from "./track.ts";
import type { SavedEpisode } from "./measurement-report.ts";

/**
 * Report mockup v2 (approved 31 Dec 2026): joint angles beside the replay figure and the angle graph.
 *
 * Angles come from the saved movement track (3D joint positions, 10 a second), so they are approximate and may differ a
 * little from the engine's own measurement of each movement. A value is shown ONLY while a movement on that side was
 * clearly seen (a reliable measured movement). During a movement whose joints were partly hidden or hidden the label
 * says "not seen"; between movements the camera's view of the joints was not recorded, so no number is shown. A hidden
 * joint is never given a number. Plain descriptions only ("raised", "bent"): no judgement, not clinically validated.
 */
export type JointKey = "shoulder" | "elbow" | "hip" | "knee" | "trunk";
export type LabelSide = "left" | "right" | null;
export interface JointLabel {
  key: JointKey;
  side: LabelSide;
  name: string;
  /** Degrees, rounded; null when not shown. */
  value: number | null;
  /** Plain description, "not seen", or "between movements". */
  word: string;
  state: "seen" | "not-seen" | "between";
}

type P3 = [number, number, number];
type Frame = Map<number, P3>;

const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mid = (a: P3, b: P3): P3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
function between(u: P3, v: P3): number | null {
  const nu = Math.hypot(...u), nv = Math.hypot(...v);
  if (nu < 1e-4 || nv < 1e-4) return null;
  const c = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (nu * nv);
  return (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI;
}
const ids = (side: "left" | "right") =>
  side === "left"
    ? { s: LM.leftShoulder, e: LM.leftElbow, w: LM.leftWrist, h: LM.leftHip, k: LM.leftKnee, a: LM.leftAnkle }
    : { s: LM.rightShoulder, e: LM.rightElbow, w: LM.rightWrist, h: LM.rightHip, k: LM.rightKnee, a: LM.rightAnkle };

/** Angle in degrees of one joint in one track frame (null when the points are missing or degenerate). */
export function jointAngle(f: Frame, key: JointKey, side: LabelSide): number | null {
  if (key === "trunk") {
    const ls = f.get(LM.leftShoulder), rs = f.get(LM.rightShoulder), lh = f.get(LM.leftHip), rh = f.get(LM.rightHip);
    if (!ls || !rs || !lh || !rh) return null;
    // World y points down: "up" is -y.
    return between(sub(mid(ls, rs), mid(lh, rh)), [0, -1, 0]);
  }
  if (!side) return null;
  const j = ids(side);
  const p = (i: number) => f.get(i);
  const [s, e, w, h, k, a] = [p(j.s), p(j.e), p(j.w), p(j.h), p(j.k), p(j.a)];
  // Trunk "down" direction (mid-shoulder to mid-hip), as the engine's arm-elevation metric uses.
  const ls = f.get(LM.leftShoulder), rs = f.get(LM.rightShoulder), lh = f.get(LM.leftHip), rh = f.get(LM.rightHip);
  const down = ls && rs && lh && rh ? sub(mid(lh, rh), mid(ls, rs)) : null;
  switch (key) {
    case "shoulder": return s && e && down ? between(sub(e, s), down) : null;
    case "elbow": return s && e && w ? between(sub(s, e), sub(w, e)) : null;
    case "hip": return h && k && down ? between(sub(k, h), down) : null;
    case "knee": { const v = h && k && a ? between(sub(h, k), sub(a, k)) : null; return v === null ? null : 180 - v; }
  }
}

const NAMES: Record<JointKey, string> = { shoulder: "shoulder", elbow: "elbow", hip: "hip", knee: "knee", trunk: "Trunk lean" };
/** Plain description of an angle (no judgement). */
export function wordFor(key: JointKey, deg: number): string {
  switch (key) {
    case "shoulder": return deg < 20 ? "down" : "raised";
    case "elbow": return deg >= 160 ? "straight" : "bent";
    case "hip": return deg < 15 ? "straight" : "bent";
    case "knee": return deg < 15 ? "straight" : "bent";
    case "trunk": return deg < 10 ? "upright" : "leaning";
  }
}

/** The joints worth labelling for an exercise: those its camera rules need, plus trunk lean. */
export function jointsFor(slug: string): { key: JointKey; side: LabelSide }[] {
  const def = getExercise(slug);
  const out: { key: JointKey; side: LabelSide }[] = [];
  for (const side of ["left", "right"] as const) {
    const req = new Set(def ? def.required(side) : []);
    const j = ids(side);
    const has = (...xs: number[]) => xs.every((x) => req.has(x));
    if (has(j.s, j.e)) out.push({ key: "shoulder", side });
    if (has(j.e, j.w)) out.push({ key: "elbow", side });
    if (has(j.h, j.k) && (req.has(j.s) || !has(j.a))) out.push({ key: "hip", side });
    if (has(j.k, j.a)) out.push({ key: "knee", side });
  }
  out.push({ key: "trunk", side: null });
  return out;
}

/** The movement on this side (or any side, for trunk) covering a moment, if any. */
export function episodeAt(episodes: readonly SavedEpisode[], ms: number, side: LabelSide): SavedEpisode | null {
  return episodes.find((e) => (side === null || e.side === side) && ms >= e.startMs && ms <= e.endMs) ?? null;
}

/** The labels at one moment of the replay. */
export function labelsAt(track: DecodedTrack, episodes: readonly SavedEpisode[], slug: string, ms: number): JointLabel[] {
  const f = track.at((ms / 1000) * track.fps);
  return jointsFor(slug).map(({ key, side }) => {
    const name = side ? `${side === "left" ? "L" : "R"} ${NAMES[key]}` : NAMES[key];
    const ep = side === null ? episodes.find((e) => e.reliable && ms >= e.startMs && ms <= e.endMs) ?? null : episodeAt(episodes, ms, side);
    if (!ep) return { key, side, name, value: null, word: "between movements", state: "between" as const };
    if (!ep.reliable) return { key, side, name, value: null, word: "not seen", state: "not-seen" as const };
    const v = jointAngle(f, key, side);
    return v === null ? { key, side, name, value: null, word: "not seen", state: "not-seen" as const } : { key, side, name, value: Math.round(v), word: wordFor(key, v), state: "seen" as const };
  });
}

export interface SeriesPoint { ms: number; value: number; reliable: boolean }
/** The chosen joint's angle over the whole track, only inside movements on that side (gaps elsewhere). */
export function angleSeries(track: DecodedTrack, episodes: readonly SavedEpisode[], key: JointKey, side: LabelSide): SeriesPoint[][] {
  const runs: SeriesPoint[][] = [];
  let cur: SeriesPoint[] = [];
  let curEp: SavedEpisode | null = null;
  for (let fr = 0; fr < track.frames; fr++) {
    const ms = (fr / track.fps) * 1000;
    const ep = side === null ? episodes.find((e) => ms >= e.startMs && ms <= e.endMs) ?? null : episodeAt(episodes, ms, side);
    const v = ep ? jointAngle(track.at(fr), key, side) : null;
    if (!ep || v === null || ep !== curEp) {
      if (cur.length) runs.push(cur);
      cur = [];
      curEp = ep;
    }
    if (ep && v !== null) cur.push({ ms, value: v, reliable: ep.reliable });
  }
  if (cur.length) runs.push(cur);
  return runs;
}

/** Highest value, and the average of each clearly seen movement's highest value (null when none was clearly seen). */
export function seenStats(runs: readonly SeriesPoint[][]): { max: number; maxMs: number; avg: number } | null {
  const tops = runs.filter((r) => r[0]?.reliable).map((r) => r.reduce((a, b) => (b.value > a.value ? b : a)));
  if (!tops.length) return null;
  const top = tops.reduce((a, b) => (b.value > a.value ? b : a));
  return { max: top.value, maxMs: top.ms, avg: tops.reduce((s, p) => s + p.value, 0) / tops.length };
}

/** Plain words for how well the camera saw a movement. */
export const VISIBILITY_WORDS: Record<SavedEpisode["visibility"], string> = { "fully-seen": "Clearly", "partly-seen": "Partly hidden", hidden: "Hidden" };
