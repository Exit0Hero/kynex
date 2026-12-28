import { GetWhatsNewResponse, SaveUpdateSeenBody } from "@kynex/api-zod";
import { Router } from "express";
import { requireRole } from "../auth/sessions.ts";
import { saveSeen, whatsNew } from "../updates/live.ts";

/**
 * "What is new in Kynex", the pop-up on Home (approved 28 Dec 2026). It needs none of the notification settings. Patients
 * only: the points are written for them.
 */
export const updatesRouter = Router();

updatesRouter.get("/me/updates", requireRole("patient"), async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json(GetWhatsNewResponse.parse(await whatsNew(req.user!.id)));
});

updatesRouter.post("/me/updates/seen", requireRole("patient"), async (req, res) => {
  const body = SaveUpdateSeenBody.safeParse(req.body);
  if (!body.success || !(await saveSeen(req.user!.id, body.data.version))) return void res.status(400).json({ error: "Please try again." });
  res.status(204).end();
});
