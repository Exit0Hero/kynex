import type { IconName } from "../components/icons.tsx";

/**
 * Life Goal choices (question 7.1). Six are shown, picked for the patient's age group; the
 * questionnaire sheet lists every label so the server accepts any of them.
 */
export type Goal = { label: string; hi: string; sub: string; subHi: string; icon: IconName };

const G = {
  sport: { label: "Play sport again", hi: "फिर से खेलना", sub: "A full match, without holding back", subHi: "पूरा मैच, बिना रुके", icon: "trophy" },
  work: { label: "Work a full day", hi: "पूरा दिन काम करना", sub: "Sit through meetings, travel home", subHi: "मीटिंग में बैठना, घर तक आना-जाना", icon: "clock" },
  travel: { label: "Travel without pain", hi: "बिना दर्द यात्रा", sub: "Long flights and train journeys", subHi: "लंबी फ़्लाइट और ट्रेन का सफ़र", icon: "pin" },
  gym: { label: "Go back to the gym", hi: "फिर से जिम जाना", sub: "Train the way I used to", subHi: "पहले की तरह व्यायाम करना", icon: "dumbbell" },
  child: { label: "Pick up my child", hi: "अपने बच्चे को उठाना", sub: "Carry them without worrying", subHi: "बिना डरे गोद में उठाना", icon: "heart" },
  sleep: { label: "Sleep through the night", hi: "पूरी रात सोना", sub: "Wake up without stiffness", subHi: "बिना अकड़न के उठना", icon: "moon" },
  temple: { label: "Walk to the temple", hi: "मंदिर तक चलना", sub: "Every morning, without stopping", subHi: "हर सुबह, बिना रुके", icon: "star" },
  trek: { label: "Trek again", hi: "फिर से ट्रेक करना", sub: "Hills and long walks", subHi: "पहाड़ और लंबी सैर", icon: "mountain" },
  house: { label: "Do housework without pain", hi: "बिना दर्द घर का काम", sub: "Cooking, cleaning, shopping", subHi: "खाना बनाना, सफ़ाई, ख़रीदारी", icon: "hand" },
  stairs: { label: "Climb stairs easily", hi: "आसानी से सीढ़ियाँ चढ़ना", sub: "Without holding the rail", subHi: "रेलिंग पकड़े बिना", icon: "activity" },
  grandkids: { label: "Play with my grandchildren", hi: "पोते-पोतियों के साथ खेलना", sub: "On the floor and in the park", subHi: "ज़मीन पर और पार्क में", icon: "users" },
  family: { label: "Travel to see family", hi: "परिवार से मिलने जाना", sub: "Weddings, festivals, visits", subHi: "शादी, त्योहार, मिलना-जुलना", icon: "globe" },
  floor: { label: "Sit on the floor again", hi: "फिर से ज़मीन पर बैठना", sub: "For prayers and meals", subHi: "पूजा और खाने के लिए", icon: "user" },
} satisfies Record<string, Goal>;

export const WRITE_OWN = "Write my own";

/** The six goals shown for an age (in years). Without an age, the middle group. */
export function goalsForAge(age: number | undefined): Goal[] {
  if (age !== undefined && age < 40) return [G.sport, G.work, G.travel, G.gym, G.child, G.sleep];
  if (age !== undefined && age >= 60) return [G.temple, G.stairs, G.grandkids, G.family, G.floor, G.sleep];
  return [G.temple, G.work, G.travel, G.trek, G.house, G.sleep];
}

export function ageFromBirth(dateOfBirth?: string | null): number | undefined {
  if (!dateOfBirth) return undefined;
  const dob = new Date(dateOfBirth);
  if (Number.isNaN(dob.getTime())) return undefined;
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  if (now.getMonth() < dob.getMonth() || (now.getMonth() === dob.getMonth() && now.getDate() < dob.getDate())) age--;
  return age >= 0 && age < 130 ? age : undefined;
}

/** Every label, in the order of the questionnaire sheet's options column. */
export const ALL_GOAL_LABELS = Object.values(G).map((g) => g.label);

/** A saved goal's label in the language the patient reads. A goal they wrote themselves stays as written. */
export function goalLabel(label: string, lang: "en" | "hi"): string {
  if (lang === "en") return label;
  return Object.values(G).find((g) => g.label === label)?.hi ?? label;
}
