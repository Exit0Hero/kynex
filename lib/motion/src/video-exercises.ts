import type { ExerciseDefinition, ExerciseKind, Laterality, Region } from "./types.ts";

/**
 * The team's 15 exercises that come with a video (added 11 Dec 2026). The camera does not know these:
 * the patient watches the video and counts by tapping (or uses the hold timer). The words are the
 * video's own voice-over. Drafts: no physio has approved the videos, the words or the doses.
 * The videos are artifacts/web/public/exercise-videos/<id>.mp4, the pictures art/ex/<id>.jpg.
 */
export interface VideoExercise {
  id: string;
  region: Region;
  position: ExerciseDefinition["position"] | "side-lying";
  view: "side";
  kind: ExerciseKind;
  laterality: Laterality;
  name: ExerciseDefinition["name"];
  summary: ExerciseDefinition["summary"];
  setup: ExerciseDefinition["setup"];
  steps: ExerciseDefinition["steps"];
  precautions: ExerciseDefinition["precautions"];
  tags: string[];
  dose: ExerciseDefinition["dose"];
  calibration: "no-camera";
  /* Empty camera fields, so code that reads a camera exercise can read one of these too. */
  faults: ExerciseDefinition["faults"];
  reps?: undefined;
  hold?: undefined;
  metric: Pick<ExerciseDefinition["metric"], "unit">;
}

type Words = "id" | "region" | "position" | "kind" | "laterality" | "name" | "summary" | "setup" | "steps" | "dose";

const video = (e: Pick<VideoExercise, Words>): VideoExercise => ({
  ...e,
  view: "side",
  precautions: [],
  tags: ["video"],
  calibration: "no-camera",
  faults: [],
  metric: { unit: "deg" },
});

/**
 * The exercises shown by video and counted by tapping. Since 18 Dec 2026 only four are left: the project head put them on hold
 * ("the video we generated was completely wrong in terms of form... we'll be redoing the videos"). The other eleven are camera
 * exercises now (exercises/video-moved.ts), counted like the rest.
 */
export const VIDEO_EXERCISES: readonly VideoExercise[] = [
  video({
    id: "diaphragmatic-breathing",
    region: "core",
    position: "supine",
    kind: "reps",
    laterality: "bilateral",
    name: { en: "Diaphragmatic breathing", hi: "पेट से साँस लेना" },
    summary: { en: "This relaxes your body and wakes up the deep muscles that support your spine.", hi: "इससे शरीर को आराम मिलता है और रीढ़ को सहारा देने वाली अंदर की मांसपेशियाँ जागती हैं।" },
    setup: { en: "Lie on your back with your knees bent. Rest one hand on your chest and the other on your belly.", hi: "पीठ के बल लेटिए और घुटने मोड़ लीजिए। एक हाथ छाती पर रखिए और दूसरा पेट पर।" },
    steps: [
      { en: "Breathe in slowly through your nose and let your belly rise.", hi: "नाक से धीरे-धीरे साँस अंदर लीजिए और पेट को ऊपर उठने दीजिए।" },
      { en: "Your chest stays still.", hi: "छाती हिले नहीं।" },
      { en: "Now breathe out gently through your mouth and feel your belly sink.", hi: "अब मुँह से आराम से साँस छोड़िए और महसूस कीजिए कि पेट नीचे जा रहा है।" },
      { en: "Keep it slow and easy.", hi: "साँस धीमी और आरामदायक रखिए।" },
    ],
    dose: { sets: 1, reps: 10, restSeconds: 10 },
  }),
  video({
    id: "hip-abduction-gluteus-medius",
    region: "hip",
    position: "side-lying",
    kind: "reps",
    laterality: "unilateral",
    name: { en: "Hip lifts for the gluteus medius", hi: "करवट लेकर पैर ऊपर और पीछे उठाना" },
    summary: { en: "This strengthens the muscle at the side of your hip that keeps your pelvis level.", hi: "इससे हिप्स के बगल की वह मसल मज़बूत होती है जो कमर के निचले हिस्से को बराबर रखती है।" },
    setup: { en: "Lie on your side with your lower knee bent. Keep your top leg straight.", hi: "करवट लेकर लेटिए, नीचे वाला घुटना मोड़ लीजिए। ऊपर वाला पैर सीधा रखिए।" },
    steps: [
      { en: "Slowly lift it up and slightly back, turning your toes a little towards the ceiling.", hi: "इसे धीरे-धीरे ऊपर और थोड़ा पीछे उठाइए, पंजा हल्का सा छत की तरफ़ घुमाते हुए।" },
      { en: "Do not let your hips roll back.", hi: "हिप्स को पीछे की तरफ़ लुढ़कने मत दीजिए।" },
      { en: "Hold.", hi: "यहीं रुकिए।" },
      { en: "Then lower slowly.", hi: "फिर धीरे-धीरे नीचे लाइए।" },
    ],
    dose: { sets: 1, reps: 10, restSeconds: 10 },
  }),
  video({
    id: "hip-abduction-gluteus-minimus",
    region: "hip",
    position: "side-lying",
    kind: "reps",
    laterality: "unilateral",
    name: { en: "Hip lifts for the gluteus minimus", hi: "करवट लेकर पैर हिप्स की ऊँचाई तक उठाना" },
    summary: { en: "This strengthens the deep muscle at the side of your hip, for steadier walking.", hi: "इससे हिप्स के बगल की अंदर वाली मसल मज़बूत होती है, जिससे चाल बैलेंस में रहती है।" },
    setup: { en: "Lie on your side with your lower knee bent. Keep your top leg straight, a little in front of you.", hi: "करवट लेकर लेटिए, नीचे वाला घुटना मोड़ लीजिए। ऊपर वाला पैर सीधा रखिए, थोड़ा आगे की तरफ़।" },
    steps: [
      { en: "Point your toes slightly down.", hi: "पंजा हल्का सा नीचे की तरफ़ रखिए।" },
      { en: "Slowly lift the leg to hip height.", hi: "धीरे-धीरे पैर को हिप्स की ऊँचाई तक उठाइए।" },
      { en: "Keep your hips stacked, one above the other.", hi: "दोनों हिप्स एक के ऊपर एक रखिए।" },
      { en: "Hold.", hi: "यहीं रुकिए।" },
      { en: "Then lower slowly.", hi: "फिर धीरे-धीरे नीचे लाइए।" },
    ],
    dose: { sets: 1, reps: 10, restSeconds: 10 },
  }),
  video({
    id: "pelvic-tilts-ball",
    region: "spine",
    position: "seated",
    kind: "reps",
    laterality: "bilateral",
    name: { en: "Pelvic tilts on the ball", hi: "बॉल पर पेल्विक टिल्ट" },
    summary: { en: "This gently loosens your lower back and teaches you to control your pelvis.", hi: "इससे कमर धीरे-धीरे खुलती है और पेल्विस पर कंट्रोल आता है।" },
    setup: { en: "Sit tall on the ball with your feet flat on the floor. Rest your hands on your hips.", hi: "बॉल पर सीधे बैठिए, पैर ज़मीन पर पूरे टिके हुए। हाथ हिप्स पर रखिए।" },
    steps: [
      { en: "Slowly tip your pelvis forward and let your lower back arch a little.", hi: "धीरे-धीरे पेल्विस को आगे की तरफ़ झुकाइए और कमर में हल्का सा मोड़ आने दीजिए।" },
      { en: "Then slowly tip it back and let your lower back round.", hi: "फिर धीरे-धीरे पीछे की तरफ़ झुकाइए और कमर को गोल होने दीजिए।" },
      { en: "Keep your shoulders still.", hi: "कंधे हिलने मत दीजिए।" },
      { en: "Small, smooth movements.", hi: "छोटी और आराम वाली मूवमेंट।" },
    ],
    dose: { sets: 1, reps: 10, restSeconds: 10 },
  }),
];

const byId = new Map(VIDEO_EXERCISES.map((e) => [e.id, e]));

export function getVideoExercise(id: string): VideoExercise | undefined {
  return byId.get(id);
}
