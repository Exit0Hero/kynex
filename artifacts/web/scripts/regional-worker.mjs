// Phase 6 (experimental, opt-in): bundles src/lib/regional/regional.worker.ts into ONE self-contained classic worker
// script, public/regional/regional.worker.js. MediaPipe Tasks loads its WebAssembly runtime with importScripts, which
// only exists in classic workers; the Vite dev server cannot serve a classic worker that has imports, and the app's
// Content Security Policy (rightly) forbids eval. A pre-bundled classic script works the same in dev and production.
// Run by `node scripts/secondary-assets.mjs --regional` (git-ignored output, like the model files).
import { build } from "vite";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const webRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
await build({
  configFile: false,
  root: webRoot,
  logLevel: "warn",
  build: {
    lib: { entry: join(webRoot, "src/lib/regional/regional.worker.ts"), formats: ["iife"], name: "KynexRegionalWorker", fileName: () => "regional.worker.js" },
    outDir: join(webRoot, "public/regional"),
    emptyOutDir: true,
    minify: true,
    sourcemap: false,
    copyPublicDir: false,
  },
});
console.log("[regional-worker] public/regional/regional.worker.js ready");
