import { getDb, schema } from "@kynex/db";
import { eq } from "drizzle-orm";
import { centreVisit } from "../bookings/centre-visits.ts";
import { ownPage } from "./queue.ts";

const { users } = schema;

/**
 * The offers Care shows to adults who turned Offers on, one at a time, first in the list first. There is no page yet
 * for staff to write one, so they are written here. Showing one sends nothing: `queueOffer()` does that.
 *
 * Everyone with Offers on sees the same ones. Never choose people by their pain, condition, answers or results.
 */
export interface Offer {
  id: string;
  /** Who is selling: a QI Spine centre or the Kynex shop. */
  seller: "centre" | "shop";
  title: string;
  titleHi: string;
  line: string;
  lineHi: string;
  more: string;
  moreHi: string;
  action: "choose_time" | "see_product";
  link: string;
  /** Only for someone who chose to visit a centre and has not booked yet (centres/journey.ts: never a visit for "app"). */
  needsCentre?: true;
}

/**
 * Where a visit at a centre is booked and seen (the web app's CENTRE_VISIT): this offer opens the centre's calendar, and
 * the visit's reminders open the booked visit, with Directions, Change the time and Cancel.
 */
export const BOOK_A_VISIT = "/visit";

export const OFFERS: Offer[] = [
  {
    id: "centre-visit",
    seller: "centre",
    title: "Visit a centre near you",
    titleHi: "अपने पास के सेंटर पर आइए",
    line: "Meet your physio in person, then carry on here.",
    lineHi: "फ़िज़ियो से आमने-सामने मिलिए, फिर यहीं जारी रखिए।",
    more: "Your physio checks how you move, in person. Then you carry on at home with Kynex.",
    moreHi: "फ़िज़ियो सामने बैठकर देखेंगे कि आप कैसे चलते-फिरते हैं। फिर आप घर पर Kynex के साथ जारी रखिए।",
    action: "choose_time",
    link: BOOK_A_VISIT,
    needsCentre: true,
  },
];

export function offerFor(hidden: string[], wantsCentre: boolean, offers: Offer[] = OFFERS): Offer | null {
  return offers.find((o) => !hidden.includes(o.id) && ownPage(o.link) && (wantsCentre || !o.needsCentre)) ?? null;
}

/**
 * On the centre journey with no visit booked. It reads only what the patient chose: working it out from their address
 * (`journeyOf`) can ask an outside service, and this runs on every page.
 */
export async function wantsCentre(userId: string): Promise<boolean> {
  const { db } = await getDb();
  const [u] = await db.select({ origin: users.origin, journey: users.journey }).from(users).where(eq(users.id, userId));
  return (u?.origin === "centre" || u?.journey === "centre") && !(await centreVisit(userId));
}
