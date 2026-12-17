import { dist2, facing, fromVertical, img, imgToCm, mid2, nearSide, torso2 } from "../geometry.ts";
import { LM, otherSide } from "../landmarks.ts";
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

export const sitToStand: ExerciseDefinition = {
  id: "sit-to-stand",
  name: t("Sit to stand", "बैठकर खड़े होना"),
  region: "knee",
  tags: ["strength", "function", "elderly", "assessment"],
  view: "side",
  position: "seated",
  kind: "reps",
  laterality: "bilateral",
  summary: t("Stand up from a chair and sit back down with control.", "कुर्सी से खड़े होइए और धीरे-धीरे वापस बैठिए।"),
  setup: t("Sit on a firm chair side-on to the camera, feet flat, arms crossed.", "पक्की कुर्सी पर कैमरे की तरफ़ साइड से बैठिए, पैर ज़मीन पर, हाथ क्रॉस।"),
  steps: [
    t("Lean forward slightly and stand up fully.", "थोड़ा आगे झुककर पूरे खड़े हो जाइए।"),
    t("Sit back down slowly.", "धीरे-धीरे वापस बैठिए।"),
  ],
  precautions: [t("Use a stable chair against a wall. Keep a support nearby if your balance is poor.", "दीवार से सटी हुई पक्की कुर्सी लीजिए। बैलेंस कमज़ोर लगे तो पास में कोई सहारा रखिए।")],
  required: req("Shoulder", "Hip", "Knee", "Ankle"),
  metric: { label: "Knee extension", unit: "deg", compute: (f, s) => joint(f, s, "Hip", "Knee", "Ankle") },
  reps: { rest: 100, target: 165, minRepMs: 900 },
  faults: [
    {
      id: "pushing-on-legs",
      uses: req("Wrist", "Knee", "Hip"),
      message: t("Your hands are helping you up", "हाथ आपको उठने में मदद कर रहे हैं"),
      cue: t("If you can, try standing up without pushing on your legs", "हो सके तो हाथों से पैरों को धक्का दिए बिना उठने की कोशिश कीजिए"),
      severity: "minor",
      phase: "active",
      test: (f, s) => dist2(img(f, LM[`${s}Wrist`]), img(f, LM[`${s}Knee`])) < 0.25 * torso2(f),
    },
  ],
  dose: { sets: 1, reps: 10, restSeconds: 10 },
  calibration: "draft",
};

/**
 * FIX-10 (the external developer's camera remediation; function only): the 3D knee angle alone counted dancing as squats
 * (it read 103 deg while the hips barely dropped). A real squat brings the hips toward the ankles in the picture.
 * Measured: hip-to-ankle distance (vertical, in the picture) as a fraction of the standing value. Required: 60% of what
 * the knee angle implies even with upright shins (1 - cos(flexion / 2)), and never below 3% of leg length, far above
 * standing-still noise (<= 0.7% measured). Development data: real squats 0.39-0.40 at the deepest point; dance 0.06;
 * standing and whole-body bobbing <= 0.007. Engineering rule, not a clinical threshold.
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
  summary: t("Bend your knees and hips as if sitting back into a chair.", "घुटने और हिप्स मोड़िए, जैसे पीछे कुर्सी पर बैठ रहे हों।"),
  setup: t("Stand facing the camera, feet shoulder-width apart.", "कैमरे की तरफ़ मुँह करके खड़े होइए, पैर कंधों जितने खुले रखिए।"),
  steps: [
    t("Push your hips back and bend your knees.", "हिप्स पीछे ले जाइए और घुटने मोड़िए।"),
    t("Keep your knees in line with your toes.", "घुटने पैर की उँगलियों की सीध में रखिए।"),
    t("Stand back up.", "वापस खड़े हो जाइए।"),
  ],
  precautions: [t("Only go as low as is pain-free.", "बस उतना ही नीचे जाइए जितने में दर्द न हो।")],
  required: reqBoth("Shoulder", "Hip", "Knee", "Ankle"),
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
  reps: { rest: 168, target: 100, minRepMs: 900, restAdapt: 20, trackedCycle: true, corroborate: legShortening },
  faults: [
    {
      id: "knee-valgus",
      uses: () => [LM.leftHip, LM.leftKnee, LM.leftAnkle, LM.rightAnkle, LM.rightKnee, LM.rightHip],
      message: t("Your knees are drifting in a little", "घुटने थोड़े अंदर की तरफ़ जा रहे हैं"),
      cue: t("Try letting your knees follow your toes", "कोशिश कीजिए कि घुटने पैर की उँगलियों की सीध में रहें"),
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
  summary: t("Lift one straight leg out to the side.", "एक पैर सीधा रखकर साइड में उठाइए।"),
  setup: t("Stand facing the camera, holding a chair for balance if needed.", "कैमरे की तरफ़ मुँह करके खड़े होइए, ज़रूरत हो तो बैलेंस के लिए कुर्सी पकड़िए।"),
  steps: [
    t("Keep your body upright and toes pointing forward.", "शरीर सीधा और पैर की उँगलियाँ आगे की तरफ़ रखिए।"),
    t("Lift the leg out to the side, then lower with control.", "पैर साइड में उठाइए, फिर धीरे-धीरे नीचे लाइए।"),
  ],
  precautions: [t("Hold a support if your balance is unsteady.", "बैलेंस बिगड़ता लगे तो सहारा पकड़ लीजिए।")],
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
  name: t("Standing march (hip flexion)", "खड़े होकर मार्चिंग"),
  region: "hip",
  tags: ["hip", "balance", "elderly", "warm-up"],
  view: "front",
  position: "standing",
  kind: "reps",
  laterality: "alternating",
  summary: t("March on the spot, lifting each knee toward hip height.", "एक ही जगह मार्च कीजिए, हर घुटना हिप्स की ऊँचाई तक उठाइए।"),
  setup: t("Stand facing the camera, near a support.", "कैमरे की तरफ़ मुँह करके सहारे के पास खड़े होइए।"),
  steps: [
    t("Lift one knee up, then lower it.", "एक घुटना ऊपर उठाइए, फिर नीचे लाइए।"),
    t("Alternate legs at a steady pace.", "बारी-बारी से पैर बदलते रहिए।"),
  ],
  precautions: [t("Keep a chair nearby for balance.", "बैलेंस के लिए पास में कुर्सी रखिए।")],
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
  dose: { sets: 1, reps: 10, restSeconds: 10 },
  calibration: "draft",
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
  summary: t("Holding a chair, move one straight leg backwards.", "कुर्सी पकड़कर एक पैर सीधा रखकर पीछे ले जाइए।"),
  setup: t("Stand side-on to the camera, holding a chair, working leg nearest the camera.", "कैमरे की तरफ़ साइड से कुर्सी पकड़कर खड़े होइए, जो पैर चलाना है वो कैमरे के पास रहे।"),
  steps: [
    t("Keep your chest up and back still.", "सीना ऊपर रखिए और पीठ को हिलने मत दीजिए।"),
    t("Move the straight leg backwards, squeezing your buttock.", "सीधे पैर को पीछे ले जाइए, ग्लूट्स कसिए।"),
    t("Return slowly.", "धीरे से वापस लाइए।"),
  ],
  precautions: [t("Don't arch your lower back to get more range.", "पैर ज़्यादा पीछे ले जाने के लिए कमर मत मोड़िए।")],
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

export const forwardLunge: ExerciseDefinition = {
  id: "forward-lunge",
  name: t("Forward lunge", "आगे लंज"),
  region: "knee",
  tags: ["strength", "knee", "hip", "balance"],
  view: "side",
  position: "standing",
  kind: "reps",
  laterality: "alternating",
  summary: t("Step forward and lower your back knee toward the floor.", "आगे कदम रखिए और पीछे वाला घुटना ज़मीन की तरफ़ नीचे लाइए।"),
  setup: t("Stand side-on to the camera with space in front of you.", "कैमरे की तरफ़ साइड से खड़े होइए, सामने जगह खाली हो।"),
  steps: [
    t("Step forward with one leg.", "एक पैर आगे बढ़ाइए।"),
    t("Bend both knees, keeping your chest up.", "दोनों घुटने मोड़िए, सीना ऊपर रखिए।"),
    t("Push back to standing and switch legs.", "वापस खड़े होइए और पैर बदलिए।"),
  ],
  precautions: [t("Use a support if balance is a concern.", "बैलेंस की दिक़्क़त हो तो सहारा ले लीजिए।")],
  // FIX-15 (the external developer's camera remediation; function only): a side view hides the far leg (visibility often
  // < 0.2) and the pose model swaps the leg labels. Requiring both legs paused counting for the whole session ("not
  // visible" while inside the box), and picking the lead knee by label broke reps on every swap. Now: the near leg must be
  // seen; the cycle is the most-bent reliably seen knee (both knees bend in a lunge, so labels do not matter), confirmed by
  // the hips dropping toward the ankles; the leading side is attributed per rep.
  required: req("Hip", "Knee", "Ankle"),
  metric: {
    label: "Knee flexion (most bent knee)",
    unit: "deg",
    compute: (f) => mostBentKnee(f),
  },
  reps: { rest: 165, target: 100, minRepMs: 700, corroborate: legShortening, attributeSide: leadSide },
  faults: [
    {
      id: "knee-past-toes",
      uses: req("Hip", "Knee", "FootIndex"),
      message: t("Your front knee is a little ahead of your toes", "आगे का घुटना पैर की उँगलियों से थोड़ा आगे है"),
      cue: t("Try keeping your front knee over your ankle", "कोशिश कीजिए कि आगे का घुटना एंकल के ऊपर रहे"),
      severity: "minor",
      phase: "active",
      test: (f, s) =>
        isLeadLeg(f, s) &&
        (img(f, LM[`${s}Knee`]).x - img(f, LM[`${s}FootIndex`]).x) * facing(f) > 0.12 * torso2(f),
    },
    leaningForward(25),
  ],
  dose: { sets: 1, reps: 10, restSeconds: 10 },
  calibration: "draft",
};

/**
 * FIX-12 (the external developer's camera remediation; function only): the calf raise used to count only on the heel and
 * toe landmarks of BOTH feet. In a side view the far foot is hidden, and slippers, socks and shoes make the heel / toe
 * points unreliable or move them with the footwear, so tracking stopped. The ankle point (above the footwear) rises with
 * the heel: counting now uses the near ankle's rise from the standing baseline, confirmed by the knee rising with it (a
 * shin that tips or a jittering ankle point does not count). Development calibration only; not a clinical measure.
 */
const ankleY = (f: PoseFrame, s: "left" | "right") => img(f, LM[`${s}Ankle`]).y;
const kneeY = (f: PoseFrame, s: "left" | "right") => img(f, LM[`${s}Knee`]).y;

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
  setup: t("Stand side-on to the camera, holding a support lightly.", "कैमरे की तरफ़ साइड से खड़े होइए, हल्का सा सहारा पकड़िए।"),
  steps: [
    t("Stand still for a moment.", "एक पल बिना हिले खड़े रहिए।"),
    t("Rise up onto the balls of your feet, hold for a second.", "पंजों पर ऊपर उठिए, एक सेकंड रुकिए।"),
    t("Lower slowly.", "धीरे से नीचे आइए।"),
  ],
  precautions: [t("Keep a support nearby.", "पास में सहारा रखिए।")],
  required: req("Knee", "Ankle"),
  metric: {
    label: "Ankle rise (heel-lift proxy)",
    unit: "cm",
    baselineOf: (f, s) => ankleY(f, s),
    compute: (f, s, { baseline }) => {
      if (baseline === null) return null;
      const v = imgToCm(f, baseline - ankleY(f, s));
      return Number.isFinite(v) ? v : null;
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
      // Reference: the standing knee height in the picture; measure: how much the knee rose from it.
      reference: (f) => {
        const s = nearSide(f);
        const d = ankleY(f, s) - kneeY(f, s);
        return d > 0.02 ? kneeY(f, s) : null;
      },
      measure: (f, standingKneeY) => {
        const s = nearSide(f);
        return imgToCm(f, standingKneeY - kneeY(f, s));
      },
      required: (peakRise) => Math.max(1.2, 0.5 * peakRise),
    },
  },
  faults: [kneeBent(160)],
  dose: { sets: 1, reps: 10, restSeconds: 10 },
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
  summary: t("Sitting on a chair, straighten one knee and hold.", "कुर्सी पर बैठकर एक घुटना सीधा कीजिए और रोकिए।"),
  setup: t("Sit side-on to the camera, working leg nearest the camera.", "कैमरे की तरफ़ साइड से बैठिए, जो पैर चलाना है वो कैमरे के पास रहे।"),
  steps: [
    t("Sit tall with your back against the chair.", "कुर्सी से पीठ टिकाकर सीधे बैठिए।"),
    t("Straighten your knee fully and hold for 2 seconds.", "घुटना पूरा सीधा करके 2 सेकंड रोकिए।"),
    t("Lower slowly.", "धीरे से नीचे लाइए।"),
  ],
  precautions: [t("Move within a comfortable range.", "जितना आराम से हो, बस उतना ही कीजिए।")],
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
  summary: t("Holding a chair, bend one knee to bring your heel toward your buttock.", "कुर्सी पकड़कर एक घुटना मोड़िए और एड़ी को हिप्स की तरफ़ लाइए।"),
  setup: t("Stand side-on to the camera holding a chair, working leg nearest the camera.", "कैमरे की तरफ़ साइड से कुर्सी पकड़कर खड़े होइए, जो पैर चलाना है वो कैमरे के पास रहे।"),
  steps: [
    t("Keep your thighs together.", "जाँघें साथ रखिए।"),
    t("Bend the knee as far as is comfortable.", "घुटना जितना आराम से हो मोड़िए।"),
    t("Lower slowly.", "धीरे से नीचे लाइए।"),
  ],
  precautions: [t("Keep a support for balance.", "बैलेंस के लिए सहारा रखिए।")],
  required: req("Shoulder", "Hip", "Knee", "Ankle"),
  metric: { label: "Knee flexion", unit: "deg", compute: (f, s) => joint(f, s, "Hip", "Knee", "Ankle") },
  reps: { rest: 168, target: 90, minRepMs: 800 },
  faults: [
    {
      id: "thigh-swinging",
      uses: req("Shoulder", "Hip", "Knee"),
      message: t("Your thigh is moving forward a little", "थाई थोड़ी आगे आ रही है"),
      cue: t("Try keeping your thigh pointing down", "कोशिश कीजिए कि थाई सीधी नीचे रहे"),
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
  name: t("Single-leg balance", "एक पैर पर बैलेंस"),
  region: "balance",
  tags: ["balance", "elderly", "falls-prevention", "assessment"],
  view: "front",
  position: "standing",
  kind: "timed-balance",
  laterality: "unilateral",
  summary: t("Stand on one leg for as long as you safely can.", "जितनी देर आराम से हो सके, एक पैर पर खड़े रहिए।"),
  setup: t("Stand facing the camera next to a wall or sturdy chair.", "दीवार या पक्की कुर्सी के पास कैमरे की तरफ़ मुँह करके खड़े होइए।"),
  steps: [
    t("Lift one foot a few centimetres off the floor.", "एक पैर ज़मीन से कुछ सेंटीमीटर ऊपर उठाइए।"),
    t("Hold steady, eyes looking ahead.", "सामने देखते हुए हिलिए मत।"),
  ],
  precautions: [t("Always have a support within reach. Do not do this if you have had recent falls without clinician approval.", "सहारा हमेशा हाथ की पहुँच में रखिए। हाल ही में गिरे हों तो डॉक्टर से पूछे बिना यह मत कीजिए।")],
  required: reqBoth("Shoulder", "Hip", "Knee", "Ankle"),
  metric: {
    // side = the lifted foot.
    label: "Foot lift",
    unit: "cm",
    compute: (f, s) => imgToCm(f, img(f, LM[`${otherSide(s)}Ankle`]).y - img(f, LM[`${s}Ankle`]).y),
  },
  // FIX-13 (the external developer's camera remediation; function only): a raised foot held low reads 3-6 cm with jitter,
  // crossing a single 4 cm threshold; 400 ms below it reset the hold. Now: start at 4 cm, lowered only below 1.5 cm for
  // 800 ms (sustained evidence); brief tracking gaps keep the existing rules.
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
  dose: { sets: 1, holdSeconds: 10, restSeconds: 10 },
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
  summary: t("Hold your body in a straight line on forearms and toes (or knees).", "कोहनी और पंजों (या घुटने) पर शरीर को सीधी लाइन में रोकिए।"),
  setup: t("Side-on to the camera, forearms on the floor under your shoulders.", "कैमरे की तरफ़ साइड से, कोहनियाँ कंधों के नीचे ज़मीन पर रखिए।"),
  steps: [
    t("Lift your body so shoulders, hips and ankles are in a line.", "शरीर उठाइए ताकि कंधे, हिप्स और एंकल एक सीधी लाइन में हों।"),
    t("Breathe normally and hold.", "नॉर्मल साँस लेते हुए रुकिए।"),
  ],
  precautions: [t("Drop to your knees if your back hurts.", "कमर में दर्द हो तो घुटने पर आ जाइए।")],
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
      uses: req("Shoulder", "Hip", "Ankle"),
      message: t("Your hips are dipping a little", "हिप्स थोड़े नीचे जा रहे हैं"),
      cue: t("Try lifting your hips a little higher", "कोशिश कीजिए कि हिप्स थोड़े और ऊपर उठें"),
      severity: "major",
      phase: "active",
      test: (f, s) => hipSagCm(f, s) > 6,
    },
    {
      id: "hips-piking",
      uses: req("Shoulder", "Hip", "Ankle"),
      message: t("Your hips are a little high", "हिप्स थोड़े ऊपर हैं"),
      cue: t("Try bringing your hips down into a straight line", "कोशिश कीजिए कि हिप्स नीचे आकर बॉडी सीधी लाइन में रहे"),
      severity: "minor",
      phase: "active",
      test: (f, s) => hipSagCm(f, s) < -9,
    },
  ],
  dose: { sets: 1, holdSeconds: 10, restSeconds: 10 },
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
