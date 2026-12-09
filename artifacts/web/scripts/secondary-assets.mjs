// OPTIONAL, opt-in (never part of `build`): the files the experimental secondary pose models need.
//   public/models/secondary/  MoveNet SinglePose Lightning / Thunder (Google, Apache-2.0; TF Hub
//                             google/movenet/singlepose/{lightning,thunder}/4), TF.js graph-model format as
//                             redistributed in the npm package @vladmandic/human-models@3.0.4 (package MIT; the
//                             model.json records "convertedBy https://github.com/vladmandic", source TF Hub).
//   public/tfjs/wasm/         TensorFlow.js WebAssembly backend (Apache-2.0), copied from the installed package.
//   --bench also fetches      public/models/pose_landmarker_lite.task (Google MediaPipe, Apache-2.0, unmodified per
//                             npm package ptmaker-vision-models@1.1.0) for the model benchmark only.
// Provenance limits: Google's own download hosts (tfhub.dev, Kaggle, storage.googleapis.com) were unreachable from the
// development sandbox, so these copies could not be compared byte-for-byte with Google's originals. Every file is
// pinned to the npm tarball's sha512 integrity AND its own SHA-256 below; anything else is refused.
// Without these files the app works exactly as before: secondary verification just reports "model unavailable".
// Usage: node scripts/secondary-assets.mjs [--bench]       (needs `tar` on PATH: Linux, macOS, Windows 10+)
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const webRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
const sha512b64 = (buf) => createHash("sha512").update(buf).digest("base64");

export const PACKAGES = [
  {
    tarball: "https://registry.npmjs.org/@vladmandic/human-models/-/human-models-3.0.4.tgz",
    integrity: "sha512-qTqdbwQWh+wXkiJ51bmgkV6xB+L7zhkZu0TEq+xzwe1VvJ4+JB5JoOYJQ4ebvtkp8Bu+MBm4s+BIz0KCyIlAqQ==",
    files: [
      ["package/models/movenet-lightning.json", "models/secondary/movenet-lightning.json", "df8cbde44d00f533ccc4916a7c6ebc17316532fb3fadad114ec667fef22872e9"],
      ["package/models/movenet-lightning.bin", "models/secondary/movenet-lightning.bin", "bf97bc10d9c8a11200b0190ed64ce039b6252f1aff7cb552aca99b3d191c2f34"],
      ["package/models/movenet-thunder.json", "models/secondary/movenet-thunder.json", "7ac4e2a8449fc279f71b8b0ba52f7c5daafc124ce9b6bf7549289ca432e342b6"],
      ["package/models/movenet-thunder.bin", "models/secondary/movenet-thunder.bin", "a2925747fccaf737c0f20eacdeff919efd5d514e90242397002a0de349dff18c"],
    ],
  },
  {
    bench: true,
    tarball: "https://registry.npmjs.org/ptmaker-vision-models/-/ptmaker-vision-models-1.1.0.tgz",
    integrity: "sha512-bGy9vtSmmlWxZpmEkgtxJPap5k14dgPIXB5pDWPRLrA5Y4YM2QNCm9zsrjLXFJAmgYRvuskIFhdqMZCm/0POoQ==",
    files: [["package/pose_landmarker_lite.task", "models/pose_landmarker_lite.task", "59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a"]],
  },
];

const bench = process.argv.includes("--bench");
const pub = join(webRoot, "public");

// 1. TF.js WebAssembly backend files.
const wasmSrc = join(webRoot, "node_modules", "@tensorflow", "tfjs-backend-wasm", "dist");
if (!existsSync(wasmSrc)) throw new Error("[secondary-assets] @tensorflow/tfjs-backend-wasm is not installed: run pnpm install.");
mkdirSync(join(pub, "tfjs", "wasm"), { recursive: true });
for (const f of ["tfjs-backend-wasm.wasm", "tfjs-backend-wasm-simd.wasm", "tfjs-backend-wasm-threaded-simd.wasm"]) cpSync(join(wasmSrc, f), join(pub, "tfjs", "wasm", f));

// 2. Model files.
for (const pkg of PACKAGES) {
  if (pkg.bench && !bench) continue;
  const missing = pkg.files.filter(([, out, sum]) => { const p = join(pub, out); return !existsSync(p) || sha256(readFileSync(p)) !== sum; });
  if (!missing.length) continue;
  console.log(`[secondary-assets] downloading ${pkg.tarball}`);
  const res = await fetch(pkg.tarball);
  if (!res.ok) throw new Error(`[secondary-assets] HTTP ${res.status} from ${pkg.tarball}`);
  const tgz = Buffer.from(await res.arrayBuffer());
  if (`sha512-${sha512b64(tgz)}` !== pkg.integrity) throw new Error(`[secondary-assets] ${pkg.tarball} doesn't match its pinned integrity; refusing.`);
  const tmp = mkdtempSync(join(tmpdir(), "kynex-secondary-"));
  try {
    writeFileSync(join(tmp, "p.tgz"), tgz);
    execFileSync("tar", ["-xzf", "p.tgz", ...missing.map(([inner]) => inner)], { cwd: tmp });
    for (const [inner, out, sum] of missing) {
      const buf = readFileSync(join(tmp, inner));
      if (sha256(buf) !== sum) throw new Error(`[secondary-assets] ${inner} doesn't match its pinned SHA-256; refusing.`);
      mkdirSync(dirname(join(pub, out)), { recursive: true });
      writeFileSync(join(pub, out), buf);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
console.log("[secondary-assets] ready");
