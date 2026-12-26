import { getDb, schema } from "@kynex/db";
import { eq } from "drizzle-orm";
import { centreVisit, type CentreVisit } from "../bookings/centre-visits.ts";
import { card, centreById, findCentres } from "./search.ts";

const { users } = schema;

/**
 * THE PATIENT'S JOURNEY, one answer for the whole app (GET /api/journey, or `journeyOf` on the server):
 *
 * - `way`: "centre" = they will visit a QI Spine centre, so offer "Book my visit" and never a subscription;
 *   "app" = everything at home, so never offer a visit; null = not known yet.
 * - `chosen`: true when the patient chose it themselves in sign-up, or their clinic added them. False = Kynex only
 *   worked it out from the city on an older profile.
 * - `nearCentre`: whether there is a centre near where they live; null when we do not know where that is.
 * - `centre`: the centre they chose. `visit`: their booking still to come.
 */
export interface Journey {
  way: "centre" | "app" | null;
  chosen: boolean;
  nearCentre: boolean | null;
  centre: ReturnType<typeof card> | null;
  visit: CentreVisit | null;
}

export async function journeyOf(userId: string): Promise<Journey> {
  const { db } = await getDb();
  const [u] = await db.select({ origin: users.origin, city: users.city, homePin: users.homePin, journey: users.journey, centreId: users.centreId }).from(users).where(eq(users.id, userId));
  const chosen = centreById(u?.centreId);
  const home = u?.homePin ?? u?.city;
  const near = home ? await findCentres(home) : null;
  const nearCentre = near?.found === "near" ? true : near?.found === "none" ? false : null;
  const rest = { nearCentre, centre: chosen ? card(chosen) : null, visit: await centreVisit(userId) };
  if (u?.origin === "centre") return { way: "centre", chosen: true, ...rest };
  if (u?.journey) return { way: u.journey, chosen: true, ...rest };
  // Accounts from before the location step: worked out from the city on the profile.
  return { way: nearCentre === null ? null : nearCentre ? "centre" : "app", chosen: false, ...rest };
}
