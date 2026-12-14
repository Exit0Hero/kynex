import { Router } from "express";
import { isTestAccount } from "../auth/reset-journey.ts";
import { requireRole, type SignedInUser } from "../auth/sessions.ts";

/**
 * "Talk to Kynex" (voice trial, D-061 / D-065). The browser talks to Google's live voice
 * service directly, but never sees our Google key: it asks here for a short-lived pass
 * that works for one conversation. Only signed-in people get one.
 *
 * Internal testing only: no real patient speaks to this until Legal has cleared it.
 */
export const voiceRouter = Router();

const TOKEN_URL = "https://generativelanguage.googleapis.com/v1beta/auth_tokens";
/** A pass must be used to start a conversation within this time... */
const START_WITHIN_MS = 2 * 60_000;
/** ...and the conversation it starts can run this long. */
const CONVERSATION_MS = 30 * 60_000;
/** Passes one person can ask for in an hour (each reconnect needs a new one). */
const PER_HOUR = 40;

const recent = new Map<string, number[]>();

function underLimit(userId: string, now: number): boolean {
  const times = (recent.get(userId) ?? []).filter((t) => now - t < 3_600_000);
  if (times.length >= PER_HOUR) {
    recent.set(userId, times);
    return false;
  }
  times.push(now);
  recent.set(userId, times);
  return true;
}

/**
 * Fork policy (Exit0Hero/kynex, upstream sync 12 Dec 2026): unvalidated functionality is limited to test accounts.
 * Staff (clinicians, admins) and test patients may use the voice trial; real patients are refused until it is cleared,
 * which is what the trial note above already requires.
 */
export function voiceAllowed(user: Pick<SignedInUser, "role" | "mobile">): boolean {
  return user.role !== "patient" || isTestAccount(user.mobile);
}

voiceRouter.post("/voice/token", requireRole(), async (req, res) => {
  if (!voiceAllowed(req.user!)) return void res.status(403).json({ error: "Voice is only available to test accounts for now." });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return void res.status(503).json({ error: "Voice isn't set up on this server yet (GEMINI_API_KEY is missing)." });

  const now = Date.now();
  if (!underLimit(req.user!.id, now)) {
    return void res.status(429).json({ error: "Too many voice conversations started. Please try again in a while." });
  }

  let reply: Response;
  try {
    reply = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({
        uses: 1,
        newSessionExpireTime: new Date(now + START_WITHIN_MS).toISOString(),
        expireTime: new Date(now + CONVERSATION_MS).toISOString(),
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return void res.status(502).json({ error: "Couldn't reach the voice service. Please try again." });
  }
  const body = (await reply.json().catch(() => ({}))) as { name?: string };
  if (!reply.ok || !body.name) {
    // The detail (which may name the key or project) stays in the server log.
    console.error(`Voice pass refused by Google: HTTP ${reply.status}`);
    return void res.status(502).json({ error: "The voice service refused the request. Please tell the Kynex team." });
  }

  res.setHeader("Cache-Control", "no-store");
  res.json({
    token: body.name,
    model: process.env.KYNEX_VOICE_MODEL || "gemini-4-live",
    voice: process.env.KYNEX_VOICE_NAME || "Fola",
    // How long a silence counts as "the patient has finished speaking", in milliseconds.
    pauseMs: Number(process.env.KYNEX_VOICE_PAUSE_MS) || 1800,
  });
});
