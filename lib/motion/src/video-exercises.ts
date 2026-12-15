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
    id: "corner-stretch",
    region: "shoulder",
    position: "standing",
    kind: "hold",
    laterality: "bilateral",
    name: { en: "Corner stretch", hi: "कोने में स्ट्रेच" },
    summary: { en: "This opens the chest and the front of your shoulders, and helps you stand taller.", hi: "इससे छाती और कंधों का आगे का हिस्सा खुलता है, और आप सीधे खड़े हो पाते हैं।" },
    setup: { en: "Face a corner and place your forearms on the walls, elbows at shoulder height. Put one foot a little forward.", hi: "कोने की तरफ़ मुँह करके खड़े होइए और दोनों बाज़ू दीवारों पर रखिए, कोहनियाँ कंधों की ऊँचाई पर। एक पैर थोड़ा आगे रखिए।" },
    steps: [
      { en: "Slowly lean your chest towards the corner until you feel a gentle stretch across your chest.", hi: "धीरे-धीरे छाती को कोने की तरफ़ ले जाइए, जब तक छाती पर हल्का खिंचाव महसूस न हो।" },
      { en: "Hold it there and keep breathing.", hi: "यहीं रुकिए और साँस लेते रहिए।" },
      { en: "Then slowly come back.", hi: "फिर धीरे-धीरे वापस आइए।" },
    ],
    dose: { sets: 1, holdSeconds: 10, restSeconds: 10 },
  }),
  video({
    id: "glutes-all-fours-foam-pads",
    region: "hip",
    position: "quadruped",
    kind: "reps",
    laterality: "unilateral",
    name: { en: "Glute lifts on all fours", hi: "हाथ और घुटनों के बल पैर उठाना" },
    summary: { en: "This strengthens the muscles of your hips, which take load off your lower back.", hi: "इससे हिप्स की मांसपेशियाँ मज़बूत होती हैं, जिससे कमर पर ज़ोर कम पड़ता है।" },
    setup: { en: "Come onto your hands and knees on the foam pads, hands under shoulders, knees under hips. Keep your back flat.", hi: "फ़ोम पैड पर हाथ और घुटनों के बल आइए, हाथ कंधों के नीचे और घुटने हिप्स के नीचे। पीठ सीधी रखिए।" },
    steps: [
      { en: "Slowly lift one leg, knee bent, until your thigh is level with your back.", hi: "धीरे-धीरे एक पैर उठाइए, घुटना मुड़ा हुआ, जब तक जांघ पीठ के बराबर न आ जाए।" },
      { en: "Hold.", hi: "यहीं रुकिए।" },
      { en: "Then lower it slowly.", hi: "फिर धीरे-धीरे नीचे लाइए।" },
      { en: "Keep your hips steady and your tummy gently drawn in.", hi: "हिप्स हिलने मत दीजिए और पेट को हल्का सा अंदर खींचकर रखिए।" },
    ],
    dose: { sets: 1, reps: 10, restSeconds: 10 },
  }),
  video({
    id: "lower-traps-wall-band",
    region: "shoulder",
    position: "standing",
    kind: "reps",
    laterality: "bilateral",
    name: { en: "Lower trapezius against the wall with a band", hi: "दीवार के सहारे बैंड से कंधों की कसरत" },
    summary: { en: "This strengthens the muscles between and below your shoulder blades, for better posture.", hi: "इससे कंधे की हड्डियों के बीच और नीचे की मांसपेशियाँ मज़बूत होती हैं, और पोस्चर बेहतर होता है।" },
    setup: { en: "Stand with your back and head against the wall. Hold the band between your hands, elbows bent.", hi: "पीठ और सिर दीवार से लगाकर खड़े होइए। दोनों हाथों के बीच बैंड पकड़िए, कोहनियाँ मुड़ी हुई।" },
    steps: [
      { en: "Gently pull the band apart and slide your arms up into a wide Y.", hi: "बैंड को धीरे से बाहर की तरफ़ खींचिए और बाज़ू ऊपर सरकाकर चौड़ा Y बनाइए।" },
      { en: "Keep your shoulders down, away from your ears.", hi: "कंधे नीचे रखिए, कानों से दूर।" },
      { en: "Hold.", hi: "यहीं रुकिए।" },
      { en: "Then slowly slide back down.", hi: "फिर धीरे-धीरे नीचे आइए।" },
    ],
    dose: { sets: 1, reps: 10, restSeconds: 10 },
  }),
  video({
    id: "squats-foam-pad",
    region: "knee",
    position: "standing",
    kind: "reps",
    laterality: "bilateral",
    name: { en: "Squats on a foam pad", hi: "फ़ोम पैड पर स्क्वाट" },
    summary: { en: "This strengthens your legs and hips and trains your balance.", hi: "इससे टाँगें और हिप्स मज़बूत होते हैं और बैलेंस की ट्रेनिंग होती है।" },
    setup: { en: "Stand on the pad with your feet hip-width apart.", hi: "पैड पर खड़े होइए, पैर हिप्स जितनी दूरी पर।" },
    steps: [
      { en: "Slowly push your hips back and bend your knees, as if sitting into a chair.", hi: "धीरे-धीरे हिप्स पीछे ले जाइए और घुटने मोड़िए, जैसे कुर्सी पर बैठ रहे हों।" },
      { en: "Reach your arms forward for balance and keep your chest up.", hi: "बैलेंस के लिए हाथ आगे रखिए और छाती ऊपर।" },
      { en: "Pause at the bottom.", hi: "नीचे थोड़ा रुकिए।" },
      { en: "Then press through your heels and stand tall again.", hi: "फिर एड़ियों पर ज़ोर देकर सीधे खड़े हो जाइए।" },
      { en: "Move slowly and stay in control.", hi: "धीरे और कंट्रोल के साथ कीजिए।" },
    ],
    dose: { sets: 1, reps: 10, restSeconds: 10 },
  }),
  video({
    id: "wall-push-ups",
    region: "shoulder",
    position: "standing",
    kind: "reps",
    laterality: "bilateral",
    name: { en: "Wall push-ups", hi: "दीवार पुश-अप" },
    summary: { en: "This strengthens your arms, chest and shoulders without loading your back.", hi: "इससे कमर पर बोझ डाले बिना बाज़ू, छाती और कंधे मज़बूत होते हैं।" },
    setup: { en: "Stand an arm's length from the wall. Place your hands flat on the wall at shoulder height. Keep your body in one straight line.", hi: "दीवार से एक हाथ की दूरी पर खड़े होइए। हथेलियाँ कंधों की ऊँचाई पर दीवार पर रखिए। पूरा शरीर एक सीधी रेखा में रखिए।" },
    steps: [
      { en: "Slowly bend your elbows and bring your chest towards the wall.", hi: "धीरे-धीरे कोहनियाँ मोड़िए और छाती को दीवार की तरफ़ लाइए।" },
      { en: "Pause.", hi: "थोड़ा रुकिए।" },
      { en: "Then push back slowly until your arms are straight.", hi: "फिर धीरे-धीरे पीछे जाइए, जब तक बाज़ू सीधे न हो जाएँ।" },
      { en: "Keep your tummy gently drawn in.", hi: "पेट को हल्का सा अंदर खींचकर रखिए।" },
    ],
    dose: { sets: 1, reps: 10, restSeconds: 10 },
  }),
  video({
    id: "lats-light-band",
    region: "spine",
    position: "standing",
    kind: "reps",
    laterality: "bilateral",
    name: { en: "Lat pull-downs with a light band", hi: "हल्के बैंड से पीठ की कसरत" },
    summary: { en: "This strengthens the large muscles of your back that support your spine.", hi: "इससे पीठ की बड़ी मांसपेशियाँ मज़बूत होती हैं, जो रीढ़ को सहारा देती हैं।" },
    setup: { en: "Hold the band with both hands, arms straight in front of you. Stand tall.", hi: "दोनों हाथों से बैंड पकड़िए, बाज़ू सामने सीधे। सीधे खड़े होइए।" },
    steps: [
      { en: "Slowly pull your hands down and back until they reach your hips.", hi: "धीरे-धीरे हाथों को नीचे और पीछे खींचिए, हिप्स तक।" },
      { en: "Squeeze your shoulder blades together.", hi: "कंधे की हड्डियों को पास लाइए।" },
      { en: "Hold.", hi: "यहीं रुकिए।" },
      { en: "Then let your arms return slowly.", hi: "फिर बाज़ू धीरे-धीरे वापस ले जाइए।" },
      { en: "Keep your elbows straight and your body still.", hi: "कोहनियाँ सीधी रखिए और शरीर हिले नहीं।" },
    ],
    dose: { sets: 1, reps: 10, restSeconds: 10 },
  }),
  video({
    id: "side-walking",
    region: "hip",
    position: "standing",
    kind: "reps",
    laterality: "bilateral",
    name: { en: "Side walking", hi: "बगल में चलना" },
    summary: { en: "This strengthens the muscles on the outside of your hips, which keep your pelvis steady when you walk.", hi: "इससे हिप्स के बाहर की मांसपेशियाँ मज़बूत होती हैं, जो चलते समय कमर के निचले हिस्से को टिकाए रखती हैं।" },
    setup: { en: "Stand with your feet hip-width apart and bend your knees a little. Keep your toes pointing forward.", hi: "पैर हिप्स जितनी दूरी पर रखकर खड़े होइए और घुटने थोड़े मोड़िए। पंजे सामने की तरफ़ रखिए।" },
    steps: [
      { en: "Step slowly to one side, then bring the other foot in.", hi: "धीरे-धीरे एक तरफ़ कदम रखिए, फिर दूसरा पैर पास लाइए।" },
      { en: "Stay low and keep your body upright.", hi: "थोड़ा झुके रहिए और शरीर सीधा रखिए।" },
      { en: "Then step back the other way.", hi: "फिर दूसरी तरफ़ वापस आइए।" },
      { en: "Slow, steady steps.", hi: "धीमे और बराबर कदम।" },
    ],
    dose: { sets: 1, reps: 10, restSeconds: 10 },
  }),
  video({
    id: "lower-traps-ball",
    region: "shoulder",
    position: "prone",
    kind: "reps",
    laterality: "bilateral",
    name: { en: "Lower trapezius on the ball", hi: "बॉल पर कंधों की कसरत" },
    summary: { en: "This strengthens the muscles that hold your shoulder blades in place.", hi: "इससे वे मांसपेशियाँ मज़बूत होती हैं जो कंधे की हड्डियों को अपनी जगह पर रखती हैं।" },
    setup: { en: "Lie with your tummy on the ball, legs straight, toes on the floor. Let your arms hang down.", hi: "पेट के बल बॉल पर लेटिए, टाँगें सीधी, पंजे ज़मीन पर। बाज़ू नीचे लटकने दीजिए।" },
    steps: [
      { en: "With your thumbs pointing up, slowly lift both arms into a Y.", hi: "अंगूठे ऊपर की तरफ़ रखकर धीरे-धीरे दोनों बाज़ू Y के आकार में उठाइए।" },
      { en: "Draw your shoulder blades down and back.", hi: "कंधे की हड्डियों को नीचे और पीछे खींचिए।" },
      { en: "Hold.", hi: "यहीं रुकिए।" },
      { en: "Then lower slowly.", hi: "फिर धीरे-धीरे नीचे लाइए।" },
      { en: "Keep your neck long and your eyes on the floor.", hi: "गर्दन सीधी रखिए और नज़र ज़मीन पर।" },
    ],
    dose: { sets: 1, reps: 10, restSeconds: 10 },
  }),
  video({
    id: "ball-squats",
    region: "knee",
    position: "standing",
    kind: "reps",
    laterality: "bilateral",
    name: { en: "Ball squats", hi: "बॉल स्क्वाट" },
    summary: { en: "This strengthens your thighs and hips while the ball supports your back.", hi: "इससे जांघें और हिप्स मज़बूत होते हैं, और बॉल आपकी पीठ को सहारा देती है।" },
    setup: { en: "Place the ball between your lower back and the wall. Step your feet a little forward, hip-width apart. Lean gently into the ball.", hi: "बॉल को कमर और दीवार के बीच रखिए। पैर थोड़ा आगे रखिए, हिप्स जितनी दूरी पर। बॉल पर हल्का सा टेक लगाइए।" },
    steps: [
      { en: "Slowly bend your knees and slide down, letting the ball roll with you.", hi: "धीरे-धीरे घुटने मोड़कर नीचे सरकिए, बॉल को साथ में घूमने दीजिए।" },
      { en: "Pause.", hi: "थोड़ा रुकिए।" },
      { en: "Then push through your heels and rise slowly.", hi: "फिर एड़ियों पर ज़ोर देकर धीरे-धीरे ऊपर आइए।" },
      { en: "Keep your knees in line with your toes.", hi: "घुटने पंजों की सीध में रखिए।" },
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
    id: "rows-medium-band",
    region: "spine",
    position: "standing",
    kind: "reps",
    laterality: "bilateral",
    name: { en: "Rows with a band", hi: "बैंड से रोइंग" },
    summary: { en: "This strengthens your upper back and helps you hold a good posture.", hi: "इससे पीठ का ऊपरी हिस्सा मज़बूत होता है और अच्छा पोस्चर बनाए रखने में मदद मिलती है।" },
    setup: { en: "Hold the band with both hands, arms straight in front of you. Stand tall with your knees soft.", hi: "दोनों हाथों से बैंड पकड़िए, बाज़ू सामने सीधे। सीधे खड़े होइए, घुटने थोड़े ढीले।" },
    steps: [
      { en: "Slowly pull your elbows straight back, close to your sides.", hi: "धीरे-धीरे कोहनियों को सीधा पीछे खींचिए, शरीर के पास रखते हुए।" },
      { en: "Squeeze your shoulder blades together.", hi: "कंधे की हड्डियों को पास लाइए।" },
      { en: "Hold.", hi: "यहीं रुकिए।" },
      { en: "Then let your arms straighten slowly.", hi: "फिर बाज़ू धीरे-धीरे सीधे कीजिए।" },
      { en: "Keep your shoulders relaxed, away from your ears.", hi: "कंधे ढीले रखिए, कानों से दूर।" },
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
  video({
    id: "hamstring-stretch-belt",
    region: "knee",
    position: "supine",
    kind: "hold",
    laterality: "unilateral",
    name: { en: "Hamstring stretch with a belt", hi: "बेल्ट से जांघ के पीछे का स्ट्रेच" },
    summary: { en: "This eases tightness at the back of your thigh, which often pulls on the lower back.", hi: "इससे जांघ के पीछे की जकड़न कम होती है, जो अक्सर कमर पर खिंचाव डालती है।" },
    setup: { en: "Lie on your back and loop the belt around one foot. Keep that knee straight.", hi: "पीठ के बल लेटिए और बेल्ट को एक पैर के तलवे पर लगाइए। उस घुटने को सीधा रखिए।" },
    steps: [
      { en: "Slowly raise the leg, using the belt to guide it, until you feel a gentle stretch behind your thigh.", hi: "बेल्ट के सहारे धीरे-धीरे पैर ऊपर उठाइए, जब तक जांघ के पीछे हल्का खिंचाव महसूस न हो।" },
      { en: "Hold and breathe.", hi: "यहीं रुकिए और साँस लेते रहिए।" },
      { en: "Then lower slowly.", hi: "फिर धीरे-धीरे नीचे लाइए।" },
      { en: "Keep your other leg flat on the floor.", hi: "दूसरा पैर ज़मीन पर सीधा रखिए।" },
    ],
    dose: { sets: 1, holdSeconds: 10, restSeconds: 10 },
  }),
];

const byId = new Map(VIDEO_EXERCISES.map((e) => [e.id, e]));

export function getVideoExercise(id: string): VideoExercise | undefined {
  return byId.get(id);
}
