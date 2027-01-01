/**
 * Fix 2.2 (CAMERA_ROADMAP.md): framing per exercise.
 * - Counting needs only the landmarks the exercise counts with (its `required` set; upright exercises also need
 *   shoulders and hips). The head is not needed (experimental only; QI Spine sign-off is needed before production).
 * - Form checks keep their own landmarks (each fault's `uses`); when those are out of view the form checks skip, and
 *   counting is not paused.
 * - A landmark is out of frame when MediaPipe's presence score is below PRESENCE_MIN, or when it lies outside the box
 *   widened by BOX_SLACK. The same test is used to pause and to resume.
 * Evidence for the presence threshold: docs/camera-evidence/2026-12-07_fix2.2_causes.md and CAMERA_ROADMAP.md.
 */
import { bodyPartNames } from "./explain.ts";
import { LM } from "./landmarks.ts";
import type { ExerciseDefinition, LocalisedText, PoseFrame, Position } from "./types.ts";

/** Presence below this: the model thinks the point is outside the picture (dev data: cropped 0.00, in frame >= 0.82). */
export const PRESENCE_MIN = 0.5;
/** Once in place, the box may be overstepped by this much (also used to resume, so resuming is never stricter). */
export const BOX_SLACK = 0.05;

/**
 * Start-only foot room (physical baseline 12 Dec 2026, owner-approved): before the first placement the ankles must be no
 * lower than this (image height, 0..1). Phone evidence: ankle presence < 0.5 in 0.1-0.6 % of frames at y 0.85-0.95,
 * 4.2 % at 0.95-0.98, 79 % at >= 0.98; feet moved 0.02-0.04 lower during sets. Never applied once counting has begun.
 */
export const START_FOOT_ROOM = 0.9;

export type Edge = "top" | "bottom" | "left" | "right";

/** Why the person is not in place: the counting landmarks that are out, and which edges they are out at. */
export interface FramingIssue {
  missing: number[];
  edges: Edge[];
  /** The exercise's camera view, so guidance can say left/right only when the person faces the camera. */
  view: "front" | "side";
  /** In frame, but too near the bottom edge to start (START_FOOT_ROOM). */
  room?: boolean;
}

/** The on-screen box (camera-image coordinates, 0..1). Same box as before fix 2.2. */
export function framingBox(position: Position): { x0: number; y0: number; x1: number; y1: number } {
  return position === "standing" || position === "seated"
    ? { x0: 0.06, y0: 0.02, x1: 0.94, y1: 0.98 }
    : { x0: 0.02, y0: 0.12, x1: 0.98, y1: 0.98 };
}

const TRUNK: number[] = [LM.leftShoulder, LM.rightShoulder, LM.leftHip, LM.rightHip];
const LOWER: number[] = [LM.leftKnee, LM.rightKnee, LM.leftAnkle, LM.rightAnkle];
/** Floor exercises keep the pre-2.2 box points (head to feet): not covered by the 2.2 evidence. */
const FLOOR_POINTS = [LM.nose, ...TRUNK, ...LOWER];

const both = (def: ExerciseDefinition, ids: (side: "left" | "right") => number[]) => [...new Set([...ids("left"), ...ids("right")])];

/**
 * Landmarks that must be in frame for counting. Upright exercises: the pre-2.2 box points without the head, i.e.
 * shoulders and hips ("upper", chosen per exercise by framingFor), plus knees and ankles ("full"; seated: knees).
 * Arms are not boxed: the tracker's visibility gate checks them, as before.
 */
export function countingPoints(def: ExerciseDefinition, framing: "full" | "upper" | "head"): number[] {
  if (def.position !== "standing" && def.position !== "seated") return FLOOR_POINTS;
  if (framing === "head") return [LM.nose, LM.leftShoulder, LM.rightShoulder];
  if (framing === "upper") return TRUNK;
  return [...TRUNK, ...(def.position === "seated" ? [LM.leftKnee, LM.rightKnee] : LOWER)];
}

/** Landmarks used only by form checks: not boxed for counting and not required by the exercise's metric. */
export function formPoints(def: ExerciseDefinition, counting: number[]): number[] {
  const needed = new Set([...counting, ...both(def, def.required)]);
  const all = new Set<number>();
  for (const f of def.faults) if (f.uses) for (const i of both(def, f.uses)) all.add(i);
  return [...all].filter((i) => !needed.has(i)).sort((a, b) => a - b);
}

/** Out of frame: low presence, or outside the widened box. Returns the edge it is out at, or null if in frame. */
export function outAt(f: PoseFrame, i: number, position: Position, slack = BOX_SLACK): Edge | "unseen" | null {
  const p = f.image[i];
  if (!p) return "unseen";
  const b = framingBox(position);
  const over: [Edge, number][] = [
    ["top", b.y0 - slack - p.y],
    ["bottom", p.y - (b.y1 + slack)],
    ["left", b.x0 - slack - p.x],
    ["right", p.x - (b.x1 + slack)],
  ];
  const worst = over.reduce((a, c) => (c[1] > a[1] ? c : a));
  if (worst[1] > 0) return worst[0];
  if ((p.presence ?? 1) < PRESENCE_MIN) return "unseen";
  return null;
}

/** Start-only: counting ankles lower than `room` (image y), as a framing issue; null when there is room or no ankle counts. */
export function footRoomIssue(f: PoseFrame, points: number[], room: number, view: "front" | "side"): FramingIssue | null {
  const low = points.filter((i) => (i === LM.leftAnkle || i === LM.rightAnkle) && (f.image[i]?.y ?? 0) > room);
  return low.length ? { missing: low, edges: ["bottom"], view, room: true } : null;
}

/**
 * Start-only toe check (final attempt, 1 Jan 2027; bench/results/2027-01-01-toe-check on feat/sprint-3c-corrective): both toe
 * points must be scored as present by the model (PRESENCE_MIN, a separate output from the position) and lie inside the
 * picture, with no slack. The ankles alone read as in view when the feet are cut off. Null when both are seen.
 */
export function toesIssue(f: PoseFrame, view: "front" | "side"): FramingIssue | null {
  const unseen = [LM.leftFootIndex, LM.rightFootIndex].filter((i) => { const p = f.image[i]; return !p || (p.presence ?? 1) < PRESENCE_MIN || p.y > 1; });
  return unseen.length ? { missing: unseen, edges: ["bottom"], view } : null;
}

/** Null when every point is in frame; otherwise what is out and where. */
export function framingIssue(f: PoseFrame, points: number[], position: Position, view: "front" | "side"): FramingIssue | null {
  const missing: number[] = [];
  const edges = new Set<Edge>();
  for (const i of points) {
    const e = outAt(f, i, position);
    if (e === null) continue;
    missing.push(i);
    // A point the model places inside the picture but scores as absent (side-on crop): legs are cut at the bottom,
    // shoulders at the top.
    edges.add(e === "unseen" ? (i >= LM.leftHip ? "bottom" : "top") : e);
  }
  if (!missing.length) return null;
  const order: Edge[] = ["top", "bottom", "left", "right"];
  return { missing, edges: order.filter((e) => edges.has(e)), view };
}

/** Same issue for guidance purposes (same edges and same body parts). */
export function sameIssue(a: FramingIssue | null, b: FramingIssue | null): boolean {
  if (!a || !b) return a === b;
  return a.edges.join() === b.edges.join() && bodyPartNames(a.missing, "en") === bodyPartNames(b.missing, "en");
}

const t = (en: string, hi: string): LocalisedText => ({ en, hi });

/**
 * What to say: which part is out and which way to move. The phone stays upright (the app checks that), so vertical
 * fixes are "step back" or moving the phone higher or lower. Image left is the person's right when they face the camera.
 */
export function framingText(issue: FramingIssue): LocalisedText {
  const en = bodyPartNames(issue.missing, "en") || "body";
  const hi = bodyPartNames(issue.missing, "hi") || "शरीर";
  const has = (e: Edge) => issue.edges.includes(e);
  if (issue.room)
    return t("Your feet are too close to the bottom of the picture. Step back a little, or put the phone a little lower.", "आपके पैर तस्वीर के निचले किनारे के बहुत पास हैं। थोड़ा पीछे जाइए, या फ़ोन थोड़ा नीचे रखिए।");
  if ((has("top") && has("bottom")) || (has("left") && has("right")))
    return t("You're too close for me to see all of you. Step back a little.", "आप फ़ोन के बहुत पास हैं, पूरे नहीं दिख रहे। थोड़ा पीछे जाइए।");
  if (has("bottom"))
    return t(`I can't see your ${en}. Step back, or put the phone a little lower.`, `मुझे आपके ${hi} नहीं दिख रहे। थोड़ा पीछे जाइए, या फ़ोन थोड़ा नीचे रखिए।`);
  if (has("top"))
    return t(`Your ${en} are cut off at the top. Step back, or put the phone a little higher.`, `आपके ${hi} ऊपर से कट रहे हैं। थोड़ा पीछे जाइए, या फ़ोन थोड़ा ऊँचा रखिए।`);
  if (issue.view === "front")
    return has("left")
      ? t("Move a little to your left.", "थोड़ा अपनी बाईं ओर जाइए।")
      : t("Move a little to your right.", "थोड़ा अपनी दाईं ओर जाइए।");
  return t("Move into the middle of the picture.", "तस्वीर के बीच में आइए।");
}

/**
 * D-FB-2 (7 Dec 2026): what the set-up checklist asks for, named by the counting landmarks (the head is not needed for
 * upright exercises; experimental only, QI Spine sign-off pending). Floor exercises keep the whole body.
 */
export function framingLabel(def: ExerciseDefinition, framing: "full" | "upper" | "head"): LocalisedText {
  if (def.position !== "standing" && def.position !== "seated") return t("Whole body in view", "पूरा शरीर कैमरे में");
  if (framing === "head") return t("Head and shoulders in view", "सिर और कंधे कैमरे में");
  if (framing === "upper") return t("Shoulders and hips in view", "कंधे और कूल्हे कैमरे में");
  return def.position === "seated"
    ? t("Shoulders to knees in view", "कंधों से घुटनों तक कैमरे में")
    : t("Shoulders to feet in view", "कंधों से पैरों तक कैमरे में");
}

/** D-FB-2: the "Remember" line about where to stand, matching framingLabel. */
export function framingInstruction(def: ExerciseDefinition, framing: "full" | "upper" | "head"): LocalisedText {
  const end = t(" Counting starts when the edge of the screen turns green.", " स्क्रीन का किनारा हरा होने पर गिनती शुरू होगी।");
  if (def.position !== "standing" && def.position !== "seated")
    return t(`Lie where the camera sees all of you, head to feet.${end.en}`, `ऐसे लेटिए कि आप कैमरे में पूरे दिखें, सिर से पैर तक।${end.hi}`);
  const verb = def.position === "seated" ? t("Sit", "बैठिए") : t("Stand", "खड़े होइए");
  const parts =
    framing === "head"
      ? t("so it sees your head and shoulders", "ताकि आपका सिर और कंधे कैमरे में दिखें")
      : framing === "upper"
      ? t("so it sees your shoulders and hips", "ताकि आपके कंधे और कूल्हे कैमरे में दिखें")
      : def.position === "seated"
        ? t("so it sees you from your shoulders to your knees", "ताकि कंधों से घुटनों तक आप कैमरे में दिखें")
        : t("so it sees you from your shoulders to your feet", "ताकि कंधों से पैरों तक आप कैमरे में दिखें");
  return t(`${verb.en} in front of the phone ${parts.en}.${end.en}`, `फ़ोन के सामने ${verb.hi}, ${parts.hi}।${end.hi}`);
}
