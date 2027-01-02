import { angle2, dist2, facing, fromVertical, img, imgToCm, mid2, nearSide, torso2, wld } from "../geometry.ts";
import { idx, LM, otherSide, type Side } from "../landmarks.ts";
import type { ExerciseDefinition, PoseFrame } from "../types.ts";
import {
  joint,
  kneeBent,
  leaningBack,
  leaningForward,
  mean,
  req,
  reqBoth,
  segmentForward,
  t,
  trunkSideLean,
} from "./helpers.ts";

/** Knee angle (hip-knee-ankle) in the image plane on one side, for side-on views (degrees, 180 = straight). */
function knee2D(f: PoseFrame, side: Side): number | null {
  const v = angle2(img(f, idx(side, "Hip")), img(f, idx(side, "Knee")), img(f, idx(side, "Ankle")));
  return Number.isFinite(v) ? v : null;
}

export const sitToStand: ExerciseDefinition = {
  id: "sit-to-stand",
  name: t("Sit to stand", "बैठकर खड़े होना"),
  region: "knee",
  tags: ["strength", "function", "elderly", "assessment"],
  view: "side",
  position: "seated",
  kind: "reps",
  laterality: "bilateral",
  summary: t("Stand up from a chair and sit back down with control.", "कुर्सी से खड़े होइए और नियंत्रण से वापस बैठिए।"),
  setup: t("Sit on a firm chair side-on to the camera, feet flat, arms crossed.", "मज़बूत कुर्सी पर कैमरे की ओर बगल से बैठिए, पैर ज़मीन पर, बाँहें क्रॉस।"),
  steps: [
    t("Lean forward slightly and stand up fully.", "थोड़ा आगे झुककर पूरा खड़े होइए।"),
    t("Sit back down slowly.", "धीरे-धीरे वापस बैठिए।"),
  ],
  precautions: [t("Use a stable chair against a wall. Keep a support nearby if your balance is poor.", "दीवार से सटी स्थिर कुर्सी लीजिए। संतुलन कमज़ोर हो तो पास में सहारा रखिए।")],
  required: req("Shoulder", "Hip", "Knee", "Ankle"),
  metric: { label: "Knee extension", unit: "deg", compute: (f, s) => joint(f, s, "Hip", "Knee", "Ankle") },
  reps: { rest: 100, target: 165, minRepMs: 900 },
  faults: [
    {
      id: "pushing-on-legs",
      uses: (s) => [...req("Wrist", "Knee")(s), ...reqBoth("Shoulder", "Hip")()],
      message: t("Pushing up with the hands", "हाथों से धक्का देकर उठ रहे हैं"),
      cue: t("Try to stand without pushing on your legs", "पैरों पर हाथ से धक्का दिए बिना खड़े होने की कोशिश कीजिए"),
      severity: "minor",
      phase: "active",
      test: (f, s) => dist2(img(f, LM[`${s}Wrist`]), img(f, LM[`${s}Knee`])) < 0.25 * torso2(f),
    },
  ],
  dose: { sets: 1, reps: 10, restSeconds: 10 },
  calibration: "draft",
};

/**
 * FIX-10 (camera remediation): the 3D knee angle alone counted dancing as squats (it read 103 deg while the hips barely
 * dropped). A real squat brings the hips toward the ankles in the picture. Measured: hip-to-ankle distance (vertical, in
 * the picture) as a fraction of the standing value. Required: 60% of what the knee angle implies even with upright
 * shins (1 - cos(flexion / 2)), and never below 3% of leg length, far above standing-still noise (<= 0.7% measured).
 * Development data (bench/camera/inputs): real squats 0.39-0.40 at the deepest point; dance 0.06; standing and whole-body
 * bobbing <= 0.007. Engineering rule, not a clinical threshold.
 */
const legShortening = {
  label: "hip-to-ankle shortening",
  reference: (f: PoseFrame): number | null => {
    const d = mid2(img(f, LM.leftAnkle), img(f, LM.rightAnkle)).y - mid2(img(f, LM.leftHip), img(f, LM.rightHip)).y;
    return d > 0.02 ? d : null;
  },
  measure: (f: PoseFrame, standing: number): number | null => {
    const d = mid2(img(f, LM.leftAnkle), img(f, LM.rightAnkle)).y - mid2(img(f, LM.leftHip), img(f, LM.rightHip)).y;
    return Number.isFinite(d) && standing > 0 ? 1 - d / standing : null;
  },
  required: (kneeAngle: number): number => {
    const flex = Math.max(0, Math.min(150, 180 - kneeAngle)) * (Math.PI / 180);
    return Math.max(0.03, 0.6 * (1 - Math.cos(flex / 2)));
  },
};

export const squat: ExerciseDefinition = {
  id: "squat",
  name: t("Squat", "स्क्वाट"),
  region: "knee",
  tags: ["strength", "knee", "hip"],
  view: "front",
  position: "standing",
  kind: "reps",
  laterality: "bilateral",
  summary: t("Bend your knees and hips as if sitting back into a chair.", "घुटने और कूल्हे मोड़िए जैसे कुर्सी पर पीछे बैठ रहे हों।"),
  setup: t("Stand facing the camera, feet shoulder-width apart.", "कैमरे की ओर मुँह करके खड़े होइए, पैर कंधे जितनी दूरी पर।"),
  steps: [
    t("Push your hips back and bend your knees.", "कूल्हे पीछे धकेलिए और घुटने मोड़िए।"),
    t("Keep your knees in line with your toes.", "घुटने पैरों की उँगलियों की सीध में रखिए।"),
    t("Stand back up.", "वापस खड़े होइए।"),
  ],
  precautions: [t("Only go as low as is pain-free.", "केवल उतना नीचे जाइए जितना बिना दर्द हो।")],
  required: reqBoth("Shoulder", "Hip", "Knee", "Ankle"),
  // Phase 3: side-on, the near knee's bend lies in the picture plane, so it is measured in 2D (no monocular depth);
  // the far leg is hidden behind it. Knee-valgus and side-lean need the front view and are not judged side-on.
  sideView: { joints: ["Shoulder", "Hip", "Knee", "Ankle"], measure: (f, s) => knee2D(f, s), faults: [] },
  metric: {
    label: "Knee flexion",
    unit: "deg",
    compute: (f) => mean(joint(f, "left", "Hip", "Knee", "Ankle"), joint(f, "right", "Hip", "Knee", "Ankle")),
    perSide: (f, s) => joint(f, s, "Hip", "Knee", "Ankle"),
  },
  // restAdapt: a straight standing knee read 142-157 deg in 3D on real front-view squat videos
  // (Mendeley CC BY 4.0, CDC public domain), so without it reps stopped being counted (see RepRule).
  // No stepping rule by default (owner's decision, 7 Dec 2026): D-MR-1 attempt 2 failed SR1 and is available only through
  // the test switch (STEPPING_TEST_LIMIT, tracker.ts; CAMERA_ROADMAP.md).
  reps: {
    rest: 168, target: 100, minRepMs: 900, restAdapt: 20, trackedCycle: true, corroborate: legShortening,
    // Fast reps attempt 3: brisk squats (whole movement 0.6-0.9 s) count when both knees bent and the feet stayed put.
    fastBilateral: { minMs: 600, ratio: 0.5, maxTravel: 0.15, perSide: (f) => [joint(f, "left", "Hip", "Knee", "Ankle"), joint(f, "right", "Hip", "Knee", "Ankle")] },
  },
  faults: [
    {
      id: "knee-valgus",
      uses: () => [LM.leftHip, LM.leftKnee, LM.leftAnkle, LM.rightAnkle, LM.rightKnee, LM.rightHip],
      message: t("Knees are falling inward", "घुटने अंदर की ओर जा रहे हैं"),
      cue: t("Push your knees out over your toes", "घुटनों को पैरों की उँगलियों के ऊपर बाहर रखिए"),
      severity: "major",
      phase: "active",
      test: (f) => {
        const knees = Math.abs(img(f, LM.leftKnee).x - img(f, LM.rightKnee).x);
        const ankles = Math.abs(img(f, LM.leftAnkle).x - img(f, LM.rightAnkle).x);
        const depth = mean(joint(f, "left", "Hip", "Knee", "Ankle"), joint(f, "right", "Hip", "Knee", "Ankle")) ?? 180;
        return depth < 145 && knees < 0.8 * ankles;
      },
    },
    trunkSideLean(12),
  ],
  dose: { sets: 1, reps: 10, restSeconds: 10 },
  calibration: "draft",
};

/** Abduction angle of one leg from vertical; 0 if the leg crosses the midline. */
function legAbduction(f: PoseFrame, s: "left" | "right"): number {
  const hip = img(f, LM[`${s}Hip`]);
  const ankle = img(f, LM[`${s}Ankle`]);
  // Facing the camera, the person's left leg moves toward the image right when abducting.
  const outward = s === "left" ? ankle.x > hip.x : ankle.x < hip.x;
  return outward ? fromVertical(ankle, hip) : 0;
}

export const hipAbduction: ExerciseDefinition = {
  id: "hip-abduction",
  name: t("Standing hip abduction", "खड़े होकर पैर बगल में उठाना"),
  region: "hip",
  tags: ["hip", "glutes", "balance", "strength"],
  view: "front",
  position: "standing",
  kind: "reps",
  laterality: "alternating",
  summary: t("Lift one straight leg out to the side.", "एक सीधा पैर बगल में उठाइए।"),
  setup: t("Stand facing the camera, holding a chair for balance if needed.", "कैमरे की ओर मुँह करके खड़े होइए, ज़रूरत हो तो संतुलन के लिए कुर्सी पकड़िए।"),
  steps: [
    t("Keep your body upright and toes pointing forward.", "शरीर सीधा और पैरों की उँगलियाँ आगे रखिए।"),
    t("Lift the leg out to the side, then lower with control.", "पैर बगल में उठाइए, फिर नियंत्रण से नीचे लाइए।"),
  ],
  precautions: [t("Hold a support if your balance is unsteady.", "संतुलन अस्थिर हो तो सहारा पकड़िए।")],
  required: reqBoth("Shoulder", "Hip", "Knee", "Ankle"),
  metric: { label: "Hip abduction", unit: "deg", compute: (f, s) => legAbduction(f, s) },
  reps: { rest: 4, target: 28, minRepMs: 700 },
  faults: [trunkSideLean(10), kneeBent(155)],
  dose: { sets: 1, reps: 10, restSeconds: 10 },
  reference: { value: 45, note: "Typical adult hip abduction 40-45 degrees" },
  calibration: "draft",
};

export const marching: ExerciseDefinition = {
  id: "marching",
  name: t("Standing march (hip flexion)", "खड़े होकर कदमताल"),
  region: "hip",
  tags: ["hip", "balance", "elderly", "warm-up"],
  view: "front",
  position: "standing",
  kind: "reps",
  laterality: "alternating",
  summary: t("March on the spot, lifting each knee toward hip height.", "एक ही जगह कदमताल कीजिए, हर घुटना कूल्हे की ऊँचाई तक उठाइए।"),
  setup: t("Stand facing the camera, near a support.", "कैमरे की ओर मुँह करके सहारे के पास खड़े होइए।"),
  steps: [
    t("Lift one knee up, then lower it.", "एक घुटना ऊपर उठाइए, फिर नीचे लाइए।"),
    t("Alternate legs at a steady pace.", "बारी-बारी से पैर बदलते रहिए।"),
  ],
  precautions: [t("Keep a chair nearby for balance.", "संतुलन के लिए पास में कुर्सी रखिए।")],
  required: reqBoth("Shoulder", "Hip", "Knee", "Ankle"),
  metric: {
    label: "Hip flexion",
    unit: "deg",
    compute: (f, s) => {
      const a = joint(f, s, "Shoulder", "Hip", "Knee");
      return a === null ? null : 180 - a;
    },
  },
  reps: { rest: 12, target: 75, minRepMs: 400 },
  faults: [trunkSideLean(10)],
  dose: { sets: 1, reps: 20, restSeconds: 10 },
  calibration: "draft",
};

/**
 * Marching with TrackerOptions.marchOneLeg: how far the lifted ankle is above the standing ankle in the picture, in leg
 * lengths; 0 when the other thigh is raised too (sitting, squatting). Needs half the lift the thigh angle implies.
 */
export const oneLegLift = {
  label: "one-leg lift",
  reference: (f: PoseFrame): number | null => {
    const d = Math.max(...(["left", "right"] as const).map((s) => img(f, LM[`${s}Ankle`]).y - img(f, LM[`${s}Hip`]).y));
    return d > 0.02 ? d : null;
  },
  measure: (f: PoseFrame, leg: number, s?: "left" | "right"): number | null => {
    if (!s) return null;
    const o = otherSide(s), a = joint(f, s, "Shoulder", "Hip", "Knee"), b = joint(f, o, "Shoulder", "Hip", "Knee");
    if (a === null || b === null || !(leg > 0)) return null;
    return 180 - b > 0.5 * (180 - a) ? 0 : (img(f, LM[`${o}Ankle`]).y - img(f, LM[`${s}Ankle`]).y) / leg;
  },
  required: (flex: number): number => 0.25 * (1 - Math.cos((Math.max(0, Math.min(90, flex)) * Math.PI) / 180)),
};

export const hipExtension: ExerciseDefinition = {
  id: "hip-extension",
  name: t("Standing hip extension", "खड़े होकर पैर पीछे ले जाना"),
  region: "hip",
  tags: ["hip", "glutes", "back-pain"],
  view: "side",
  position: "standing",
  kind: "reps",
  laterality: "unilateral",
  summary: t("Holding a chair, move one straight leg backwards.", "कुर्सी पकड़कर एक सीधा पैर पीछे ले जाइए।"),
  setup: t("Stand side-on to the camera, holding a chair, working leg nearest the camera.", "कैमरे की ओर बगल से कुर्सी पकड़कर खड़े होइए, काम करने वाला पैर कैमरे के पास।"),
  steps: [
    t("Keep your chest up and back still.", "छाती ऊपर और पीठ स्थिर रखिए।"),
    t("Move the straight leg backwards, squeezing your buttock.", "सीधे पैर को पीछे ले जाइए, नितंब कसिए।"),
    t("Return slowly.", "धीरे से वापस लाइए।"),
  ],
  precautions: [t("Don't arch your lower back to get more range.", "ज़्यादा रेंज के लिए कमर मत मोड़िए।")],
  required: req("Shoulder", "Hip", "Knee", "Ankle"),
  metric: {
    label: "Hip extension",
    unit: "deg",
    // Positive when the knee is behind the hip.
    compute: (f, s) => segmentForward(f, LM[`${s}Knee`], LM[`${s}Hip`]),
  },
  reps: { rest: 2, target: 18, minRepMs: 700 },
  faults: [leaningForward(15), kneeBent(150)],
  dose: { sets: 1, reps: 10, restSeconds: 10 },
  reference: { value: 20, note: "Typical adult hip extension 10-30 degrees" },
  calibration: "draft",
};

/** Is this side's foot the leading foot (ahead in the facing direction)? */
function isLeadLeg(f: PoseFrame, s: "left" | "right"): boolean {
  const dir = facing(f);
  const a = img(f, LM[`${s}Ankle`]).x * dir;
  const b = img(f, LM[`${otherSide(s)}Ankle`]).x * dir;
  return a > b;
}

/** FIX-15: the smaller knee angle among legs whose hip, knee and ankle are reliably seen (null if neither is). */
function mostBentKnee(f: PoseFrame): number | null {
  const seen = (s: "left" | "right") => [LM[`${s}Hip`], LM[`${s}Knee`], LM[`${s}Ankle`]].every((i) => (f.image[i]?.visibility ?? 0) >= 0.5);
  const v = (["left", "right"] as const).filter(seen).map((s) => joint(f, s, "Hip", "Knee", "Ankle")).filter((x): x is number => x !== null);
  return v.length ? Math.min(...v) : null;
}

/** FIX-15: the leg whose ankle is ahead in the facing direction, when the feet are clearly apart (else null). */
function leadSide(f: PoseFrame): "left" | "right" | null {
  const dir = facing(f);
  const l = img(f, LM.leftAnkle).x * dir, r = img(f, LM.rightAnkle).x * dir;
  if (Math.abs(l - r) < 0.15 * torso2(f)) return null;
  return l > r ? "left" : "right";
}

/**
 * TrackerOptions.lungeAnyView: the leg that is clearly AHEAD of the other, at any camera angle; null when the feet are
 * side by side, however wide (a squat, picking something up). Ahead = along the direction the hips face in the model's
 * 3D points (half a trunk length), or, seen from the front or back, one ankle clearly lower in the picture (a quarter).
 */
export function aheadSide(f: PoseFrame): "left" | "right" | null {
  const w = (i: number) => wld(f, i), lh = w(LM.leftHip), rh = w(LM.rightHip), la = w(LM.leftAnkle), ra = w(LM.rightAnkle);
  const lx = lh.x - rh.x, lz = lh.z - rh.z, hips = Math.hypot(lx, lz), a = w(LM.leftShoulder), b = w(LM.rightShoulder);
  const trunk = Math.hypot((a.x + b.x - lh.x - rh.x) / 2, (a.y + b.y - lh.y - rh.y) / 2, (a.z + b.z - lh.z - rh.z) / 2);
  if (!(hips > 0) || !(trunk > 0)) return null;
  const ahead = ((la.x - ra.x) * lz - (la.z - ra.z) * lx) / hips / trunk;
  if (Math.abs(ahead) >= 0.5) return ahead > 0 ? "left" : "right";
  // Side-on, ankles at different heights only mean one foot is further from the camera.
  if (Math.abs(lz) >= Math.abs(lx)) return null;
  const lower = (img(f, LM.leftAnkle).y - img(f, LM.rightAnkle).y) / torso2(f);
  if (!(Math.abs(lower) >= 0.25)) return null;
  return lower > 0 === lx > 0 ? "left" : "right";
}

export const forwardLunge: ExerciseDefinition = {
  id: "forward-lunge",
  name: t("Forward lunge", "आगे लंज"),
  region: "knee",
  tags: ["strength", "knee", "hip", "balance"],
  view: "side",
  // 22 Dec 2026: the split stance rotates the pelvis with every lunge (hip turn 23-44 deg on a fixed ~45 deg camera in
  // Drive lunges (7)) while the trunk stays square to the direction of travel (shoulders 37-51 deg). Reading the hips
  // alone dropped the side-view check at the top of each lunge and lost the reps that straddled it.
  viewTurn: "trunk",
  position: "standing",
  kind: "reps",
  laterality: "alternating",
  summary: t("Step forward and lower your back knee toward the floor.", "आगे कदम रखिए और पिछला घुटना ज़मीन की ओर नीचे लाइए।"),
  setup: t("Stand side-on to the camera with space in front of you.", "कैमरे की ओर बगल से खड़े होइए, आगे जगह हो।"),
  steps: [
    t("Step forward with one leg.", "एक पैर आगे बढ़ाइए।"),
    t("Bend both knees, keeping your chest up.", "दोनों घुटने मोड़िए, छाती ऊपर रखिए।"),
    t("Push back to standing and switch legs.", "वापस खड़े होइए और पैर बदलिए।"),
  ],
  precautions: [t("Use a support if balance is a concern.", "संतुलन की चिंता हो तो सहारा लीजिए।")],
  // FIX-15 (camera remediation): a side view hides the far leg (visibility often < 0.2) and the pose model swaps the leg
  // labels. Requiring both legs paused counting for the whole session ("not visible" while inside the box), and picking
  // the lead knee by label broke reps on every swap. Now: the near leg must be seen; the cycle is the most-bent reliably
  // seen knee (both knees bend in a lunge, so labels do not matter), confirmed by the hips dropping toward the ankles;
  // the leading side is attributed per rep.
  required: req("Hip", "Knee", "Ankle"),
  metric: {
    label: "Knee flexion (most bent knee)",
    unit: "deg",
    compute: (f) => mostBentKnee(f),
  },
  reps: { rest: 165, target: 100, minRepMs: 700, restAdapt: 20, corroborate: legShortening, attributeSide: leadSide },
  faults: [
    {
      id: "knee-past-toes",
      uses: (s) => [LM.nose, LM.leftEar, LM.rightEar, ...reqBoth("Shoulder", "Hip", "Ankle")(), ...req("Knee", "FootIndex")(s)],
      highlight: (s) => req("Knee", "Ankle", "FootIndex")(s),
      message: t("Front knee is far past the toes", "आगे का घुटना उँगलियों से बहुत आगे है"),
      cue: t("Keep your front knee above your ankle", "आगे का घुटना टखने के ऊपर रखिए"),
      severity: "minor",
      phase: "active",
      test: (f, s) =>
        isLeadLeg(f, s) &&
        (img(f, LM[`${s}Knee`]).x - img(f, LM[`${s}FootIndex`]).x) * facing(f) > 0.12 * torso2(f),
    },
    leaningForward(25),
  ],
  dose: { sets: 1, reps: 8, restSeconds: 10 },
  calibration: "draft",
};

/**
 * FIX-12 (camera remediation): the calf raise used to count only on the heel and toe landmarks of BOTH feet. In a side
 * view the far foot is hidden, and slippers, socks and shoes make the heel / toe points unreliable or move them with the
 * footwear, so tracking stopped. The ankle point (above the footwear) rises with the heel: counting now uses the near
 * ankle's rise from the standing baseline, confirmed by the knee rising with it (a shin that tips or a jittering ankle
 * point does not count). The heel-to-toe reading is a DIRECT observation used only when those points are reliably seen;
 * otherwise the rep is marked as measured by the movement PROXY. Nothing is drawn or saved for foot points not seen.
 * Development calibration only (synthetic geometry); not a clinical measure of heel height.
 */
const ankleY = (f: PoseFrame, s: "left" | "right") => img(f, LM[`${s}Ankle`]).y;
const kneeY = (f: PoseFrame, s: "left" | "right") => img(f, LM[`${s}Knee`]).y;
const footSeen = (f: PoseFrame, s: "left" | "right") => (f.image[LM[`${s}Heel`]]?.visibility ?? 0) >= 0.5 && (f.image[LM[`${s}FootIndex`]]?.visibility ?? 0) >= 0.5;

/** FIX-11: hands reaching forward or out to something at about chest height (wall, door, chair back), when seen. */
function supportSeen(f: PoseFrame): boolean | null {
  const t2 = torso2(f);
  if (!(t2 > 0)) return null;
  let seen = false;
  for (const s of ["left", "right"] as const) {
    const w = f.image[LM[`${s}Wrist`]], sh = f.image[LM[`${s}Shoulder`]], hp = f.image[LM[`${s}Hip`]];
    if (!w || !sh || !hp || (w.visibility ?? 0) < 0.5 || (sh.visibility ?? 0) < 0.5) continue;
    seen = true;
    const reach = Math.abs(w.x - sh.x) / t2;
    const height = (hp.y - w.y) / t2; // above the hip, in torso lengths
    if (reach > 0.55 && height > 0.15) return true;
  }
  return seen ? false : null;
}

/** Calf raise: largest ankle rise that can still be a heel raise (the foot stays on the floor). */
const MAX_HEEL_RISE_CM = 10;

export const calfRaise: ExerciseDefinition = {
  id: "calf-raise",
  name: t("Calf raise", "एड़ी उठाना"),
  region: "ankle",
  tags: ["ankle", "balance", "elderly", "strength"],
  view: "side",
  position: "standing",
  kind: "reps",
  laterality: "bilateral",
  summary: t("Rise up onto your toes and lower slowly.", "पंजों पर ऊपर उठिए और धीरे से नीचे आइए।"),
  setup: t("Stand side-on to the camera, holding a support lightly.", "कैमरे की ओर बगल से खड़े होइए, हल्का सहारा पकड़िए।"),
  steps: [
    t("Stand still for a moment.", "एक पल स्थिर खड़े रहिए।"),
    t("Rise up onto the balls of your feet, hold for a second.", "पंजों पर ऊपर उठिए, एक सेकंड रुकिए।"),
    t("Lower slowly.", "धीरे से नीचे आइए।"),
  ],
  precautions: [t("Keep a support nearby.", "पास में सहारा रखिए।")],
  required: req("Knee", "Ankle"),
  metric: {
    label: "Ankle rise (heel-lift proxy)",
    unit: "cm",
    baselineOf: (f, s) => ankleY(f, s),
    // baselineOf is an image coordinate: without this the 3 cm stillness check compared image fractions with 3 and
    // accepted a baseline taken mid-raise (Drive calf raises (11), already raising when the clip starts).
    baselineDelta: (f, d) => imgToCm(f, d),
    // Owner's calf raises (23 Dec 2026): a raise held during the start became the reference, so every later raise read
    // zero. Heels cannot go below the floor: a steady lower standing level replaces it (bench/results/2026-12-23-own-exercises).
    restFloor: { below: 1.5, holdMs: 600, steady: 1.0 },
    compute: (f, s, { baseline }) => {
      if (baseline === null) return null;
      const v = imgToCm(f, baseline - ankleY(f, s));
      return Number.isFinite(v) ? v : null;
    },
    // Source, voted only on frames where the ankle has risen: "direct" when the heel point is seen AND moves with the
    // ankle (a rigid foot keeps the heel ~5-8 cm below the ankle point); a heel point left behind (slipper sole on the
    // floor) or not seen means the rep was measured by the ankle proxy.
    observe: (f, s, { baseline }) => {
      const rise = baseline === null ? 0 : imgToCm(f, baseline - ankleY(f, s));
      const heelGap = imgToCm(f, img(f, LM[`${s}Heel`]).y - ankleY(f, s));
      const source = rise < 1.5 ? undefined : footSeen(f, s) && heelGap < 10 ? ("direct" as const) : ("proxy" as const);
      return { ...(source ? { source } : {}), support: supportSeen(f) };
    },
  },
  // Ankle rise of a 5-6 cm heel raise is ~3.5-4.5 cm (the foot pivots about the toe joints).
  reps: {
    rest: 0,
    target: 3.5,
    holdMs: 400,
    minRepMs: 700,
    corroborate: {
      label: "knee rising with the ankle",
      // Reference: the standing knee-to-ankle distance in the picture (the shin); measure: how much the knee rose,
      // as a share of the ankle's rise in the same frame, is checked through the knee's own height.
      reference: (f) => { const s = nearSide(f); const d = ankleY(f, s) - kneeY(f, s); return d > 0.02 ? kneeY(f, s) : null; },
      measure: (f, standingKneeY) => { const s = nearSide(f); return imgToCm(f, standingKneeY - kneeY(f, s)); },
      // The knee must rise at least half as much as the ankle rise that counts (shin length stays the same). An ankle
      // rise beyond 10 cm is the foot leaving the floor (a step or a lunge, Drive calf raises (12): 12 cm), not a heel
      // raise (4-6 cm): never confirmed.
      required: (peakRise) => (peakRise > MAX_HEEL_RISE_CM ? Infinity : Math.max(1.2, 0.5 * peakRise)),
    },
  },
  faults: [kneeBent(160)],
  dose: { sets: 1, reps: 15, restSeconds: 10 },
  calibration: "draft",
};

export const seatedKneeExtension: ExerciseDefinition = {
  id: "seated-knee-extension",
  name: t("Seated knee extension", "बैठकर घुटना सीधा करना"),
  region: "knee",
  tags: ["knee", "osteoarthritis", "elderly", "strength"],
  view: "side",
  position: "seated",
  kind: "reps",
  laterality: "unilateral",
  summary: t("Sitting on a chair, straighten one knee and hold.", "कुर्सी पर बैठकर एक घुटना सीधा करके रोकिए।"),
  setup: t("Sit side-on to the camera, working leg nearest the camera.", "कैमरे की ओर बगल से बैठिए, काम करने वाला पैर कैमरे के पास।"),
  steps: [
    t("Sit tall with your back against the chair.", "कुर्सी से पीठ टिकाकर सीधे बैठिए।"),
    t("Straighten your knee fully and hold for 2 seconds.", "घुटना पूरा सीधा करके 2 सेकंड रोकिए।"),
    t("Lower slowly.", "धीरे से नीचे लाइए।"),
  ],
  precautions: [t("Move within a comfortable range.", "आरामदायक सीमा में चलिए।")],
  required: req("Shoulder", "Hip", "Knee", "Ankle"),
  metric: { label: "Knee extension", unit: "deg", compute: (f, s) => joint(f, s, "Hip", "Knee", "Ankle") },
  reps: { rest: 100, target: 165, holdMs: 1500, minRepMs: 1000 },
  faults: [leaningBack(15)],
  dose: { sets: 1, reps: 10, restSeconds: 10 },
  reference: { value: 180, note: "Full knee extension = 180 degrees" },
  calibration: "draft",
};

export const hamstringCurl: ExerciseDefinition = {
  id: "hamstring-curl",
  name: t("Standing hamstring curl", "खड़े होकर घुटना पीछे मोड़ना"),
  region: "knee",
  tags: ["knee", "hamstring", "strength"],
  view: "side",
  position: "standing",
  kind: "reps",
  laterality: "unilateral",
  summary: t("Holding a chair, bend one knee to bring your heel toward your buttock.", "कुर्सी पकड़कर एक घुटना मोड़िए और एड़ी को नितंब की ओर लाइए।"),
  setup: t("Stand side-on to the camera holding a chair, working leg nearest the camera.", "कैमरे की ओर बगल से कुर्सी पकड़कर खड़े होइए, काम करने वाला पैर कैमरे के पास।"),
  steps: [
    t("Keep your thighs together.", "जाँघें साथ रखिए।"),
    t("Bend the knee as far as is comfortable.", "घुटना जितना आराम से हो मोड़िए।"),
    t("Lower slowly.", "धीरे से नीचे लाइए।"),
  ],
  precautions: [t("Keep a support for balance.", "संतुलन के लिए सहारा रखिए।")],
  required: req("Shoulder", "Hip", "Knee", "Ankle"),
  metric: { label: "Knee flexion", unit: "deg", compute: (f, s) => joint(f, s, "Hip", "Knee", "Ankle") },
  reps: { rest: 168, target: 90, minRepMs: 800 },
  faults: [
    {
      id: "thigh-swinging",
      uses: (s) => [LM.nose, LM.leftEar, LM.rightEar, ...req("Shoulder", "Hip", "Knee")(s)],
      highlight: (s) => req("Hip", "Knee")(s),
      message: t("Thigh is moving forward", "जाँघ आगे जा रही है"),
      cue: t("Keep your thigh pointing down", "जाँघ नीचे की ओर सीधी रखिए"),
      severity: "minor",
      phase: "active",
      test: (f, s) => segmentForward(f, LM[`${s}Knee`], LM[`${s}Hip`]) < -15,
    },
  ],
  dose: { sets: 1, reps: 10, restSeconds: 10 },
  calibration: "draft",
};

export const singleLegStance: ExerciseDefinition = {
  id: "single-leg-stance",
  name: t("Single-leg balance", "एक पैर पर संतुलन"),
  region: "balance",
  tags: ["balance", "elderly", "falls-prevention", "assessment"],
  view: "front",
  position: "standing",
  kind: "timed-balance",
  laterality: "unilateral",
  summary: t("Stand on one leg for as long as you safely can.", "जितनी देर सुरक्षित रूप से हो सके एक पैर पर खड़े रहिए।"),
  setup: t("Stand facing the camera next to a wall or sturdy chair.", "दीवार या मज़बूत कुर्सी के पास कैमरे की ओर मुँह करके खड़े होइए।"),
  steps: [
    t("Lift one foot a few centimetres off the floor.", "एक पैर ज़मीन से कुछ सेंटीमीटर ऊपर उठाइए।"),
    t("Hold steady, eyes looking ahead.", "सामने देखते हुए स्थिर रहिए।"),
  ],
  precautions: [t("Always have a support within reach. Do not do this if you have had recent falls without clinician approval.", "हमेशा सहारा पहुँच में रखिए। हाल में गिरे हों तो डॉक्टर की अनुमति के बिना यह मत कीजिए।")],
  required: reqBoth("Shoulder", "Hip", "Knee", "Ankle"),
  metric: {
    // side = the lifted foot.
    label: "Foot lift",
    unit: "cm",
    compute: (f, s) => imgToCm(f, img(f, LM[`${otherSide(s)}Ankle`]).y - img(f, LM[`${s}Ankle`]).y),
  },
  // FIX-13 (camera remediation): "down, lift again" while the foot was still up. A raised foot held low reads 3-6 cm with
  // jitter, crossing the single 4 cm threshold; 400 ms below it reset the hold. Now: start at 4 cm, lowered only below
  // 1.5 cm for 800 ms (sustained evidence); brief tracking gaps keep the existing rules (Defect E / hold continuity).
  hold: { threshold: 4, comparator: "gte", targetSeconds: 30, release: 1.5, releaseMs: 800 },
  secondary: [
    {
      id: "sway",
      label: "Body sway",
      unit: "cm",
      keep: "std",
      compute: (f) => imgToCm(f, mid2(img(f, LM.leftHip), img(f, LM.rightHip)).x),
    },
  ],
  faults: [trunkSideLean(12)],
  dose: { sets: 1, holdSeconds: 30, restSeconds: 10 },
  reference: { value: 30, note: "Healthy adults under 60 typically hold 30 s or more" },
  calibration: "draft",
};

/** Hip offset from the shoulder-ankle line in cm; positive = hips sagging below the line. */
function hipSagCm(f: PoseFrame, s: "left" | "right"): number {
  const sh = img(f, LM[`${s}Shoulder`]);
  const an = img(f, LM[`${s}Ankle`]);
  const hp = img(f, LM[`${s}Hip`]);
  const dx = an.x - sh.x;
  if (Math.abs(dx) < 1e-6) return 0;
  const lineY = sh.y + ((hp.x - sh.x) / dx) * (an.y - sh.y);
  return imgToCm(f, hp.y - lineY);
}

export const plank: ExerciseDefinition = {
  id: "plank",
  name: t("Forearm plank", "प्लैंक"),
  region: "core",
  tags: ["core", "back-pain", "stability"],
  view: "side",
  position: "prone",
  kind: "hold",
  laterality: "bilateral",
  summary: t("Hold your body in a straight line on forearms and toes (or knees).", "कोहनियों और पंजों (या घुटनों) पर शरीर को सीधी रेखा में रोकिए।"),
  setup: t("Side-on to the camera, forearms on the floor under your shoulders.", "कैमरे की ओर बगल से, कोहनियाँ कंधों के नीचे ज़मीन पर।"),
  steps: [
    t("Lift your body so shoulders, hips and ankles are in a line.", "शरीर उठाइए ताकि कंधे, कूल्हे और टखने एक रेखा में हों।"),
    t("Breathe normally and hold.", "सामान्य साँस लेते हुए रुकिए।"),
  ],
  precautions: [t("Drop to your knees if your back hurts.", "कमर में दर्द हो तो घुटनों पर आ जाइए।")],
  required: req("Shoulder", "Elbow", "Hip", "Knee", "Ankle"),
  metric: {
    label: "Body line",
    unit: "deg",
    compute: (f, s) => {
      // Not in a plank if the body is upright.
      if (fromVertical(img(f, LM[`${s}Ankle`]), img(f, LM[`${s}Shoulder`])) < 50) return 0;
      return joint(f, s, "Shoulder", "Hip", "Ankle");
    },
  },
  hold: { threshold: 160, comparator: "gte", targetSeconds: 30 },
  faults: [
    {
      id: "hips-sagging",
      uses: (s) => [...reqBoth("Shoulder", "Hip")(), LM[`${s}Ankle`]],
      message: t("Hips are sagging", "कूल्हे नीचे झुक रहे हैं"),
      cue: t("Lift your hips a little", "कूल्हे थोड़ा ऊपर उठाइए"),
      severity: "major",
      phase: "active",
      test: (f, s) => hipSagCm(f, s) > 6,
    },
    {
      id: "hips-piking",
      uses: (s) => [...reqBoth("Shoulder", "Hip")(), LM[`${s}Ankle`]],
      message: t("Hips are too high", "कूल्हे बहुत ऊपर हैं"),
      cue: t("Lower your hips into a straight line", "कूल्हे नीचे लाकर सीधी रेखा बनाइए"),
      severity: "minor",
      phase: "active",
      test: (f, s) => hipSagCm(f, s) < -9,
    },
  ],
  dose: { sets: 1, holdSeconds: 30, restSeconds: 10 },
  calibration: "draft",
};

export const lowerExercises = [
  sitToStand,
  squat,
  hipAbduction,
  marching,
  hipExtension,
  forwardLunge,
  calfRaise,
  seatedKneeExtension,
  hamstringCurl,
  singleLegStance,
  plank,
];

