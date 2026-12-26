import { Router } from "express";
import { requireRole } from "../auth/sessions.ts";
import { allCentres, findCentres } from "../centres/search.ts";

/** QI Spine centres: every one, or the ones near where a patient lives and works. Signed-in patients. */
export const centresRouter = Router();

centresRouter.get("/centres", requireRole("patient"), (_req, res) => {
  res.setHeader("Cache-Control", "private, max-age=3600");
  res.json(allCentres());
});

/** Sent as a body, not in the address, so a patient's PIN code never lands in a log. Nothing is saved here. */
centresRouter.post("/centres/search", requireRole("patient"), async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const body = (req.body ?? {}) as Record<string, unknown>;
  const text = (k: string) => (typeof body[k] === "string" ? (body[k] as string).trim() : "");
  const pinOf = (k: string) => text(k).replace(/\s/g, "");
  const [place, pin, workPin] = [text("place"), pinOf("pin"), pinOf("workPin")];
  for (const p of [pin, workPin]) if (p && !/^[1-9]\d{5}$/.test(p)) return void res.status(400).json({ error: "A PIN code has 6 digits." });
  if (!pin && (place.length < 2 || place.length > 80)) return void res.status(400).json({ error: "Say or type your city, area or PIN code." });
  const result = await findCentres({ ...(place ? { place } : {}), ...(pin ? { pin } : {}), ...(workPin ? { workPin } : {}) });
  if (!result) return void res.status(503).json({ error: "Centre search isn't set up yet." });
  res.json(result);
});
