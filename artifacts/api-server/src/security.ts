import type { Express, RequestHandler } from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { config } from "./config.ts";

/** Sites allowed to show the app in a frame while it runs inside the Replit editor (never in a published deployment). */
const REPLIT_EDITOR_ORIGINS = ["https://replit.com", "https://*.replit.com", "https://*.replit.dev", "https://*.repl.co"];

/** Security headers and request limits applied to every response. */
export function applySecurity(app: Express) {
  // Replit (and any future host) sits behind one proxy; needed for correct client IPs in rate limiting.
  app.set("trust proxy", 1);
  app.disable("x-powered-by");

  app.use(
    helmet({
      // The dev server injects inline scripts for live reload, so the strict policy is production-only.
      contentSecurityPolicy: config.isProduction
        ? {
            useDefaults: false,
            directives: {
              defaultSrc: ["'self'"],
              // 'wasm-unsafe-eval' lets the on-device body-tracking model (WebAssembly) run; it does not allow eval().
              scriptSrc: ["'self'", "'wasm-unsafe-eval'"],
              styleSrc: ["'self'", "'unsafe-inline'"],
              imgSrc: ["'self'", "data:", "blob:"],
              mediaSrc: ["'self'", "blob:"],
              // "Talk to Kynex" (voice trial): the browser holds a live line to Google's voice service.
              connectSrc: ["'self'", "wss://generativelanguage.googleapis.com"],
              workerSrc: ["'self'", "blob:"],
              manifestSrc: ["'self'"],
              fontSrc: ["'self'"],
              objectSrc: ["'none'"],
              baseUri: ["'self'"],
              formAction: ["'self'"],
              frameAncestors: config.inReplitEditor ? REPLIT_EDITOR_ORIGINS : ["'none'"],
              upgradeInsecureRequests: [],
            },
          }
        : false,
      // X-Frame-Options can't list allowed sites, so in the Replit editor framing is controlled by frame-ancestors above.
      frameguard: config.inReplitEditor ? false : { action: "deny" },
      crossOriginEmbedderPolicy: false,
      referrerPolicy: { policy: "strict-origin-when-cross-origin" },
      strictTransportSecurity: config.isProduction ? { maxAge: 31_536_000, includeSubDomains: true } : false,
    }),
  );

  // Camera and microphone only for our own pages; everything else off.
  app.use((_req, res, next) => {
    res.setHeader("Permissions-Policy", "camera=(self), microphone=(self), geolocation=(), payment=(), usb=()");
    next();
  });

  app.use(
    "/api",
    rateLimit({
      windowMs: 60_000,
      limit: 300,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      message: { error: "Too many requests. Please wait a minute and try again." },
    }),
  );
}

/**
 * Blocks changes (sign-in, reset, later: saving results) that another website tries to
 * trigger in a signed-in person's browser. Browsers label where a request came from;
 * anything not from our own page is refused. Reading (GET) is unaffected.
 */
export const sameSiteOnly: RequestHandler = (req, res, next) => {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return next();
  const site = req.get("sec-fetch-site");
  const origin = req.get("origin");
  const host = req.get("x-forwarded-host") ?? req.get("host");
  const crossSite = site !== undefined && site !== "same-origin" && site !== "none";
  // Codespaces can rewrite the upstream Host header. Derive the exact public
  // development origin from the trusted runtime environment, never request headers.
  // Production keeps the existing host check; no wildcard or cross-site exception.
  const codespace = process.env.CODESPACE_NAME;
  const forwardingDomain = process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN;
  const expectedOrigin = !config.isProduction && process.env.CODESPACES === "true" &&
    codespace && /^[a-z0-9-]+$/.test(codespace) &&
    forwardingDomain === "app.github.dev"
    ? `https://${codespace}-${config.port}.app.github.dev`
    : null;
  // An explicit, exact HTTPS origin is useful when forwarding metadata is missing.
  // Only the development server accepts this operator-supplied configuration.
  const configured = !config.isProduction ? process.env.KYNEX_DEV_ORIGIN : undefined;
  let configuredOrigin: string | null = null;
  if (configured) {
    try {
      const u = new URL(configured);
      if (u.protocol === "https:" && u.hostname.endsWith(".app.github.dev") &&
          !u.username && !u.password && u.pathname === "/" && !u.search && !u.hash && !u.port)
        configuredOrigin = u.origin;
    } catch { /* malformed configuration grants nothing */ }
  }
  const allowedOrigin = configuredOrigin ?? expectedOrigin;
  let otherOrigin = false;
  if (origin) {
    try {
      const parsed = new URL(origin);
      // The private Codespaces proxy may rewrite Origin to the local listener.
      // Require the exact configured forwarded host AND browser same-origin
      // metadata; never allow localhost as a general cross-origin exception.
      const forwardedLocal = !config.isProduction && allowedOrigin !== null &&
        site === "same-origin" &&
        req.get("x-forwarded-host") === new URL(allowedOrigin).host &&
        req.get("host") === `localhost:${config.port}` &&
        origin === `http://localhost:${config.port}`;
      otherOrigin = allowedOrigin
        ? parsed.origin !== allowedOrigin && !forwardedLocal
        : parsed.host !== host;
    } catch {
      otherOrigin = true;
    }
  }
  if (crossSite || otherOrigin) {
    if (!config.isProduction) {
      console.warn("[kynex-origin-block]", JSON.stringify({
        method: req.method,
        origin: origin?.slice(0, 300) ?? null,
        host: req.get("host")?.slice(0, 300) ?? null,
        forwardedHost: req.get("x-forwarded-host")?.slice(0, 300) ?? null,
        site: site?.slice(0, 40) ?? null,
        expectedOrigin: allowedOrigin,
        crossSite, otherOrigin,
      }));
    }
    return void res.status(403).json({ error: "Request blocked: it didn't come from the Kynex app." });
  }
  next();
};
