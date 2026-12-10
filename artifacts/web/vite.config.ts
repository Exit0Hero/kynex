import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { defineConfig } from "vite";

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
const appBuild = `${git("rev-parse --short HEAD") || "unknown"}${dirty("../..")} ${git("rev-parse --abbrev-ref HEAD") || "?"} ${new Date().toISOString().slice(0, 16)}Z`;

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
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
