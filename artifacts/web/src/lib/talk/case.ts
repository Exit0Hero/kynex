import { byId, chosenLabels, type Answers, type Lang } from "./questions.ts";

/**
 * The "case picture": a plain summary of what kind of case the answers point to, for the physio.
 *
 * It is NOT a diagnosis and it is not made by the AI. These are fixed, simple rules that sort the
 * patient's own answers under the headings QI Spine's doctors already use (how long, where it
 * travels, how severe, how easily it flares, and anything a doctor should see first).
 *
 * DRAFT: the cut-offs below are common clinical conventions and our reading of the two QI Spine
 * documents. QI Spine's doctor must confirm or change them before any real use.
 */
export interface CaseLine {
  label: string;
  value: string;
  /** "alert" lines are things a doctor should look at before a plan is made. */
  tone: "plain" | "alert";
}

const T = {
  area: { en: "Main area", hi: "मुख्य जगह" },
  duration: { en: "How long", hi: "कब से" },
  spread: { en: "Where it travels", hi: "कहाँ तक फैलता है" },
  severity: { en: "Severity", hi: "तीव्रता" },
  flare: { en: "How easily it flares", hi: "कितनी आसानी से बढ़ता है" },
  behaviour: { en: "How it behaves", hi: "व्यवहार" },
  review: { en: "For the doctor to see first", hi: "डॉक्टर पहले देखें" },
} as const;

const pick = (a: Answers, id: string) => a[id]?.choices?.[0];
const has = (a: Answers, id: string, c: string) => a[id]?.choices?.includes(c) ?? false;

export function casePicture(answers: Answers, lang: Lang, age: number | undefined): CaseLine[] {
  const en = lang === "en";
  const lines: CaseLine[] = [];
  const add = (key: keyof typeof T, value: string | undefined, tone: CaseLine["tone"] = "plain") => {
    if (value) lines.push({ label: T[key][lang], value, tone });
  };

  // Main area, in the patient's choice.
  const whereQ = byId.get("where_most")!;
  const where = answers.where_most;
  const main = [...chosenLabels(whereQ, where, lang), ...(where?.other ? [where.other] : [])].join(", ");
  const elsewhere = answers.other_areas;
  const also = [...chosenLabels(byId.get("other_areas")!, elsewhere, lang).filter((_, i) => elsewhere?.choices?.[i] !== "none"), ...(elsewhere?.other ? [elsewhere.other] : [])].join(", ");
  add("area", main ? (also ? `${main}; ${en ? "also" : "साथ में"} ${also.toLowerCase()}` : main) : also || undefined);

  // How long: the doctor's spec sorts this as acute (up to 3 weeks), subacute (3 weeks to 3 months), chronic (over 3 months).
  const long = pick(answers, "how_long");
  add(
    "duration",
    long === "lt7d"
      ? en ? "Acute (under a week)" : "नया (एक हफ़्ते से कम)"
      : long === "8d_1m"
        ? en ? "Acute to subacute (up to a month)" : "नया से मध्यम (एक महीने तक)"
        : long === "1_3m"
          ? en ? "Subacute (1 to 3 months)" : "मध्यम (1 से 3 महीने)"
          : long === "gt3m" || long === "gt1y"
            ? en ? "Chronic (over 3 months)" : "पुराना (3 महीने से ज़्यादा)"
            : undefined,
  );

  // Where it travels, in the words of the doctor app's "Symptoms" list (centre / asymmetrical / central symmetrical, above or below knee or elbow).
  const spread = pick(answers, "spread");
  const far = pick(answers, "how_far");
  const joint = pick(answers, "where_most") === "neck" ? (en ? "elbow" : "कोहनी") : pick(answers, "where_most") === "other" ? (en ? "knee or elbow" : "घुटने या कोहनी") : en ? "knee" : "घुटने";
  const reach = far === "above" ? (en ? `above the ${joint}` : `${joint} के ऊपर तक`) : far === "below" ? (en ? `below the ${joint}` : `${joint} के नीचे तक`) : "";
  add(
    "spread",
    spread === "stays"
      ? en ? "Stays in one place (centre pain)" : "एक ही जगह रहता है"
      : spread === "one_side"
        ? en ? `One side (asymmetrical)${reach ? `, ${reach}` : ""}` : `एक तरफ़${reach ? `, ${reach}` : ""}`
        : spread === "both_sides"
          ? en ? `Both sides (symmetrical)${reach ? `, ${reach}` : ""}` : `दोनों तरफ़${reach ? `, ${reach}` : ""}`
          : undefined,
  );

  // Severity from the pain scores (0-10): 1-3 mild, 4-6 moderate, 7-10 severe.
  const rest = answers.pain_now?.number;
  const worst = answers.pain_worst?.number;
  const top = Math.max(rest ?? -1, worst ?? -1);
  if (top >= 0) {
    const word = top === 0 ? (en ? "No pain" : "कोई दर्द नहीं") : top <= 3 ? (en ? "Mild" : "हल्का") : top <= 6 ? (en ? "Moderate" : "मध्यम") : en ? "Severe" : "तेज़";
    const scores = [rest !== undefined ? `${en ? "at rest" : "आराम में"} ${rest}` : "", worst !== undefined ? `${en ? "at worst" : "सबसे ज़्यादा"} ${worst}` : ""].filter(Boolean).join(", ");
    add("severity", `${word} (${scores})`);
  }

  // How easily it flares (irritability), from how long it takes to settle.
  const settle = pick(answers, "settle");
  add(
    "flare",
    settle === "minutes"
      ? en ? "Low: settles in minutes" : "कम: कुछ मिनट में शांत"
      : settle === "half_hour"
        ? en ? "Medium: settles in about half an hour" : "मध्यम: करीब आधे घंटे में शांत"
        : settle === "hours" || settle === "all_day"
          ? en ? "High: takes an hour or more to settle" : "ज़्यादा: शांत होने में एक घंटा या ज़्यादा"
          : undefined,
  );

  // How it behaves: only what the patient reported, under plain headings.
  const behaviour: string[] = [];
  if (has(answers, "symptoms", "tingling") || has(answers, "symptoms", "numbness")) behaviour.push(en ? "tingling or numbness reported" : "झनझनाहट या सुन्नपन");
  const worse = (answers.worse?.choices ?? []).filter((c) => c !== "none");
  const better = (answers.better?.choices ?? []).filter((c) => c !== "none");
  if (worse.length && better.length) behaviour.push(en ? "changes with position and movement" : "हरकत और पोज़िशन से बदलता है");
  if (has(answers, "pattern", "constant")) behaviour.push(en ? "always there" : "लगातार रहता है");
  if (has(answers, "pattern", "intermittent")) behaviour.push(en ? "comes and goes" : "आता-जाता रहता है");
  if (has(answers, "morning_stiffness", "lt30")) behaviour.push(en ? "short morning stiffness" : "सुबह थोड़ी अकड़न");
  if (has(answers, "trend", "worsening")) behaviour.push(en ? "getting worse" : "बढ़ रहा है");
  if (has(answers, "trend", "improving")) behaviour.push(en ? "improving" : "कम हो रहा है");
  add("behaviour", behaviour.join("; ") || undefined);

  // Things a doctor should see before a plan is made (from the doctor's red-flag list and the questionnaire's warning symptoms).
  const review: string[] = [];
  const warnQ = byId.get("warning")!;
  for (const id of answers.warning?.choices ?? []) {
    if (id !== "none") review.push(warnQ.choices!.find((c) => c.id === id)![lang]);
  }
  if (answers.warning?.other) review.push(answers.warning.other);
  if (has(answers, "night_pain", "unremitting")) review.push(en ? "night pain that nothing eases" : "रात का दर्द जो किसी चीज़ से कम नहीं होता");
  if (has(answers, "morning_stiffness", "gt30")) review.push(en ? "morning stiffness over 30 minutes" : "सुबह 30 मिनट से ज़्यादा अकड़न");
  if (has(answers, "cause", "fall")) review.push(en ? "started after a fall or accident" : "गिरने या चोट के बाद शुरू हुआ");
  const condQ = byId.get("conditions")!;
  for (const id of ["cancer", "spine_fracture", "tb", "osteoporosis"]) {
    if (has(answers, "conditions", id)) review.push(condQ.choices!.find((c) => c.id === id)![lang]);
  }
  if (has(answers, "medication", "steroids")) review.push(en ? "taking steroids" : "स्टेरॉइड ले रहे हैं");
  if (has(answers, "surgery", "done")) review.push(en ? "has had surgery for this" : "इसके लिए ऑपरेशन हो चुका है");
  if (has(answers, "surgery", "advised")) review.push(en ? "surgery was advised" : "ऑपरेशन की सलाह दी गई थी");
  if (age !== undefined && age < 18) review.push(en ? "under 18" : "18 साल से कम");
  if (age !== undefined && age > 50 && has(answers, "episodes", "first")) review.push(en ? "first episode after age 50" : "50 की उम्र के बाद पहली बार");
  add("review", review.length ? review.join("; ") : en ? "Nothing reported" : "कुछ नहीं बताया गया", review.length ? "alert" : "plain");

  return lines;
}
