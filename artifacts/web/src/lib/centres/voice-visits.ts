import { addDays, todayDay } from "../format.ts";
import { CENTRE_VISIT, fetchJourney, type Journey } from "./api.ts";
import { L, type Lang } from "./words.ts";

/** Home's own question after a session, and the line of the "no centre near you" page: nothing here is new wording. */
const CALL = { en: "Would you like to book a session with your physio?", hi: "क्या आप अपने फ़िज़ियो के साथ सेशन बुक करना चाहेंगे?" };

/**
 * What Kynex does when someone asks aloud for their visits or to book one. On the centre journey: the centre's calendar.
 * Anyone else is never offered a clinic visit (project head, 26 Dec 2026). With something booked, their list opens; with
 * nothing booked, no empty page opens: Kynex says it kindly and offers a video call.
 */
export function visitsAnswer(journey: Pick<Journey, "way"> | null, booked: boolean, lang: Lang): { to: string | null; note?: string } {
  if (journey?.way === "centre") return { to: CENTRE_VISIT };
  const say = journey?.way === "app" ? `${L.noneSub[lang]} ${CALL[lang]}` : CALL[lang];
  const offer = `Never offer or book a visit to a clinic or a centre for this patient. If they asked to book one, say this, once, then wait: "${say}" On a clear yes, open the page called call.`;
  return booked ? { to: "/visits", note: offer } : { to: null, note: `No page was opened: this patient has no calls or visits booked. ${offer}` };
}

export async function openVisits(lang: Lang) {
  const day = todayDay();
  const [journey, booked] = await Promise.all([
    fetchJourney().catch(() => null),
    // If it cannot be read, their list opens and says so itself.
    fetch(`/api/appointments?from=${day}&to=${addDays(day, 60)}`)
      .then(async (r) => !r.ok || ((await r.json()) as { appointments: { status: string }[] }).appointments.some((a) => a.status !== "cancelled"))
      .catch(() => true),
  ]);
  return visitsAnswer(journey, booked, lang);
}
