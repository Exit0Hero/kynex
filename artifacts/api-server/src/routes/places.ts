import { Router } from "express";
import { requireRole } from "../auth/sessions.ts";

/**
 * "Where do you live?" suggestions from Google Places (Autocomplete, New), limited to India.
 *
 * The browser asks this server, and this server asks Google with the GOOGLE_MAPS_API_KEY secret,
 * so the key never reaches the app and Google sees only the typed text: not the patient's
 * phone, IP address or account. Without the key the route says so, and the field still
 * takes typed text as before.
 */
export const placesRouter = Router();

const ENDPOINT = "https://places.googleapis.com/v1/places:autocomplete";
const PER_MINUTE = 60; // per signed-in person; a person types a few letters at a time
const recent = new Map<string, number[]>();

function tooMany(userId: string): boolean {
  const now = Date.now();
  const times = (recent.get(userId) ?? []).filter((t) => now - t < 60_000);
  times.push(now);
  recent.set(userId, times);
  return times.length > PER_MINUTE;
}

type GooglePrediction = {
  placePrediction?: {
    placeId?: string;
    structuredFormat?: { mainText?: { text?: string }; secondaryText?: { text?: string } };
    text?: { text?: string };
  };
};

placesRouter.get("/places/autocomplete", requireRole("patient"), async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const key = process.env.GOOGLE_MAPS_API_KEY?.trim();
  if (!key) return void res.status(503).json({ error: "Place suggestions aren't set up yet." });

  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  const session = typeof req.query.session === "string" && /^[A-Za-z0-9-]{8,64}$/.test(req.query.session) ? req.query.session : undefined;
  if (q.length < 2 || q.length > 80) return void res.status(400).json({ error: "Type 2 to 80 characters." });
  if (tooMany(req.user!.id)) return void res.status(429).json({ error: "Too many searches. Wait a moment." });

  try {
    const google = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "X-Goog-Api-Key": key,
        "X-Goog-FieldMask": "suggestions.placePrediction.placeId,suggestions.placePrediction.text.text,suggestions.placePrediction.structuredFormat",
      },
      body: JSON.stringify({
        input: q,
        includedRegionCodes: ["in"],
        includedPrimaryTypes: ["locality", "sublocality", "postal_code", "administrative_area_level_3", "neighborhood"],
        languageCode: "en",
        ...(session ? { sessionToken: session } : {}),
      }),
      signal: AbortSignal.timeout(4000),
    });
    if (!google.ok) {
      console.warn(`Google Places answered ${google.status}: ${(await google.text()).slice(0, 300)}`);
      return void res.status(502).json({ error: "Suggestions aren't available right now. Type your city instead." });
    }
    const body = (await google.json()) as { suggestions?: GooglePrediction[] };
    const suggestions = (body.suggestions ?? [])
      .map((s) => s.placePrediction)
      .filter((p): p is NonNullable<GooglePrediction["placePrediction"]> => !!p)
      .slice(0, 5)
      .map((p) => {
        const main = p.structuredFormat?.mainText?.text ?? p.text?.text ?? "";
        const secondary = (p.structuredFormat?.secondaryText?.text ?? "").replace(/,?\s*India$/, "");
        return { id: p.placeId ?? main, main, secondary, label: secondary ? `${main}, ${secondary}` : main };
      })
      .filter((s) => s.main);
    res.json({ suggestions });
  } catch {
    res.status(502).json({ error: "Suggestions aren't available right now. Type your city instead." });
  }
});
