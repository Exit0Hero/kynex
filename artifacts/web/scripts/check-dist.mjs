// Phase 7 (P7.16): fails the build if dist/ contains development media, local secrets, private research material, or
// model assets without their licence record. Run after `vite build` (package.json "build").
//   node scripts/check-dist.mjs [distDir]
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join, relative, extname, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { checkModelAssets } from "./check-model-assets.mjs";

const DEV_MEDIA = new Set([".y4m", ".mp4", ".webm", ".mov", ".avi", ".mkv"]);
/** Approved product videos (upstream sync 12 Dec 2026): the exercise library's demonstration clips, one folder level,
 *  .mp4 only. Every other video file (recordings, fake-camera .y4m, anything nested) is still refused. */
const PRODUCT_VIDEO = /^exercise-videos\/[a-z0-9-]+\.mp4$/;
const SECRET_FILES = /^(\.env.*|.*\.pem|.*\.key|credentials.*\.json|.*\.p12|id_rsa.*)$/i;
const TEXT = new Set([".js", ".mjs", ".css", ".html", ".json", ".webmanifest", ".txt", ".md", ".svg", ".map"]);
const PATTERNS = [
  [/zz-devdata/, "development data path"],
  [/TEST_SIGN_IN_CODE\s*[=:]\s*["']?\d{4,}/, "test sign-in code value"],
  [/DEMO_PASSWORD\s*[=:]\s*["'][^"']{6,}/, "demo password value"],
  [/-----BEGIN (RSA |EC |OPENSSH |)PRIVATE KEY-----/, "private key"],
  [/\bsk-[A-Za-z0-9]{24,}\b/, "API secret key"],
  [/kynex-rnd\/(?:blob|tree)\/[^"'\s]*held-?out/i, "held-out research data reference"],
];

/** dist-relative path with "/" separators whatever the OS: Windows' path.relative gives "models\\secondary\\x.bin".
 *  Both separators are accepted on every platform (a backslash is never a legitimate character in a dist path). */
export function normalizeDistPath(rel) { return String(rel).split(/[\\/]+/).filter((seg) => seg && seg !== ".").join("/"); }

/** Problems decided by the path alone (exported so both separator styles are tested on any OS). */
export function pathProblems(relRaw) {
  const rel = normalizeDistPath(relRaw);
  const name = rel.split("/").at(-1) ?? "";
  const out = [];
  if (rel.split("/").some((seg) => seg.startsWith("zz-"))) out.push(`development folder shipped: ${rel}`);
  if (DEV_MEDIA.has(extname(name).toLowerCase()) && !PRODUCT_VIDEO.test(rel)) out.push(`video file shipped: ${rel}`);
  if (SECRET_FILES.test(name)) out.push(`secret-like file shipped: ${rel}`);
  if (/^models\/(pose_landmarker_lite\.task|secondary\/blazepose-)/i.test(rel)) out.push(`benchmark-only model fixture shipped: ${rel}`);
  return out;
}

function walk(dir) { return readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p]; }); }

/** Returns the list of problems (empty = clean). Exported for tests. */
export function checkDist(dist) {
  if (!existsSync(dist)) return [`${dist} does not exist`];
  const problems = [];
  const files = walk(dist);
  for (const f of files) {
    // Windows fix: the old .replace(/\\\\/g, "/") matched TWO backslashes, so on Windows no path was normalised and the
    // "models/..." rule never matched (benchmark-only models passed the check).
    const rel = normalizeDistPath(relative(dist, f));
    problems.push(...pathProblems(rel));
    if (TEXT.has(extname(f).toLowerCase()) && statSync(f).size < 20_000_000) {
      const s = readFileSync(f, "utf8");
      for (const [re, what] of PATTERNS) if (re.test(s)) problems.push(`${what} in ${rel}`);
    }
  }
  // P0 (19 Dec 2026): every model file shipped must be a usable model (JSON + shard sizes, .task and .wasm signatures).
  problems.push(...checkModelAssets(dist).problems);
  const hasModels = files.some((f) => /(^|\/)models\/.+\.(task|bin)$/i.test(normalizeDistPath(relative(dist, f))));
  if (hasModels && !existsSync(join(dist, "licenses", "model-assets.md"))) problems.push("model assets shipped without licenses/model-assets.md");
  return problems;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dist = process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), "..", "dist");
  const problems = checkDist(dist);
  if (problems.length) { console.error(`[check-dist] ${problems.length} problem(s):\n- ${problems.slice(0, 50).join("\n- ")}`); process.exit(1); }
  console.log(`[check-dist] clean (${walk(dist).length} files)`);
}
