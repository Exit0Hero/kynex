// P0 (19 Dec 2026): model asset integrity. Every model file that is present must be a usable model file:
//   - TF.js graph model JSON (models/**/*.json): parses, has modelTopology + weightsManifest; every weight shard it names
//     exists, and the shards' total size equals what the manifest's weight specs imply (shape x dtype, quantised or not);
//   - MediaPipe .task bundles: ZIP signature (at 0 or after MediaPipe's 2-byte prefix);
//   - WebAssembly (.wasm): "\0asm" signature.
// Optional models may be absent (they are opt-in); `--require` names files that must exist.
//   node scripts/check-model-assets.mjs [dir=dist] [--require models/pose_landmarker_full.task,...]
//   node scripts/check-model-assets.mjs --served http://localhost:3000 [--require ...]   (checks what a running server sends)
// Also run from check-dist.mjs on every build.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, dirname, posix } from "node:path";
import { fileURLToPath } from "node:url";

const DTYPE_BYTES = { float32: 4, int32: 4, bool: 1, uint8: 1, int8: 1, uint16: 2, int16: 2, float16: 2, complex64: 8 };
const ZIP = [0x50, 0x4b, 0x03, 0x04];
const at = (b, o, sig) => sig.every((x, i) => b[o + i] === x);
export const isTask = (b) => at(b, 0, ZIP) || at(b, 2, ZIP);
export const isWasm = (b) => at(b, 0, [0x00, 0x61, 0x73, 0x6d]);
const isHtml = (b) => /^\s*<(!doctype|html|head|body)/i.test(Buffer.from(b.subarray(0, 64)).toString("latin1"));

/** Bytes the manifest's weight specs need (per spec: element count x stored dtype size). Strings are not supported. */
export function expectedWeightBytes(manifest) {
  let total = 0;
  for (const group of manifest) for (const w of group.weights ?? []) {
    const n = (w.shape ?? []).reduce((a, d) => a * d, 1);
    const dtype = w.quantization?.dtype ?? w.dtype;
    const size = DTYPE_BYTES[dtype];
    if (size === undefined) return null;
    total += n * size;
  }
  return total;
}

/** Problems with one graph-model JSON given a way to read its shards (returns byte length or null if absent). */
export function graphModelProblems(name, text, shardSize) {
  let j;
  try { j = JSON.parse(text); } catch { return [`${name}: not valid JSON${isHtml(Buffer.from(text)) ? " (an HTML page was served/saved instead of the model)" : ""}`]; }
  if (!j?.modelTopology || !Array.isArray(j.weightsManifest)) return [`${name}: not a TF.js graph model (no modelTopology/weightsManifest)`];
  const problems = [];
  let actual = 0;
  for (const g of j.weightsManifest) for (const p of g.paths ?? []) {
    const size = shardSize(p);
    if (size === null) problems.push(`${name}: weight shard ${p} is missing`);
    else actual += size;
  }
  const want = expectedWeightBytes(j.weightsManifest);
  if (!problems.length && want !== null && want !== actual) problems.push(`${name}: weight shards hold ${actual} bytes, the manifest needs ${want}`);
  return problems;
}

const walk = (d) => existsSync(d) ? readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; }) : [];
const rel = (root, f) => relative(root, f).split(/[\\/]+/).join("/");

/** Check the model files under a built or public folder. */
export function checkModelAssets(root, require = []) {
  const problems = [], checked = [];
  for (const f of walk(root)) {
    const r = rel(root, f);
    const inScope = /^(models|mediapipe|tfjs)\//.test(r);
    if (!inScope) continue;
    if (/^models\/.+\.json$/.test(r)) {
      const shard = (p) => { const s = join(dirname(f), p); return existsSync(s) ? statSync(s).size : null; };
      problems.push(...graphModelProblems(r, readFileSync(f, "utf8"), shard)); checked.push(r);
    } else if (r.endsWith(".task")) {
      if (!isTask(readFileSync(f).subarray(0, 8))) problems.push(`${r}: not a MediaPipe .task bundle (bad signature)`); checked.push(r);
    } else if (r.endsWith(".wasm")) {
      if (!isWasm(readFileSync(f).subarray(0, 4))) problems.push(`${r}: not WebAssembly (bad signature)`); checked.push(r);
    }
  }
  for (const r of require) if (!existsSync(join(root, r))) problems.push(`${r}: required but missing`);
  return { problems, checked };
}

/** Check what a running server actually sends for each model URL (development or production). */
export async function checkServedAssets(base, urls) {
  const problems = [], results = [];
  const get = async (u) => { const res = await fetch(base + u, { cache: "no-store" }); return { status: res.status, type: res.headers.get("content-type"), body: new Uint8Array(await res.arrayBuffer()) }; };
  for (const u of urls) {
    const r = await get(u);
    const row = { url: u, status: r.status, type: r.type, bytes: r.body.length, ok: true, note: "" };
    const fail = (why) => { row.ok = false; row.note = why; problems.push(`${u}: ${why}`); };
    if (r.status !== 200) fail(`HTTP ${r.status}`);
    else if (/text\/html/i.test(r.type ?? "") || isHtml(r.body)) fail("served an HTML page instead of the file");
    else if (u.endsWith(".json")) {
      const shard = (p) => null; // shards are fetched below
      const j = (() => { try { return JSON.parse(Buffer.from(r.body).toString("utf8")); } catch { return null; } })();
      if (!j) fail("not valid JSON");
      else {
        const sizes = {};
        for (const g of j.weightsManifest ?? []) for (const p of g.paths ?? []) {
          const s = await get(posix.join(posix.dirname(u), p));
          sizes[p] = s.status === 200 && !/text\/html/i.test(s.type ?? "") ? s.body.length : null;
        }
        const ps = graphModelProblems(u, Buffer.from(r.body).toString("utf8"), (p) => sizes[p] ?? shard(p));
        if (ps.length) fail(ps.join("; "));
        else row.note = `${Object.keys(sizes).length} shard(s), ${Object.values(sizes).reduce((a, b) => a + b, 0)} bytes`;
      }
    } else if (u.endsWith(".task") && !isTask(r.body)) fail("not a MediaPipe .task bundle");
    else if (u.endsWith(".wasm") && !isWasm(r.body)) fail("not WebAssembly");
    results.push(row);
  }
  return { problems, results };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const req = (() => { const i = args.indexOf("--require"); return i >= 0 ? (args[i + 1] ?? "").split(",").filter(Boolean) : []; })();
  const si = args.indexOf("--served");
  if (si >= 0) {
    const base = args[si + 1];
    const urls = args.slice(si + 2).filter((a) => a.startsWith("/"));
    const { problems, results } = await checkServedAssets(base, urls.length ? urls : req.map((r) => "/" + r));
    for (const r of results) console.log(`${r.ok ? "OK  " : "FAIL"} ${r.status} ${r.type ?? "-"} ${r.bytes}B ${r.url} ${r.note}`);
    process.exit(problems.length ? 1 : 0);
  }
  const ri = args.indexOf("--require");
  const root = args.find((a, i) => !a.startsWith("--") && !(ri >= 0 && i === ri + 1)) ?? join(dirname(fileURLToPath(import.meta.url)), "..", "dist");
  const { problems, checked } = checkModelAssets(root, req);
  if (problems.length) { console.error(`[check-model-assets] ${problems.length} problem(s):\n- ${problems.join("\n- ")}`); process.exit(1); }
  console.log(`[check-model-assets] ${checked.length} model file(s) valid in ${root}`);
}
