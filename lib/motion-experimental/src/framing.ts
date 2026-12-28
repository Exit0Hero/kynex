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

export type Edge = "top" | "bottom" | "left" | "right";

/** Why the person is not in place: the counting landmarks that are out, and which edges they are out at. */
export interface FramingIssue {
  missing: number[];
  edges: Edge[];
  /** The exercise's camera view, so guidance can say left/right only when the person faces the camera. */
  view: "front" | "side";
}

/** The on-screen box (camera-image coordinates, 0..1). Same box as before fix 2.2. */
export function framingBox(position: Position): { x0: number; y0: number; x1: number; y1: number } {
  return position === "standing" || position === "seated"
    ? { x0: 0.06, y0: 0.02, x1: 0.94, y1: 0.98 }
    : { x0: 0.02, y0: 0.12, x1: 0.98, y1: 0.98 };
}

const TRUNK: number[] = [LM.leftShoulder, LM.rightShoulder, LM.leftHip, LM.rightHip];
const LOWER: number[] = [LM.leftKnee, LM.rightKnee, LM.leftAnkle, LM.rightAnkle];
/**
 * Floor exercises: shoulders to feet. The head is not needed for counting (the project head, 17 Dec and 28 Dec 2026:
 * "let's not be very restrictive"), so it is no longer a reason to keep someone out of place.
 */
const FLOOR_POINTS = [...TRUNK, ...LOWER];

const both = (def: ExerciseDefinition, ids: (side: "left" | "right") => number[]) => [...new Set([...ids("left"), ...ids("right")])];

/**
 * Landmarks that must be in frame for counting. Upright exercises: the pre-2.2 box points without the head, i.e.
 * shoulders and hips ("upper", chosen per exercise by framingFor), plus knees and ankles ("full"; seated: knees).
 * Arms are not boxed: the tracker's visibility gate checks them, as before.
 * 17 Dec 2026 (head): only the body parts the exercise tracks need to be visible, so for an "upper" exercise the
 * hips are boxed only when the exercise's required landmarks include them (neck exercises: shoulders only).
 */
export function countingPoints(def: ExerciseDefinition, framing: "full" | "upper"): number[] {
  if (def.position !== "standing" && def.position !== "seated") return FLOOR_POINTS;
  if (framing === "upper") {
    const need = new Set([...def.required("left"), ...def.required("right")]);
    const hips = need.has(LM.leftHip) || need.has(LM.rightHip);
    return hips ? TRUNK : [LM.leftShoulder, LM.rightShoulder];
  }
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
  if ((has("top") && has("bottom")) || (has("left") && has("right")))
    return t("You're a little close to the phone, so I can't see all of you. Could you step back?", "आप फ़ोन के थोड़ा पास हैं, इसलिए आप पूरे नहीं दिख रहे। क्या आप थोड़ा पीछे आ सकते हैं?");
  if (has("bottom"))
    return t(`I can't quite see your ${en}. Could you step back, or put the phone a little lower?`, hi === "सिर" ? "मुझे आपका सिर ठीक से नहीं दिख रहा। क्या आप थोड़ा पीछे आ सकते हैं, या फ़ोन थोड़ा नीचे रख सकते हैं?" : `मुझे आपके ${hi} ठीक से नहीं दिख रहे। क्या आप थोड़ा पीछे आ सकते हैं, या फ़ोन थोड़ा नीचे रख सकते हैं?`);
  if (has("top"))
    return t(`Your ${en} are cut off at the top. Could you step back, or put the phone a little higher?`, hi === "सिर" ? "आपका सिर ऊपर से कट रहा है। क्या आप थोड़ा पीछे आ सकते हैं, या फ़ोन थोड़ा ऊँचा रख सकते हैं?" : `आपके ${hi} ऊपर से कट रहे हैं। क्या आप थोड़ा पीछे आ सकते हैं, या फ़ोन थोड़ा ऊँचा रख सकते हैं?`);
  if (issue.view === "front")
    return has("left")
      ? t("A little to your left, please.", "थोड़ा अपनी लेफ़्ट तरफ़ आ जाइए।")
      : t("A little to your right, please.", "थोड़ा अपनी राइट तरफ़ आ जाइए।");
  return t("Could you move to the middle of the picture?", "क्या आप तस्वीर के बीच में आ सकते हैं?");
}

/**
 * D-FB-2 (7 Dec 2026): what the set-up checklist asks for, named by the counting landmarks (the head is not needed for
 * upright exercises; experimental only, QI Spine sign-off pending). Floor exercises keep the whole body.
 */
export function framingLabel(def: ExerciseDefinition, framing: "full" | "upper"): LocalisedText {
  if (def.position !== "standing" && def.position !== "seated") return t("Shoulders to feet in view", "कंधों से पैरों तक कैमरे में");
  if (framing === "upper") return t("Shoulders and hips in view", "कंधे और हिप्स कैमरे में");
  return def.position === "seated"
    ? t("Shoulders to knees in view", "कंधे से घुटने तक कैमरे में")
    : t("Shoulders to feet in view", "कंधों से पैरों तक कैमरे में");
}

/** D-FB-2: the "Remember" line about where to stand, matching framingLabel. */
export function framingInstruction(def: ExerciseDefinition, framing: "full" | "upper"): LocalisedText {
  const end = t(" Counting starts when the edge of the screen turns green.", " स्क्रीन का किनारा हरा होने पर गिनती शुरू होगी।");
  if (def.position !== "standing" && def.position !== "seated")
    return t(`Lie where the camera sees you from your shoulders to your feet.${end.en}`, `ऐसे लेटिए कि आप कैमरे में कंधों से पैरों तक दिखें।${end.hi}`);
  const verb = def.position === "seated" ? t("Sit", "बैठिए") : t("Stand", "खड़े होइए");
  const parts =
    framing === "upper"
      ? t("so it sees your shoulders and hips", "ताकि आपके कंधे और हिप्स कैमरे में दिखें")
      : def.position === "seated"
        ? t("so it sees you from your shoulders to your knees", "ताकि कंधे से घुटने तक आप कैमरे में दिखें")
        : t("so it sees you from your shoulders to your feet", "ताकि कंधों से पैरों तक आप कैमरे में दिखें");
  return t(`${verb.en} in front of the phone ${parts.en}.${end.en}`, `फ़ोन के सामने ${verb.hi}, ${parts.hi}।${end.hi}`);
}

/**
 * In the right place (28 Dec 2026, the project head: "the app needs to smartly understand the person is within the frame
 * and the green highlight and sound needs to play"). Judged from what the camera sees, never from a distance in metres:
 * the parts the exercise counts with are in the picture and not cut off at an edge, the body is large enough to measure,
 * it faces the right way, it is in the exercise's starting posture, and it has been steady for a moment.
 * When it is not right there is ONE reason, the one that helps most, in this order.
 */
export type PlaceReason = "too-close" | "not-in-view" | "too-far" | "turn-side" | "face-camera" | "get-in-position" | "hold-still";
export interface PlaceState {
  /** In the right place: the green edge and the "in place" sound. */
  ok: boolean;
  /** Why not (null when in place, or while everything is right and the steady moment is running). */
  reason: PlaceReason | null;
  /** For "too-close" and "not-in-view": the counting landmarks that are out of the picture. */
  parts: number[];
}
/**
 * Large enough to measure: the trunk (shoulders to hips; for an exercise that does not track the hips, the shoulder
 * width) must be at least this share of the picture's height. DRAFT engineering value: below it the pose model's joints
 * jitter by more than a small movement. Once in place a little smaller is allowed, so the green does not flicker.
 */
export const MIN_BODY_SIZE = 0.09;
/** Steady: while the "in place" moment runs, the body may drift by no more than this share of its own size. */
export const STEADY_DRIFT = 0.25;

/** The body's size in the picture (share of the picture height) and its centre, from the shoulders and hips. */
export function bodyInPicture(f: PoseFrame, withHips: boolean): { size: number; x: number; y: number } | null {
  const a = f.aspect || 1;
  const ls = f.image[LM.leftShoulder], rs = f.image[LM.rightShoulder], lh = f.image[LM.leftHip], rh = f.image[LM.rightHip];
  if (!ls || !rs) return null;
  const sx = ((ls.x + rs.x) / 2) * a, sy = (ls.y + rs.y) / 2;
  if (!withHips || !lh || !rh) return { size: Math.hypot((ls.x - rs.x) * a, ls.y - rs.y), x: sx, y: sy };
  const hx = ((lh.x + rh.x) / 2) * a, hy = (lh.y + rh.y) / 2;
  return { size: Math.hypot(sx - hx, sy - hy), x: (sx + hx) / 2, y: (sy + hy) / 2 };
}

const PLACE_LINES: Record<Exclude<PlaceReason, "too-close" | "not-in-view">, LocalisedText> = {
  "too-far": t("You're a little far from the phone. Could you come a little closer?", "आप फ़ोन से थोड़ा दूर हैं। क्या आप थोड़ा पास आ सकते हैं?"),
  "turn-side": t("Could you turn a little sideways to the camera?", "क्या आप थोड़ा साइड में घूम सकते हैं?"),
  "face-camera": t("Could you face the camera, please?", "क्या आप कैमरे की तरफ़ मुँह कर सकते हैं?"),
  "get-in-position": t("Let's get you back into place, take your time.", "चलिए, आराम से अपनी पोज़िशन में आ जाइए।"),
  "hold-still": t("Stay just as you are for a moment, please.", "एक पल ऐसे ही रुकिए, हिलिए मत।"),
};
/** The words for a reason: the same on screen and in the coach's voice. Nothing about metres. */
export function placeText(reason: PlaceReason, issue: FramingIssue | null): LocalisedText {
  if (reason === "too-close" || reason === "not-in-view") return issue ? framingText(issue) : t("I can't see all of you yet. Could you move back a little?", "आप अभी पूरे नहीं दिख रहे। क्या थोड़ा पीछे आ सकते हैं?");
  return PLACE_LINES[reason];
}
