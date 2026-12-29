/**
 * What the patient is told when Kynex's voice is not there (22 Dec 2026). The rule: say it plainly, and always end
 * with the way to carry on, by touch. The words live here so they are checked in one place (approved.test.ts).
 */

/**
 * Why the voice service closed the line, as far as the patient needs to know. "no-funds": the service has stopped
 * serving Kynex (its prepaid credit or its allowance has run out), so trying again will not help until the team acts.
 */
export type ClosedWhy = "no-funds" | "other";
export const closedWhy = (reason: string): ClosedWhy => (/credit|billing|prepay|quota|exhausted/i.test(reason) ? "no-funds" : "other");

/** One plain message for each way the voice can be missing. Hindi is everyday Hinglish (D-100). */
export function voiceDown(why: "no-answer" | ClosedWhy, en: boolean): string {
  if (why === "no-answer") return en ? "Kynex is not answering right now. Everything still works by touch." : "Kynex अभी जवाब नहीं दे रहा। सब कुछ टच से चलता है।";
  if (why === "no-funds")
    return en ? "Kynex's voice is not available right now. Please tell the Kynex team. Everything still works by touch." : "Kynex की आवाज़ अभी नहीं चल रही। Kynex टीम को बता दीजिए। सब कुछ टच से चलता है।";
  return en ? "The voice line closed. Tap to start it again." : "आवाज़ बंद हो गई। फिर शुरू करने के लिए टैप करें।";
}

/**
 * The daily voice allowance for testing (components/next/Assistant.tsx) is counted per calendar day in world time,
 * so it starts again at midnight world time: 5:30 in the morning in India. This says when that is on this phone's
 * own clock, so the patient is told when voice is back and not only that it has stopped (22 Dec 2026).
 */
export function voiceBackAt(now: Date = new Date()): { hour: number; minute: number; tomorrow: boolean } {
  const back = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  return { hour: back.getHours(), minute: back.getMinutes(), tomorrow: back.getDate() !== now.getDate() };
}

/** One plain sentence: when voice is back. Hindi is everyday Hinglish (D-100). */
export function voiceBackLine(lang: "en" | "hi", now: Date = new Date()): string {
  const { hour, minute, tomorrow } = voiceBackAt(now);
  const clock = `${hour % 12 || 12}:${String(minute).padStart(2, "0")}`;
  if (lang === "en") return `It will be back ${tomorrow ? "tomorrow " : ""}at ${clock} ${hour < 12 ? "am" : "pm"}.`;
  const part = hour < 12 ? "सुबह" : hour < 17 ? "दोपहर" : hour < 20 ? "शाम" : "रात";
  return `आवाज़ ${tomorrow ? "कल " : ""}${part} ${clock} बजे वापस आएगी।`;
}
