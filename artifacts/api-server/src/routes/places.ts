import { Router } from "express";
import { requireRole } from "../auth/sessions.ts";
import { searchPlaces } from "../places/pincodes.ts";

/** "Where do you live?" suggestions from the bundled India Post PIN code directory. Signed-in patients. */
export const placesRouter = Router();

placesRouter.get("/places/search", requireRole("patient"), async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (q.length < 2 || q.length > 80) return void res.status(400).json({ error: "Type 2 to 80 characters." });
  const suggestions = await searchPlaces(q);
  if (!suggestions) return void res.status(503).json({ error: "Area suggestions aren't set up yet." });
  res.setHeader("Cache-Control", "private, max-age=3600");
  res.json({ suggestions });
});
