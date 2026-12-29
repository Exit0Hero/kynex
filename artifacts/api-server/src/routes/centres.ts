import { getDb, schema } from "@kynex/db";
import { eq } from "drizzle-orm";
import { Router } from "express";
import { requireRole } from "../auth/sessions.ts";
import { bookCentre, cancelCentre, centreDays, isDay, seesSampleTimes } from "../bookings/centre-visits.ts";
import { today } from "../care/time.ts";
import { journeyOf } from "../centres/journey.ts";
import { allCentres, centreById, findCentres } from "../centres/search.ts";

const { users } = schema;

/** QI Spine centres: finding one, choosing how to be treated, and booking a visit. Signed-in patients. */
export const centresRouter = Router();
const patient = requireRole("patient");
const textOf = (body: unknown, key: string) => {
  const v = (body as Record<string, unknown> | undefined)?.[key];
  return typeof v === "string" ? v.trim() : "";
};

centresRouter.get("/centres", patient, (_req, res) => {
  res.setHeader("Cache-Control", "private, max-age=3600");
  res.json(allCentres());
});

/** Sent as a body, not in the address, so where a patient lives never lands in a log. Nothing is saved here. */
centresRouter.post("/centres/search", patient, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const place = textOf(req.body, "place");
  if (place.length < 2 || place.length > 300) return void res.status(400).json({ error: "Say or type your city, area or PIN code." });
  const result = await findCentres(place);
  if (!result) return void res.status(503).json({ error: "Centre search isn't set up yet." });
  res.json(result);
});

centresRouter.get("/journey", patient, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json(await journeyOf(req.user!.id));
});

/** Where they live and how they chose to be treated, from the location step. */
centresRouter.put("/journey", patient, async (req, res) => {
  const way = textOf(req.body, "way");
  const place = textOf(req.body, "place").slice(0, 80);
  const pin = textOf(req.body, "pin");
  const centre = centreById(textOf(req.body, "centreId"));
  if ((way !== "centre" && way !== "app") || (way === "centre" && !centre)) return void res.status(400).json({ error: "Choose a centre, or go on with the app." });
  if (pin && !/^[1-9]\d{5}$/.test(pin)) return void res.status(400).json({ error: "A PIN code has 6 digits." });
  const { db } = await getDb();
  await db
    .update(users)
    .set({ journey: way, centreId: way === "centre" ? centre!.id : null, ...(place ? { city: place, homePin: pin || null } : {}), updatedAt: new Date() })
    .where(eq(users.id, req.user!.id));
  res.setHeader("Cache-Control", "no-store");
  res.json(await journeyOf(req.user!.id));
});

/** Every time of the days asked for: free, taken, past or closed. */
centresRouter.get("/centres/:id/times", patient, async (req, res) => {
  const centre = centreById(String(req.params.id));
  if (!centre) return void res.status(404).json({ error: "We don't know that centre." });
  const from = isDay(req.query.from) ? req.query.from : today();
  const to = isDay(req.query.to) && req.query.to >= from ? req.query.to : from;
  res.setHeader("Cache-Control", "no-store");
  res.json(await centreDays(centre.id, from, to, seesSampleTimes(req.user)));
});

const WHY = {
  taken: "That time has just been taken. Please choose another time.",
  past: "That time has passed. Please choose another time.",
  closed: "The centre is not open then. Please choose another time.",
  clash: "You already have a visit or a call at that time. Please choose another time.",
};
/** Books the visit, or moves the one they have. `why` lets the screen say it in the patient's language. */
centresRouter.put("/centre-visit", patient, async (req, res) => {
  const centre = centreById(textOf(req.body, "centreId"));
  const start = new Date(textOf(req.body, "startsAt"));
  if (!centre || Number.isNaN(start.getTime())) return void res.status(400).json({ error: "Choose a centre, a day and a time." });
  const r = await bookCentre(req.user!, centre, start);
  if (!r.ok) return void res.status(409).json({ error: WHY[r.why], why: r.why });
  res.json(await journeyOf(req.user!.id));
});

centresRouter.delete("/centre-visit", patient, async (req, res) => {
  if (!(await cancelCentre(req.user!))) return void res.status(404).json({ error: "There is no visit to cancel." });
  res.json(await journeyOf(req.user!.id));
});
