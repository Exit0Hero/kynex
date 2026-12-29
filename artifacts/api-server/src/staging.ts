import { createHmac, timingSafeEqual } from "node:crypto";
import type { Express, Request } from "express";

/**
 * Private staging (28 Dec 2026). Two settings, both off unless the host sets them, so production and local development
 * are unchanged:
 * - STAGING_BASIC_AUTH="user:password": the browser's own sign-in box asks for that name and password before any page
 *   opens, on top of the app's normal sign-in. After a correct answer the browser gets a 30-day gate cookie (HttpOnly,
 *   Secure over https), because phone browsers do not resend the box's password with every background request
 *   (images, fonts, sign-in calls), which made the box pop up again and again. Only page loads show the box; other
 *   refused requests answer 401 without it. Open: /healthz (the host's liveness check, answers "ok") and the app icon
 *   files (/favicon.ico, /manifest.webmanifest), which hold nothing private.
 * - The deployed commit (KYNEX_COMMIT, or the host's own variable) is sent on every response as X-Kynex-Commit.
 * A staging site also asks search engines not to index it.
 * Fail closed on Render (30 Dec 2026): Render sets RENDER=true, and the only Render service is the private staging
 * blueprint (render.yaml). There the server refuses to start without STAGING_BASIC_AUTH, so a missing secret can never
 * leave staging open to anyone with the link. Replit production and local development are unchanged.
 */
export function stagingCommit(env: NodeJS.ProcessEnv = process.env): string | null {
  const sha = env.KYNEX_COMMIT ?? env.RENDER_GIT_COMMIT ?? env.RAILWAY_GIT_COMMIT_SHA ?? env.SOURCE_COMMIT ?? env.GITHUB_SHA;
  return sha ? sha.trim().slice(0, 40) : null;
}

export function parseBasicAuth(value: string | undefined): { user: string; password: string } | null {
  if (!value) return null;
  const i = value.indexOf(":");
  if (i < 1 || i === value.length - 1) throw new Error("STAGING_BASIC_AUTH must look like name:password.");
  const user = value.slice(0, i), password = value.slice(i + 1);
  if (password.length < 12) throw new Error("STAGING_BASIC_AUTH password must be at least 12 characters.");
  return { user, password };
}

const same = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export const GATE_COOKIE = "kynex_gate";
const OPEN_PATHS = new Set(["/healthz", "/favicon.ico", "/manifest.webmanifest"]);

function cookie(req: Request, name: string): string | null {
  for (const part of (req.get("cookie") ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

/** A page load (the only kind of request that shows the browser's sign-in box). */
function isPageLoad(req: Request): boolean {
  const mode = req.get("sec-fetch-mode");
  if (mode) return mode === "navigate";
  return req.method === "GET" && (req.get("accept") ?? "").includes("text/html");
}

export function applyStaging(app: Express, env: NodeJS.ProcessEnv = process.env) {
  const commit = stagingCommit(env);
  const gate = parseBasicAuth(env.STAGING_BASIC_AUTH);
  if (!gate && env.RENDER) {
    throw new Error("STAGING_BASIC_AUTH is not set. On Render this staging site must have its gate: add STAGING_BASIC_AUTH (name:password, password 12+ characters) under Environment, then redeploy. See docs/STAGING.md.");
  }
  app.get("/healthz", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.type("text/plain").send("ok");
  });
  if (!commit && !gate) return;
  // The cookie value proves the password was given; changing the password invalidates every cookie.
  const token = gate ? createHmac("sha256", gate.password).update(`kynex-gate-v1:${gate.user.toLowerCase()}`).digest("base64url") : "";
  app.use((req, res, next) => {
    if (commit) res.setHeader("X-Kynex-Commit", commit);
    if (!gate) return next();
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    if (OPEN_PATHS.has(req.path)) return next();
    const held = cookie(req, GATE_COOKIE);
    if (held && same(held, token)) return next();
    const m = /^Basic\s+([A-Za-z0-9+/=]+)$/i.exec(req.get("authorization") ?? "");
    if (m) {
      const decoded = Buffer.from(m[1]!, "base64").toString("utf8");
      const i = decoded.indexOf(":");
      // Phones capitalise the first letter of the name box and may add a space: the name ignores both; the password
      // ignores only spaces at either end.
      if (i > 0 && same(decoded.slice(0, i).trim().toLowerCase(), gate.user.toLowerCase()) && same(decoded.slice(i + 1).trim(), gate.password)) {
        res.append("Set-Cookie", `${GATE_COOKIE}=${token}; Path=/; Max-Age=${30 * 24 * 3600}; HttpOnly; SameSite=Lax${req.secure ? "; Secure" : ""}`);
        return next();
      }
    }
    if (env.STAGING_GATE_LOG === "1") console.log(`[gate] refused ${req.method} ${req.path} basic=${!!m} cookie=${!!held} page=${isPageLoad(req)}`);
    res.setHeader("Cache-Control", "no-store");
    if (isPageLoad(req)) res.setHeader("WWW-Authenticate", 'Basic realm="Kynex staging", charset="UTF-8"');
    res.status(401).type("text/plain").send("Kynex staging: sign in required.");
  });
}
