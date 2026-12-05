import { angle2, angle3, facing, finite, fromVertical, img, imgS, mid2, mid3, signedLean, tilt, wld, wldS } from "../geometry.ts";
import { idx, LM, otherSide, type Side, type SidedJoint } from "../landmarks.ts";
import type { FaultRule, LocalisedText, PoseFrame } from "../types.ts";

export const t = (en: string, hi: string): LocalisedText => ({ en, hi });

/** Landmark ids for the given joints on one side. */
export const req =
  (...joints: SidedJoint[]) =>
  (side: Side): number[] =>
    joints.map((j) => idx(side, j));

/** Landmark ids for the given joints on both sides. */
export const reqBoth =
  (...joints: SidedJoint[]) =>
  (): number[] =>
    joints.flatMap((j) => [idx("left", j), idx("right", j)]);

/** 3D joint angle a-b-c on one side using world landmarks. */
export function joint(f: PoseFrame, side: Side, a: SidedJoint, b: SidedJoint, c: SidedJoint): number | null {
  return finite(angle3(wldS(f, side, a), wldS(f, side, b), wldS(f, side, c)));
}

/**
 * Joint angle a-b-c on one side in the image plane (aspect-corrected). For side-view exercises
 * the limb moves and bends in the image plane, so this is the faithful straightness measure:
 * a straight limb stays straight under any projection, while MediaPipe's world depth is its
 * least reliable axis. On a real side-view shoulder-flexion recording, visibly straight arms read
 * a median of ~143 deg in 3D at the top of each rep, vs ~159 deg in the image plane.
 */
export function jointImage(f: PoseFrame, side: Side, a: SidedJoint, b: SidedJoint, c: SidedJoint): number | null {
  return finite(angle2(imgS(f, side, a), imgS(f, side, b), imgS(f, side, c)));
}

/**
 * Arm elevation: angle between the upper arm (shoulder -> elbow) and the trunk midline
 * (shoulder-mid -> hip-mid), in 3D. 0 = arm by the side, 180 = straight overhead.
 * Clinically this is the reference for shoulder flexion/abduction goniometry.
 */
export function armElevation(f: PoseFrame, side: Side): number | null {
  const sh = wldS(f, side, "Shoulder");
  const el = wldS(f, side, "Elbow");
  const sm = mid3(wld(f, LM.leftShoulder), wld(f, LM.rightShoulder));
  const hm = mid3(wld(f, LM.leftHip), wld(f, LM.rightHip));
  const down = { x: sh.x + (hm.x - sm.x), y: sh.y + (hm.y - sm.y), z: sh.z + (hm.z - sm.z) };
  return finite(angle3(el, sh, down));
}

/**
 * Arm elevation in the image plane (upper arm vs trunk midline, aspect-corrected), for side-view
 * exercises whose movement is in the sagittal plane, i.e. the image plane. Turning the body about
 * the vertical axis leaves 0/90/180 deg unchanged in projection and only slightly compresses the
 * angles in between. On a real side-view recording, peak elevation per rep from three MediaPipe
 * models (lite/full/heavy) agreed to 7.5 deg on average in the image plane vs 25.5 deg in 3D
 * (heavy read 132-146 deg for visibly overhead arms). Not validated against a goniometer.
 */
export function armElevationImage(f: PoseFrame, side: Side): number | null {
  const sh = imgS(f, side, "Shoulder");
  const el = imgS(f, side, "Elbow");
  const sm = mid2(img(f, LM.leftShoulder), img(f, LM.rightShoulder));
  const hm = mid2(img(f, LM.leftHip), img(f, LM.rightHip));
  return finite(angle2(el, sh, { x: sh.x + (hm.x - sm.x), y: sh.y + (hm.y - sm.y) }));
}

export const mean = (...xs: (number | null)[]): number | null => {
  const v = xs.filter((x): x is number => x !== null && Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

/** Trunk (hip-mid -> shoulder-mid) inclination from vertical in the image, degrees. */
export function trunkFromVertical(f: PoseFrame): number {
  const s = mid2(img(f, LM.leftShoulder), img(f, LM.rightShoulder));
  const h = mid2(img(f, LM.leftHip), img(f, LM.rightHip));
  return fromVertical(h, s);
}

/** Trunk lean in the image, signed, degrees (positive = shoulders toward image right). */
export function trunkLean(f: PoseFrame): number {
  const s = mid2(img(f, LM.leftShoulder), img(f, LM.rightShoulder));
  const h = mid2(img(f, LM.leftHip), img(f, LM.rightHip));
  return signedLean(h, s);
}

/**
 * Side-view trunk lean relative to the direction the person faces.
 * Positive = leaning forward, negative = leaning back.
 */
export function trunkForward(f: PoseFrame): number {
  return trunkLean(f) * facing(f);
}

/** Side-view inclination of a segment (from -> to) relative to facing. Positive = toward the front. */
export function segmentForward(f: PoseFrame, from: number, to: number): number {
  return signedLean(img(f, from), img(f, to)) * facing(f);
}

export function shoulderTilt(f: PoseFrame): number {
  return tilt(img(f, LM.leftShoulder), img(f, LM.rightShoulder));
}

export function hipMid3(f: PoseFrame) {
  return mid3(wld(f, LM.leftHip), wld(f, LM.rightHip));
}

export { imgS, wldS, otherSide };

/* ---------------- Re-usable fault rules ---------------- */

/** `plane: "image"` for side-view exercises: the bend happens in the image plane (see jointImage). */
export const elbowBent = (minDeg = 145, plane: "world" | "image" = "world"): FaultRule => ({
  id: "elbow-bent",
  message: t("Elbow is bending", "कोहनी मुड़ रही है"),
  cue: t("Keep your elbow straight", "कोहनी सीधी रखिए"),
  severity: "minor",
  phase: "active",
  test: (f, s) => ((plane === "image" ? jointImage : joint)(f, s, "Shoulder", "Elbow", "Wrist") ?? 180) < minDeg,
  uses: req("Shoulder", "Elbow", "Wrist"),
});

/**
 * `plane: "image"` for side-view standing exercises: knee flexion happens in the image plane. On a real
 * side-view recording (licensed squat video, 3 pose models) visibly straight standing legs read
 * 155-157 deg in 3D on the full model (100% of straight-standing frames below 160) vs 166-175 deg in
 * the image plane (0%), while a genuine bend (~140 deg) read below 150 in the image plane on every model.
 */
export const kneeBent = (minDeg = 155, plane: "world" | "image" = "world"): FaultRule => ({
  id: "knee-bent",
  message: t("Knee is bending", "घुटना मुड़ रहा है"),
  cue: t("Keep your knee straight", "घुटना सीधा रखिए"),
  severity: "minor",
  phase: "active",
  test: (f, s) => ((plane === "image" ? jointImage : joint)(f, s, "Hip", "Knee", "Ankle") ?? 180) < minDeg,
  uses: req("Hip", "Knee", "Ankle"),
});

export const bothKneesBent = (minDeg = 155): FaultRule => ({
  id: "knees-bent",
  message: t("Knees are bending", "घुटने मुड़ रहे हैं"),
  cue: t("Keep your knees straight", "घुटने सीधे रखिए"),
  severity: "minor",
  phase: "active",
  test: (f) =>
    (joint(f, "left", "Hip", "Knee", "Ankle") ?? 180) < minDeg ||
    (joint(f, "right", "Hip", "Knee", "Ankle") ?? 180) < minDeg,
  uses: reqBoth("Hip", "Knee", "Ankle"),
});

export const trunkSideLean = (maxDeg = 10): FaultRule => ({
  id: "trunk-side-lean",
  uses: () => [LM.leftShoulder, LM.rightShoulder, LM.rightHip, LM.leftHip],
  message: t("Body is leaning to the side", "शरीर एक तरफ़ झुक रहा है"),
  cue: t("Stay tall, don't lean", "सीधे खड़े रहिए, झुकिए मत"),
  severity: "minor",
  phase: "active",
  test: (f) => Math.abs(trunkLean(f)) > maxDeg,
});

export const leaningBack = (maxDeg = 12): FaultRule => ({
  id: "leaning-back",
  uses: req("Shoulder", "Hip"),
  message: t("Leaning backwards", "पीछे की ओर झुक रहे हैं"),
  cue: t("Don't lean back, keep your ribs down", "पीछे मत झुकिए, पसलियाँ नीचे रखिए"),
  severity: "minor",
  phase: "active",
  test: (f) => trunkForward(f) < -maxDeg,
});

export const leaningForward = (maxDeg = 20): FaultRule => ({
  id: "leaning-forward",
  uses: req("Shoulder", "Hip"),
  message: t("Leaning too far forward", "बहुत आगे झुक रहे हैं"),
  cue: t("Keep your chest up", "छाती ऊपर रखिए"),
  severity: "minor",
  phase: "active",
  test: (f) => trunkForward(f) > maxDeg,
});

export { trunkFromVertical as trunkInclination };
