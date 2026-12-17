import { img, imgToCm, mid2, tilt, wld, wrap, yaw } from "../geometry.ts";
import { LM, otherSide, type Side } from "../landmarks.ts";
import type { ExerciseDefinition, PoseFrame } from "../types.ts";
import { armElevation, bothKneesBent, joint, kneeBent, req, reqBoth, t, trunkForward, trunkLean } from "./helpers.ts";

const shouldersYaw = (f: PoseFrame) => yaw(wld(f, LM.leftShoulder), wld(f, LM.rightShoulder));
const hipsYaw = (f: PoseFrame) => yaw(wld(f, LM.leftHip), wld(f, LM.rightHip));

export const forwardBend: ExerciseDefinition = {
  id: "forward-bend",
  name: t("Standing forward bend (toe reach)", "खड़े होकर आगे झुकना"),
  region: "spine",
  tags: ["back-pain", "sciatica", "hamstring", "mobility", "assessment"],
  view: "side",
  position: "standing",
  kind: "reps",
  laterality: "bilateral",
  summary: t(
    "Bend forward from the hips and reach toward your toes. Kynex measures how close your fingertips get to the floor.",
    "हिप्स से आगे झुककर पैरों की उँगलियों तक पहुँचिए। Kynex नापता है कि उँगलियाँ ज़मीन से कितनी पास पहुँचीं।",
  ),
  setup: t("Stand side-on to the camera, feet hip-width apart. Your whole body must be visible.", "कैमरे की तरफ़ साइड से खड़े होइए, पैरों के बीच हिप्स जितनी दूरी रखिए। पूरा शरीर दिखना चाहिए।"),
  steps: [
    t("Stand tall with arms by your sides.", "सीधे खड़े होइए, हाथ बगल में।"),
    t("Slowly bend forward and let your hands reach toward your toes.", "धीरे-धीरे आगे झुकिए और हाथों को पैरों की तरफ़ ले जाइए।"),
    t("Pause at your comfortable limit, then roll back up slowly.", "जितना आराम से हो उतना झुककर रुकिए, फिर धीरे से ऊपर आइए।"),
  ],
  precautions: [
    t("Stop if pain travels down your leg or you feel numbness.", "दर्द पैर तक जाए या पैर सुन्न लगे तो रुक जाइए।"),
    t("Do not bounce.", "झटके मत दीजिए।"),
  ],
  required: req("Shoulder", "Hip", "Knee", "Ankle", "Index", "FootIndex", "Heel"),
  metric: {
    label: "Hip flexion",
    unit: "deg",
    compute: (f, s) => {
      const a = joint(f, s, "Shoulder", "Hip", "Knee");
      return a === null ? null : 180 - a;
    },
  },
  secondary: [
    {
      id: "fingertip-to-floor",
      label: "Fingertip-to-floor distance",
      unit: "cm",
      keep: "min",
      compute: (f, s) => {
        const floor = Math.max(img(f, LM[`${s}Heel`]).y, img(f, LM[`${s}FootIndex`]).y);
        return imgToCm(f, floor - img(f, LM[`${s}Index`]).y);
      },
    },
  ],
  reps: { rest: 15, target: 90, holdMs: 800, minRepMs: 1200 },
  faults: [kneeBent(150)],
  dose: { sets: 1, reps: 10, restSeconds: 10 },
  reference: { value: 0, note: "Fingertip-to-floor of 0 cm = touching the floor" },
  calibration: "draft",
};

export const sideBend: ExerciseDefinition = {
  id: "side-bend",
  name: t("Standing side bend", "खड़े होकर बगल में झुकना"),
  region: "spine",
  tags: ["back-pain", "mobility", "scoliosis"],
  view: "front",
  position: "standing",
  kind: "reps",
  laterality: "alternating",
  summary: t("Slide your hand down the side of your leg to bend sideways.", "हाथ को पैर के साइड से नीचे सरकाते हुए बगल में झुकिए।"),
  setup: t("Stand facing the camera, feet hip-width apart.", "कैमरे की तरफ़ मुँह करके खड़े होइए, पैरों के बीच हिप्स जितनी दूरी रखिए।"),
  steps: [
    t("Stand tall and still for a moment.", "सीधे खड़े होकर एक पल रुकिए।"),
    t("Bend to the left, sliding your hand down your thigh.", "लेफ़्ट की तरफ़ झुकिए, हाथ को जाँघ पर नीचे सरकाइए।"),
    t("Return to upright and bend to the right.", "सीधे आइए और राइट की तरफ़ झुकिए।"),
  ],
  precautions: [t("Bend straight to the side, not forward.", "सीधे साइड में झुकिए, आगे की तरफ़ नहीं।")],
  required: reqBoth("Shoulder", "Hip", "Knee", "Ankle"),
  metric: {
    label: "Lateral trunk flexion",
    unit: "deg",
    baselineOf: (f) => trunkLean(f),
    compute: (f, side, { baseline }) => {
      // Facing the camera the person's left is on the image right, so a positive lean = bending left.
      const d = trunkLean(f) - (baseline ?? 0);
      return side === "left" ? Math.max(0, d) : Math.max(0, -d);
    },
  },
  reps: { rest: 0, target: 30, minRepMs: 800 },
  faults: [
    bothKneesBent(155),
    {
      id: "twisting",
      uses: () => [LM.leftShoulder, LM.rightShoulder],
      message: t("You're twisting a little as you bend", "झुकते समय आप थोड़ा घूम रहे हैं"),
      cue: t("Try bending straight to the side, without twisting", "कोशिश कीजिए कि साइड में सीधे झुकें, घूमें नहीं"),
      severity: "minor",
      phase: "active",
      test: (f) => Math.abs(shouldersYaw(f)) > 22,
    },
  ],
  dose: { sets: 1, reps: 10, restSeconds: 10 },
  reference: { value: 30, note: "Typical adult lateral trunk flexion 25-35 degrees" },
  calibration: "draft",
};

export const trunkRotation: ExerciseDefinition = {
  id: "trunk-rotation",
  name: t("Standing trunk rotation", "खड़े होकर कमर घुमाना"),
  region: "spine",
  tags: ["back-pain", "mobility", "thoracic"],
  view: "front",
  position: "standing",
  kind: "reps",
  laterality: "alternating",
  summary: t("Cross your arms on your chest and turn your upper body side to side.", "हाथ छाती पर क्रॉस करके ऊपर का शरीर दोनों तरफ़ घुमाइए।"),
  setup: t("Stand facing the camera, arms crossed over your chest.", "कैमरे की तरफ़ मुँह करके खड़े होइए, हाथ छाती पर क्रॉस।"),
  steps: [
    t("Keep your hips facing the camera.", "हिप्स कैमरे की तरफ़ रखिए।"),
    t("Turn your shoulders to one side, then the other.", "कंधों को एक तरफ़ घुमाइए, फिर दूसरी तरफ़।"),
  ],
  precautions: [t("Move slowly and within a pain-free range.", "धीरे-धीरे कीजिए, बस वहीं तक जहाँ तक दर्द न हो।")],
  required: reqBoth("Shoulder", "Hip"),
  metric: {
    label: "Trunk rotation",
    unit: "deg",
    baselineOf: (f) => wrap(shouldersYaw(f) - hipsYaw(f)),
    baselineLimit: 20, // must start with shoulders square to the hips
    compute: (f, side, { baseline }) => {
      const d = wrap(shouldersYaw(f) - hipsYaw(f) - (baseline ?? 0));
      return side === "left" ? Math.max(0, d) : Math.max(0, -d);
    },
  },
  reps: { rest: 0, target: 40, minRepMs: 800 },
  faults: [
    {
      id: "hips-turning",
      uses: () => [LM.leftHip, LM.rightHip],
      message: t("Your hips are turning a little", "हिप्स थोड़े घूम रहे हैं"),
      cue: t("Try keeping your hips facing forward", "कोशिश कीजिए कि हिप्स सामने की तरफ़ रहें"),
      severity: "minor",
      phase: "active",
      test: (f) => Math.abs(hipsYaw(f)) > 18,
    },
  ],
  dose: { sets: 1, reps: 10, restSeconds: 10 },
  calibration: "draft",
};

export const backExtension: ExerciseDefinition = {
  id: "back-extension",
  name: t("Standing back extension", "खड़े होकर पीछे झुकना"),
  region: "spine",
  tags: ["back-pain", "disc", "posture", "mckenzie"],
  view: "side",
  position: "standing",
  kind: "reps",
  laterality: "bilateral",
  summary: t("Hands on your lower back, gently lean backwards.", "हाथ कमर पर रखकर धीरे से पीछे झुकिए।"),
  setup: t("Stand side-on to the camera, hands on your lower back.", "कैमरे की तरफ़ साइड से खड़े होइए, हाथ कमर पर।"),
  steps: [
    t("Stand tall and still for a moment.", "सीधे खड़े होकर एक पल रुकिए।"),
    t("Lean back from the waist, supporting with your hands.", "हाथों का सहारा लेकर कमर से पीछे झुकिए।"),
    t("Return to upright.", "सीधे वापस आइए।"),
  ],
  precautions: [t("Stop if leg pain increases or spreads.", "पैर में दर्द बढ़े या फैले तो रुक जाइए।")],
  required: req("Shoulder", "Hip", "Knee", "Ankle"),
  metric: {
    label: "Trunk extension",
    unit: "deg",
    baselineOf: (f) => -trunkForward(f),
    // The start reading must be taken standing upright (not bent forward).
    baselineLimit: 10,
    compute: (f, _s, { baseline }) => -trunkForward(f) - (baseline ?? 0),
  },
  // Back to upright = within 6 degrees of the start (people rarely return exactly).
  reps: { rest: 0, target: 20, minRepMs: 800, exit: 0.3 },
  faults: [kneeBent(150)],
  dose: { sets: 1, reps: 10, restSeconds: 10 },
  calibration: "draft",
};

export const birdDog: ExerciseDefinition = {
  id: "bird-dog",
  name: t("Bird dog", "बर्ड डॉग"),
  region: "core",
  tags: ["back-pain", "core", "stability"],
  view: "side",
  position: "quadruped",
  kind: "reps",
  laterality: "alternating",
  summary: t("On hands and knees, reach one arm forward and the opposite leg back.", "हाथ और घुटने के बल आइए, एक हाथ आगे और उल्टा पैर पीछे फैलाइए।"),
  setup: t("Get on hands and knees side-on to the camera, back flat.", "कैमरे की तरफ़ साइड से हाथ और घुटने के बल आइए, पीठ सीधी।"),
  steps: [
    t("Brace your stomach gently.", "पेट को हल्का सा कसिए।"),
    t("Reach your right arm forward and left leg back. Hold 2 seconds.", "राइट हाथ आगे और लेफ़्ट पैर पीछे फैलाइए। 2 सेकंड रुकिए।"),
    t("Return and switch sides.", "वापस आइए और साइड बदलिए।"),
  ],
  precautions: [t("Keep your back flat; don't let your hips rotate.", "पीठ सीधी रखिए; हिप्स को घूमने मत दीजिए।")],
  required: (s: Side) => [
    LM.leftShoulder,
    LM.rightShoulder,
    LM.leftHip,
    LM.rightHip,
    LM[`${otherSide(s)}Elbow`],
    LM[`${s}Knee`],
  ],
  metric: {
    // side = the leg that lifts; the opposite arm reaches.
    label: "Limb extension",
    unit: "deg",
    compute: (f, s) => {
      const arm = armElevation(f, otherSide(s));
      const leg = joint(f, s, "Shoulder", "Hip", "Knee");
      if (arm === null || leg === null) return null;
      return Math.min(arm, leg);
    },
  },
  reps: { rest: 100, target: 160, holdMs: 1500, minRepMs: 1200 },
  faults: [
    {
      id: "back-not-flat",
      uses: req("Shoulder", "Hip"),
      message: t("Your back is a little uneven", "पीठ थोड़ी ऊपर-नीचे है"),
      cue: t("Try keeping your back flat, like a table", "कोशिश कीजिए कि पीठ मेज़ की तरह सीधी रहे"),
      severity: "minor",
      phase: "active",
      test: (f) => {
        const sh = mid2(img(f, LM.leftShoulder), img(f, LM.rightShoulder));
        const hp = mid2(img(f, LM.leftHip), img(f, LM.rightHip));
        return Math.abs(tilt(sh, hp)) > 20;
      },
    },
  ],
  dose: { sets: 1, reps: 10, restSeconds: 10 },
  calibration: "draft",
};

export const gluteBridge: ExerciseDefinition = {
  id: "glute-bridge",
  name: t("Glute bridge", "ग्लूट ब्रिज"),
  region: "hip",
  tags: ["back-pain", "glutes", "strength"],
  view: "side",
  position: "supine",
  kind: "reps",
  laterality: "bilateral",
  summary: t("Lying on your back with knees bent, lift your hips.", "पीठ के बल लेटकर घुटने मोड़िए और हिप्स ऊपर उठाइए।"),
  setup: t("Lie on your back side-on to the camera, knees bent, feet flat.", "कैमरे की तरफ़ साइड से पीठ के बल लेटिए, घुटने मुड़े हुए, पैर ज़मीन पर।"),
  steps: [
    t("Squeeze your buttocks and lift your hips until body is in a line from shoulders to knees.", "ग्लूट्स कसकर हिप्स ऊपर उठाइए, जब तक कंधे से घुटने तक सीधी लाइन न बन जाए।"),
    t("Hold for 2 seconds, then lower slowly.", "2 सेकंड रुकिए, फिर धीरे से नीचे आइए।"),
  ],
  precautions: [t("Don't over-arch your lower back.", "कमर को ज़्यादा मत मोड़िए।")],
  required: req("Shoulder", "Hip", "Knee", "Ankle"),
  metric: {
    label: "Hip extension",
    unit: "deg",
    compute: (f, s) => joint(f, s, "Shoulder", "Hip", "Knee"),
    // Phase 3 EX2 / LR3: each side's hip angle, reported per rep (analysis only; counting unchanged).
    perSide: (f, s) => joint(f, s, "Shoulder", "Hip", "Knee"),
  },
  // Full rep: hips up to about 160 degrees (shoulders-hips-knees nearly straight), held 1.5 s.
  reps: { rest: 125, target: 165, holdMs: 1500, minRepMs: 1200 },
  faults: [
    {
      id: "heel-lift",
      message: t("Your heels are lifting a little", "एड़ियाँ थोड़ी ऊपर उठ रही हैं"),
      cue: t("Try keeping your feet flat on the floor", "कोशिश कीजिए कि पूरा पैर ज़मीन पर टिका रहे"),
      severity: "minor",
      phase: "active",
      test: () => false,
      // Heel height above the toes, compared with the person's own resting value: a fixed
      // limit gave false alarms with the phone on the floor (23 Nov 2026 phone test).
      measure: (f, s) => imgToCm(f, img(f, LM[`${s}FootIndex`]).y - img(f, LM[`${s}Heel`]).y),
      rise: 6,
      uses: (s) => [LM[`${s}Heel`], LM[`${s}FootIndex`]],
    },
  ],
  dose: { sets: 1, reps: 10, restSeconds: 10 },
  calibration: "draft",
};

export const straightLegRaise: ExerciseDefinition = {
  id: "straight-leg-raise",
  name: t("Straight leg raise", "सीधा पैर उठाना"),
  region: "hip",
  tags: ["sciatica", "back-pain", "knee", "strength", "assessment"],
  view: "side",
  position: "supine",
  kind: "reps",
  laterality: "unilateral",
  summary: t("Lying on your back, lift one straight leg.", "पीठ के बल लेटकर एक पैर सीधा रखकर ऊपर उठाइए।"),
  setup: t("Lie on your back side-on to the camera, working leg nearest the camera. Bend the other knee.", "कैमरे की तरफ़ साइड से पीठ के बल लेटिए, जो पैर उठाना है वो कैमरे के पास रहे। दूसरा घुटना मोड़ लीजिए।"),
  steps: [
    t("Tighten the thigh of the straight leg.", "सीधे पैर की जाँघ को कसिए।"),
    t("Lift the leg slowly to the height of the other knee or as comfortable.", "पैर को धीरे-धीरे दूसरे घुटने जितना ऊँचा उठाइए।"),
    t("Lower slowly.", "धीरे से नीचे लाइए।"),
  ],
  precautions: [t("Stop if you feel shooting pain down the leg.", "पैर में तेज़ चुभन वाला दर्द हो तो रुक जाइए।")],
  required: req("Shoulder", "Hip", "Knee", "Ankle"),
  metric: {
    label: "Hip flexion",
    unit: "deg",
    compute: (f, s) => {
      const a = joint(f, s, "Shoulder", "Hip", "Knee");
      return a === null ? null : 180 - a;
    },
  },
  reps: { rest: 5, target: 55, minRepMs: 900 },
  faults: [
    {
      id: "knee-bent",
      message: t("Your knee is bending a little", "घुटना थोड़ा मुड़ रहा है"),
      cue: t("Try keeping your knee straight", "कोशिश कीजिए कि घुटना सीधा रहे"),
      severity: "major",
      phase: "active",
      test: (f, s) => (joint(f, s, "Hip", "Knee", "Ankle") ?? 180) < 160,
      uses: req("Hip", "Knee", "Ankle"),
    },
  ],
  dose: { sets: 1, reps: 10, restSeconds: 10 },
  reference: { value: 70, note: "Typical pain-free straight leg raise 70-90 degrees" },
  calibration: "draft",
};

export const spineExercises = [forwardBend, sideBend, trunkRotation, backExtension, birdDog, gluteBridge, straightLegRaise];

