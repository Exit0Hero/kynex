/**
 * The eleven exercises that used to be tap-counted video exercises (11 Dec 2026), now counted by the camera (the project head,
 * 17 Dec 2026: "All exercises will be tracked via the camera. Nothing will be done with the phone tap"). The words are the
 * videos' own voice-over (video-text.ts), unchanged. The numbers are DRAFT starting values taken from the movements in the
 * videos, not yet checked on a person or a phone; the rep rule is the blanket one (the first rep sets the person's range, a rep counts from half
 * of it, form is only a note, nothing ever resets). Draft rules: docs/body-tracking/camera-rules-for-the-15-video-exercises-18-dec.md.
 * Held back (the head, 18 Dec: the videos are being redone): breathing, pelvic tilts, gluteus medius and minimus.
 */
import { img, imgToCm, mid2, tilt, torso2 } from "../geometry.ts";
import { LM } from "../landmarks.ts";
import type { ExerciseDefinition, FaultRule } from "../types.ts";
import { armElevation, elbowBent, joint, kneeBent, leaningBack, leaningForward, mean, req, reqBoth, t, trunkFromVertical, trunkSideLean } from "./helpers.ts";
import { squat } from "./lower.ts";
import { VIDEO_TEXT } from "./video-text.ts";

const base = (id: string, view: "front" | "side", tags: string[]) => {
  const v = VIDEO_TEXT[id]!;
  return {
    id,
    name: v.name,
    region: v.region,
    tags: ["video", ...tags],
    view,
    position: v.position,
    kind: v.kind,
    laterality: v.laterality,
    summary: v.summary,
    setup: v.setup,
    steps: v.steps,
    precautions: [] as ExerciseDefinition["precautions"],
    dose: v.dose,
    calibration: "draft" as const,
  };
};

/*
 * Form checks for these exercises (28 Dec 2026, after the phone test: wrong form was counted with no word, because none
 * had a form check). Form never stops a rep from counting; a check only adds a note and a tip. Every limit below is a
 * DRAFT for the physio to review: chosen from the movements in the videos, not measured on people.
 */
/** Wall push-ups: the hands are well above shoulder height (draft: more than 35% of the trunk length above the shoulder). */
const handsHigh: FaultRule = {
  id: "hands-high",
  uses: req("Shoulder", "Wrist", "Hip"),
  message: t("Your hands are a little high", "हाथ थोड़े ऊपर हैं"),
  cue: t("Try placing your hands at shoulder height", "कोशिश कीजिए कि हाथ कंधे की ऊँचाई पर रहें"),
  severity: "minor",
  phase: "active",
  test: (f, s) => img(f, LM[`${s}Shoulder`]).y - img(f, LM[`${s}Wrist`]).y > 0.35 * torso2(f),
};
/** Wall push-ups: one hand is much higher than the other (draft: more than 30% of the trunk length apart). */
const handsUneven: FaultRule = {
  id: "hands-uneven",
  uses: () => [LM.leftWrist, LM.rightWrist, LM.leftShoulder, LM.leftHip],
  message: t("Your hands are at different heights", "दोनों हाथ अलग-अलग ऊँचाई पर हैं"),
  cue: t("Try placing both hands at the same height", "कोशिश कीजिए कि दोनों हाथ एक ही ऊँचाई पर रहें"),
  severity: "minor",
  phase: "active",
  test: (f) => Math.abs(img(f, LM.leftWrist).y - img(f, LM.rightWrist).y) > 0.3 * torso2(f),
};
/** Wall push-ups: the body is not in one line from shoulder to ankle (draft: shoulder-hip-ankle under 155 degrees). */
const bodyNotStraight: FaultRule = {
  id: "body-not-straight",
  uses: req("Shoulder", "Hip", "Ankle"),
  message: t("Your body is bending a little at the hips", "बॉडी हिप्स से थोड़ी मुड़ रही है"),
  cue: t("Try keeping your body in one straight line", "कोशिश कीजिए कि बॉडी एक सीधी लाइन में रहे"),
  severity: "minor",
  phase: "active",
  test: (f, s) => (joint(f, s, "Shoulder", "Hip", "Ankle") ?? 180) < 155,
};
/** On all fours: the back tips (draft: shoulders-to-hips line more than 20 degrees off level), as in bird dog. */
const backNotFlat: FaultRule = {
  id: "back-not-flat",
  uses: req("Shoulder", "Hip"),
  message: t("Your back is a little uneven", "पीठ थोड़ी ऊपर-नीचे है"),
  cue: t("Try keeping your back flat, like a table", "कोशिश कीजिए कि पीठ मेज़ की तरह सीधी रहे"),
  severity: "minor",
  phase: "active",
  test: (f) => Math.abs(tilt(mid2(img(f, LM.leftShoulder), img(f, LM.rightShoulder)), mid2(img(f, LM.leftHip), img(f, LM.rightHip)))) > 20,
};
/** Arms up the wall: one shoulder lifts toward the ear (draft: shoulder line more than 8 degrees off level), as in the neck side bend. */
const shoulderHike: FaultRule = {
  id: "shoulder-hike",
  uses: () => [LM.leftShoulder, LM.rightShoulder],
  message: t("Your shoulder is lifting a little", "कंधा थोड़ा ऊपर उठ रहा है"),
  cue: t("Try keeping your shoulders level", "कोशिश कीजिए कि कंधे बराबर रहें"),
  severity: "minor",
  phase: "active",
  test: (f) => Math.abs(tilt(img(f, LM.leftShoulder), img(f, LM.rightShoulder))) > 8,
};

/** Squats on a foam pad: the existing front-view squat rule (knee angle 168 to 100), with the squat's own form notes. */
export const squatsFoamPad: ExerciseDefinition = { ...squat, ...base("squats-foam-pad", "front", ["strength", "balance"]) };

/** Ball squats against a wall, seen from the side: knee angle on the side nearest the camera. */
export const ballSquats: ExerciseDefinition = {
  ...base("ball-squats", "side", ["strength"]),
  required: req("Shoulder", "Hip", "Knee", "Ankle"),
  metric: { label: "Knee flexion", unit: "deg", compute: (f, s) => joint(f, s, "Hip", "Knee", "Ankle") },
  reps: { rest: 168, target: 100, minRepMs: 900, restAdapt: 20 },
  faults: [leaningForward(25)],
};

/** Wall push-ups, from the side: the elbow bends and straightens (165 to 95 degrees). */
export const wallPushUps: ExerciseDefinition = {
  ...base("wall-push-ups", "side", ["strength", "shoulder"]),
  required: req("Shoulder", "Elbow", "Wrist"),
  metric: { label: "Elbow flexion", unit: "deg", compute: (f, s) => joint(f, s, "Shoulder", "Elbow", "Wrist") },
  reps: { rest: 165, target: 95, minRepMs: 900 },
  faults: [handsHigh, handsUneven, bodyNotStraight],
};

/** Glute lifts on all fours, from the side: the hip angle opens as the thigh comes level with the back. */
export const glutesAllFours: ExerciseDefinition = {
  ...base("glutes-all-fours-foam-pads", "side", ["strength", "hip", "back-pain"]),
  required: (s) => [LM.leftShoulder, LM.rightShoulder, LM.leftHip, LM.rightHip, LM[`${s}Knee`]],
  metric: { label: "Hip extension", unit: "deg", compute: (f, s) => joint(f, s, "Shoulder", "Hip", "Knee") },
  reps: { rest: 90, target: 170, holdMs: 500, minRepMs: 1000 },
  faults: [backNotFlat],
};

/** Lower trapezius against the wall with a band: both arms slide up into a Y (arm raise 40 to 150 degrees). */
export const lowerTrapsWallBand: ExerciseDefinition = {
  ...base("lower-traps-wall-band", "front", ["shoulder", "posture"]),
  required: reqBoth("Shoulder", "Elbow", "Hip"),
  metric: { label: "Arm raise", unit: "deg", compute: (f) => mean(armElevation(f, "left"), armElevation(f, "right")) },
  reps: { rest: 40, target: 150, minRepMs: 1000 },
  faults: [shoulderHike, trunkSideLean(10)],
};

/** Lower trapezius on the ball, lying on the tummy, from the side: both arms lift into a Y. */
export const lowerTrapsBall: ExerciseDefinition = {
  ...base("lower-traps-ball", "side", ["shoulder", "posture"]),
  required: req("Shoulder", "Elbow", "Hip"),
  metric: { label: "Arm raise", unit: "deg", compute: (f, s) => armElevation(f, s) },
  reps: { rest: 70, target: 150, holdMs: 500, minRepMs: 1000 },
  faults: [elbowBent(140)],
};

/** Lat pull-downs with a light band, from the side: straight arms pulled from in front down to the hips. */
export const latsLightBand: ExerciseDefinition = {
  ...base("lats-light-band", "side", ["back", "posture"]),
  required: req("Shoulder", "Elbow", "Hip"),
  metric: { label: "Arm to trunk", unit: "deg", compute: (f, s) => armElevation(f, s) },
  reps: { rest: 90, target: 15, minRepMs: 1000 },
  faults: [elbowBent(140), leaningBack(12)],
};

/** Rows with a medium band, from the side: the elbows are pulled back past the body. */
export const rowsMediumBand: ExerciseDefinition = {
  ...base("rows-medium-band", "side", ["back", "posture"]),
  required: req("Shoulder", "Elbow", "Hip"),
  metric: { label: "Arm to trunk", unit: "deg", compute: (f, s) => armElevation(f, s) },
  reps: { rest: 90, target: 25, minRepMs: 1000 },
  faults: [leaningBack(12)],
};

/** Sideways gap between the ankles in centimetres (the torso is the ruler), from the front; null when it cannot be measured. */
function ankleGapCm(f: Parameters<typeof img>[0]): number | null {
  const cm = imgToCm(f, Math.abs(img(f, LM.leftAnkle).x - img(f, LM.rightAnkle).x));
  return Number.isFinite(cm) ? cm : null;
}

/** Side walking, from the front: one sideways step out and the feet brought together again. */
export const sideWalking: ExerciseDefinition = {
  ...base("side-walking", "front", ["hip", "balance"]),
  required: reqBoth("Hip", "Knee", "Ankle"),
  metric: { label: "Ankle gap", unit: "cm", compute: (f) => ankleGapCm(f) },
  reps: { rest: 28, target: 58, restAdapt: 10, minRepMs: 700 },
  faults: [trunkSideLean(12)],
};

/** Corner stretch, from the side: the chest leans toward the corner and is held. Time adds up and never restarts. */
export const cornerStretch: ExerciseDefinition = {
  ...base("corner-stretch", "side", ["shoulder", "posture"]),
  required: req("Shoulder", "Hip", "Ankle"),
  metric: { label: "Lean forward", unit: "deg", compute: (f) => trunkFromVertical(f) },
  hold: { threshold: 12, comparator: "gte", targetSeconds: 10 },
  faults: [],
};

/** Hamstring stretch with a belt, lying on the back, from the side: the raised leg is held up. */
export const hamstringStretchBelt: ExerciseDefinition = {
  ...base("hamstring-stretch-belt", "side", ["hamstring", "flexibility"]),
  required: req("Shoulder", "Hip", "Knee", "Ankle"),
  metric: { label: "Hip angle", unit: "deg", compute: (f, s) => joint(f, s, "Shoulder", "Hip", "Knee") },
  hold: { threshold: 110, comparator: "lte", targetSeconds: 10 },
  faults: [kneeBent(150)],
};

export const videoMovedExercises = [
  squatsFoamPad,
  ballSquats,
  wallPushUps,
  glutesAllFours,
  lowerTrapsWallBand,
  lowerTrapsBall,
  latsLightBand,
  rowsMediumBand,
  sideWalking,
  cornerStretch,
  hamstringStretchBelt,
];
