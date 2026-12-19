/**
 * P0 (19 Dec 2026): a missing model, runtime or media file must be a 404, never the app's index.html.
 *
 * Vite's development server runs with appType "spa": any unknown path is answered with index.html (200, text/html).
 * For /models/secondary/movenet-lightning.json that made TF.js report "Failed to parse model JSON" instead of
 * "not found". This guard answers 404 for missing files under the asset folders, in development, exactly as the
 * production server does (artifacts/api-server/src/web.ts uses the same folder list).
 */
import { existsSync, statSync } from "node:fs";
import { join, normalize, sep } from "node:path";
import type { Plugin } from "vite";

/** Folders that hold files only; nothing under them is an app route. Keep in step with api-server/src/web.ts. */
export const ASSET_DIRS = ["models", "mediapipe", "tfjs", "regional", "avatar", "exercise-videos"] as const;

/** For a request path, the public file it maps to if it is under an asset folder, else null (an app route). */
export function assetFileFor(publicDir: string, url: string): string | null {
  const path = decodeURIComponent((url.split(/[?#]/)[0] ?? "").replace(/^\/+/, ""));
  const top = path.split("/")[0];
  if (!top || !(ASSET_DIRS as readonly string[]).includes(top)) return null;
  const file = normalize(join(publicDir, path));
  return file.startsWith(normalize(publicDir) + sep) ? file : join(publicDir, "\0outside");
}

export function isMissingAsset(publicDir: string, url: string): boolean {
  const file = assetFileFor(publicDir, url);
  if (file === null) return false;
  try { return !existsSync(file) || !statSync(file).isFile(); } catch { return true; }
}

export function missingAssetsAre404(publicDir: string): Plugin {
  return {
    name: "kynex-missing-assets-404",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if ((req.method === "GET" || req.method === "HEAD") && req.url && isMissingAsset(publicDir, req.url)) {
          res.statusCode = 404;
          res.setHeader("Content-Type", "text/plain; charset=utf-8");
          res.setHeader("Cache-Control", "no-store");
          res.end(`Not found: ${req.url.split(/[?#]/)[0]} (asset not installed; see artifacts/web/scripts)`);
          return;
        }
        next();
      });
    },
  };
}
