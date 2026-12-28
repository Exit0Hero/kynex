import { timingSafeEqual } from "node:crypto";
import type { Express } from "express";

/**
 * Private staging (28 Dec 2026). Two settings, both off unless the host sets them, so production and local development
 * are unchanged:
 * - STAGING_BASIC_AUTH="user:password": every page, asset and API call asks for that name and password first (the
 *   browser's own sign-in box), on top of the app's normal sign-in. Only /healthz (the host's liveness check, which
 *   answers "ok" and nothing else) is open.
 * - The deployed commit (KYNEX_COMMIT, or the host's own variable) is sent on every response as X-Kynex-Commit.
 * A staging site also asks search engines not to index it.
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

export function applyStaging(app: Express, env: NodeJS.ProcessEnv = process.env) {
  const commit = stagingCommit(env);
  const gate = parseBasicAuth(env.STAGING_BASIC_AUTH);
  app.get("/healthz", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.type("text/plain").send("ok");
  });
  if (!commit && !gate) return;
  app.use((req, res, next) => {
    if (commit) res.setHeader("X-Kynex-Commit", commit);
    if (!gate) return next();
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    const header = req.get("authorization") ?? "";
    const m = /^Basic\s+([A-Za-z0-9+/=]+)$/i.exec(header);
    if (m) {
      const decoded = Buffer.from(m[1]!, "base64").toString("utf8");
      const i = decoded.indexOf(":");
      // Phones capitalise the first letter of the name box and may add a space: the name ignores both; the password
      // ignores only spaces at either end (28 Dec 2026, owner could not get past the box on a phone).
      if (i > 0 && same(decoded.slice(0, i).trim().toLowerCase(), gate.user.toLowerCase()) && same(decoded.slice(i + 1).trim(), gate.password)) return next();
    }
    res.setHeader("WWW-Authenticate", 'Basic realm="Kynex staging", charset="UTF-8"');
    res.setHeader("Cache-Control", "no-store");
    res.status(401).type("text/plain").send("Kynex staging: sign in required.");
  });
}
