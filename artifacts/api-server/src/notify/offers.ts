import { ownPage } from "./queue.ts";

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
}

/** Where a visit is booked. Point it at the centres' booking calendar when that is in the app. */
export const BOOK_A_VISIT = "/visits";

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
  },
];

export function offerFor(hidden: string[], offers: Offer[] = OFFERS): Offer | null {
  return offers.find((o) => !hidden.includes(o.id) && ownPage(o.link)) ?? null;
}
