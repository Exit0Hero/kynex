import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { execSync } from "node:child_process";
import { readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import { readUpdates } from "../api-server/src/updates/files.ts";
import { missingAssetsAre404 } from "./asset-guard.ts";

/**
 * Phase 7 (P7.16): public/ is copied into dist/ wholesale, including git-ignored local development folders
 * (public/zz-*: development frames, reference outputs). Remove them from every build; scripts/check-dist.mjs then
 * fails the build if anything development-only, secret-like or unlicensed remains.
 */
const BENCH_ONLY = ["models/pose_landmarker_lite.task", ...["detector", "full", "heavy"].flatMap((k) => [`models/secondary/blazepose-${k}.json`, `models/secondary/blazepose-${k}.bin`])];
function excludeDevelopmentPublic(): Plugin {
  return {
    name: "kynex-exclude-dev-public",
    apply: "build",
    closeBundle() {
      const dist = join(__dirname, "dist");
      try { for (const n of readdirSync(dist)) if (n.startsWith("zz-")) rmSync(join(dist, n), { recursive: true, force: true }); } catch { /* no dist */ }
      // Benchmark-only model fixtures (scripts/secondary-assets.mjs --bench) are not part of the app.
      for (const f of BENCH_ONLY) rmSync(join(dist, f), { force: true });
    },
  };
}

// Phase 1.8: every saved result records which build and which motion engine version produced it.
// Versions come from git at build time; "-dirty" marks uncommitted changes; "unknown" if git isn't available.
const git = (args: string) => {
  try {
    return execSync(`git ${args}`, { cwd: __dirname, stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return "";
  }
};
const dirty = (path: string) => (git(`status --porcelain -- ${path}`) ? "-dirty" : "");
const engineVersion = (dir: string) => {
  const pkg = JSON.parse(readFileSync(new URL(`../../lib/${dir}/package.json`, import.meta.url), "utf8")) as { name: string; version: string };
  return `${pkg.name}@${pkg.version}+${git(`log -1 --format=%h -- ../../lib/${dir}`) || "unknown"}${dirty(`../../lib/${dir}`)}`;
};
// Hosted builds (staging, 28 Dec 2026) may have no git history: use the host's commit variable instead.
const hostCommit = (process.env.KYNEX_COMMIT ?? process.env.RENDER_GIT_COMMIT ?? process.env.RAILWAY_GIT_COMMIT_SHA ?? process.env.SOURCE_COMMIT ?? "").slice(0, 7);
const hostBranch = process.env.RENDER_GIT_BRANCH ?? process.env.RAILWAY_GIT_BRANCH ?? "";
const appBuild = `${git("rev-parse --short HEAD") || hostCommit || "unknown"}${dirty("../..")} ${hostBranch || git("rev-parse --abbrev-ref HEAD") || "?"} ${new Date().toISOString().slice(0, 16)}Z`;

// The newest version whose "What is new" points are in this build, so an older page never shows points it does not have.
const newestUpdate = readUpdates(fileURLToPath(new URL("../api-server/updates", import.meta.url)))[0]?.version ?? "";

export default defineConfig({
  plugins: [react(), tailwindcss(), excludeDevelopmentPublic(), missingAssetsAre404(join(__dirname, "public"))],
  define: {
    __KYNEX_UPDATE__: JSON.stringify(newestUpdate),
    __KYNEX_APP_BUILD__: JSON.stringify(appBuild),
    __KYNEX_ENGINE_VERSION_ORIGINAL__: JSON.stringify(engineVersion("motion")),
    __KYNEX_ENGINE_VERSION_EXPERIMENTAL__: JSON.stringify(engineVersion("motion-experimental")),
  },
  // Fix 2.5: the pose worker is a classic script (MediaPipe loads its runtime with importScripts, which module workers lack).
  worker: { format: "iife" },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: false,
  },
});
