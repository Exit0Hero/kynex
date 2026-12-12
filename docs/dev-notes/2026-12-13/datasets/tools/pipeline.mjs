import { politeFetch } from "./polite-fetch.mjs";
// Kynex dataset pipeline (12 Dec 2026). Everything stays under D:/dev/kynex-datasets; nothing is uploaded.
//   node tools/pipeline.mjs [acquire|extract|replay|report|all]
// acquire: copies/downloads manifest videos whose dataset licence is verified for commercial use (registry.json),
//          within maxVideos and budgetBytes; deduplicates by SHA-256 (index.json).
// extract: runs the repo's bench/camera/extract.mjs (the app's own pose model, offline) once per video; cached by hash.
// replay:  runs tools/replay.mts per video (cached observations -> experimental engine).
// report:  reports/<date>.md, one row per video, grouped by exercise and split; label comparison where labels exist.
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, createWriteStream, existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { pipeline as pipe } from "node:stream/promises";
import { Readable } from "node:stream";
const ROOT = "D:/dev/kynex-datasets", REPO = process.env.KYNEX_REPO ?? "D:/dev/kynex-wt/integrated";
const ENGINE = `${REPO}/lib/motion-experimental/src`;
const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const j = (p) => JSON.parse(readFileSync(p, "utf8"));
const manifest = j(`${ROOT}/manifest.json`), registry = j(`${ROOT}/registry.json`);
const indexPath = `${ROOT}/index.json`;
const index = existsSync(indexPath) ? j(indexPath) : { videos: {} }; // id -> { file, sha, bytes, split, exercise, dataset }
const save = () => writeFileSync(indexPath, JSON.stringify(index, null, 1));
const sha = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");
const env = { ...process.env, TEMP: "D:/dev/tmp", TMP: "D:/dev/tmp" };

async function acquire() {
  const allowed = new Map(registry.datasets.map((d) => [d.id, d.licence.verified && d.licence.commercialUse]));
  let bytes = Object.values(index.videos).reduce((a, v) => a + v.bytes, 0);
  const seen = new Map(Object.entries(index.videos).map(([id, v]) => [v.sha, id]));
  for (const v of manifest.videos) {
    if (v.excluded) { console.log(`excluded ${v.id}: ${v.excluded}`); continue; }
    if (index.videos[v.id]) continue;
    if (!allowed.get(v.dataset)) { console.log(`skip ${v.id}: licence for ${v.dataset} not verified for commercial use`); continue; }
    if (Object.keys(index.videos).length >= manifest.maxVideos) { console.log("stop: maxVideos reached"); break; }
    if (!["dev", "heldout"].includes(v.split)) { console.log(`skip ${v.id}: split must be dev or heldout`); continue; }
    const out = `${ROOT}/raw/${v.split}/${v.id}${extname(v.source.path ?? new URL(v.source.url).pathname) || ".mp4"}`;
    if (v.source.path) copyFileSync(v.source.path, out);
    else { const r = await politeFetch(v.source.url, 8000); if (!r.ok) { console.log(`skip ${v.id}: HTTP ${r.status}`); continue; } await pipe(Readable.fromWeb(r.body), createWriteStream(out)); }
    const h = sha(out), b = statSync(out).size;
    if (seen.has(h)) { console.log(`duplicate ${v.id} = ${seen.get(h)}; not kept`); continue; }
    if (bytes + b > manifest.budgetBytes) { console.log(`stop: ${v.id} would exceed the storage budget`); break; }
    bytes += b; seen.set(h, v.id);
    index.videos[v.id] = { file: out, sha: h, bytes: b, split: v.split, exercise: v.exercise, dataset: v.dataset, labels: v.labels ?? null };
    console.log(`kept ${v.id} (${(b / 1e6).toFixed(1)} MB)`);
  }
  save();
  console.log(`total ${(bytes / 1e9).toFixed(2)} GB of ${(manifest.budgetBytes / 1e9).toFixed(1)} GB, ${Object.keys(index.videos).length} videos`);
}

async function withDevServer(fn) {
  const vite = spawn(process.execPath, [`${REPO}/artifacts/web/node_modules/vite/bin/vite.js`, "--port", "8090", "--strictPort"], { cwd: `${REPO}/artifacts/web`, env, stdio: "ignore" });
  try {
    for (let i = 0; i < 120; i++) { try { if ((await fetch("http://localhost:8090/")).ok) break; } catch {} await new Promise((r) => setTimeout(r, 1000)); }
    // Warm the dependency pre-bundle the extractor imports.
    await fetch("http://localhost:8090/src/main.tsx").catch(() => {});
    await new Promise((r) => setTimeout(r, 3000));
    return await fn();
  } finally { vite.kill(); }
}

async function extract() {
  const todo = Object.entries(index.videos).filter(([, v]) => !existsSync(`${ROOT}/cache/pf/${v.sha}.pf.json.gz`));
  if (!todo.length) return console.log("extract: all cached");
  const ffdir = dirname((await import("ffmpeg-static")).default);
  await withDevServer(async () => {
    for (const [id, v] of todo) {
      const out = `${ROOT}/cache/pf/${v.sha}.pf.json.gz`;
      try {
        execFileSync(process.execPath, [`${REPO}/bench/camera/extract.mjs`], { env: { ...env, PATH: `${ffdir};${env.PATH}`, BASE: "http://localhost:8090", VIDEO: v.file, FPS: "15", MAX_S: process.env.MAX_S ?? "60", OUT: out, CHROME, PLAYWRIGHT_DIR: `${ROOT}/tools` }, stdio: "inherit", timeout: 30 * 60 * 1000 });
      } catch (e) { console.log(`extract failed for ${id}: ${e.message.split("\n")[0]}`); }
    }
  });
}

function replay() {
  const tsx = `${REPO}/node_modules/.pnpm/tsx@4.23.15/node_modules/tsx/dist/cli.mjs`;
  for (const [id, v] of Object.entries(index.videos)) {
    const pf = `${ROOT}/cache/pf/${v.sha}.pf.json.gz`;
    if (!existsSync(pf)) continue;
    const out = execFileSync(process.execPath, [tsx, `${ROOT}/tools/replay.mts`, ENGINE, pf, v.exercise], { env, encoding: "utf8" }).trim().split("\n").pop();
    v.result = JSON.parse(out);
    console.log(id, out.slice(0, 160));
    // Original engine on the same cached observations (its own live preprocessing; see replay.mts).
    try { v.resultOriginal = JSON.parse(execFileSync(process.execPath, [tsx, `${ROOT}/tools/replay.mts`, `${REPO}/lib/motion/src`, pf, v.exercise, "original"], { env, encoding: "utf8" }).trim().split("\n").pop()); }
    catch (e) { v.resultOriginal = { error: String(e.message ?? e).slice(0, 200) }; }
  }
  save();
}

async function thumbs() {
  const ff = (await import("ffmpeg-static")).default;
  for (const [id, v] of Object.entries(index.videos)) {
    const out = `${ROOT}/reports/thumbs/${id}.jpg`;
    if (existsSync(out)) continue;
    try { execFileSync(ff, ["-loglevel", "error", "-y", "-i", v.file, "-t", "60", "-vf", "fps=1/8,scale=240:-2,tile=4x1", "-frames:v", "1", out]); } catch { console.log(`thumb failed: ${id}`); }
  }
}


// Six-way triage (no video is discarded). Primary category in priority order; every non-suitable video is also a
// negative/robustness case, and any full rep it produces is listed as a potential false positive (not confirmed).
function category(x) {
  const s = x.suitability ?? {}, det = x.withPerson / Math.max(1, x.frames);
  if (det < 0.5) return "Poor person detection";
  const wantUp = ["standing", "seated"].includes(s.prescribedPosition);
  if (s.positionObserved && (s.positionObserved === "upright") !== wantUp) return "Incorrect exercise position";
  if (s.viewObserved && s.viewObserved !== s.prescribedView) return "Incorrect camera viewpoint";
  if ((x.metrics?.gaps ?? 0) > 2 || x.pauses > 2) return "Tracking interruptions";
  return s.suitable ? "Suitable" : "Tracking interruptions";
}
function benchmarkSummary(rows) {
  const L = ["## Exercise-wise metrics (descriptive only, NOT accuracy: no independent ground truth)", "",
    "| exercise | videos | suitable | person detected | mean visibility | view accepted | started | full / partial | gaps (recovered) | potential false positives | replay ms/frame |",
    "|---|---|---|---|---|---|---|---|---|---|---|"];
  const by = {};
  for (const [, v] of rows) if (v.result && !v.result.error) (by[v.exercise] ??= []).push(v.result);
  for (const [ex, xs] of Object.entries(by).sort()) {
    const sum = (f) => xs.reduce((a, x) => a + (f(x) ?? 0), 0), pct = (a, b) => (b ? Math.round((100 * a) / b) + " %" : "-");
    const fr = sum((x) => x.frames), wp = sum((x) => x.withPerson);
    const stTot = sum((x) => Object.values(x.metrics?.statusFrames ?? {}).reduce((a, b) => a + b, 0)), wv = sum((x) => x.metrics?.statusFrames?.["wrong-view"]);
    const unsuit = xs.filter((x) => category(x) !== "Suitable");
    L.push(`| ${ex} | ${xs.length} | ${xs.length - unsuit.length} | ${pct(wp, fr)} | ${(sum((x) => x.metrics?.meanVisibility) / xs.length).toFixed(2)} | ${pct(stTot - wv, stTot)} | ${xs.filter((x) => x.firstPlacedMs !== null).length}/${xs.length} | ${sum((x) => x.full)} / ${sum((x) => x.partial)} | ${sum((x) => x.metrics?.gaps)} (${sum((x) => x.metrics?.recovered)}) | ${unsuit.reduce((a, x) => a + x.full, 0)} | ${(sum((x) => x.metrics?.replayMsPerFrame) / xs.length).toFixed(2)} |`);
  }
  L.push("", "Potential false positives = full reps counted in videos not classed Suitable. Unverified: the videos have no labels and their exercise is not human-checked.", "Replay ms/frame = engine replay on the PC only; it excludes pose inference and is not phone latency.", "");
  const cats = {};
  for (const [id, v] of rows) if (v.result && !v.result.error) (cats[category(v.result)] ??= []).push(id);
  L.push("## Categories (no video discarded; every non-suitable video is kept as a negative/robustness case)", "");
  for (const k of ["Suitable", "Incorrect camera viewpoint", "Incorrect exercise position", "Poor person detection", "Tracking interruptions"]) L.push(`- **${k}** (${cats[k]?.length ?? 0}): ${(cats[k] ?? []).join(", ") || "none"}`);
  const neg = rows.filter(([, v]) => v.result && !v.result.error && category(v.result) !== "Suitable").map(([id]) => id);
  L.push(`- **Negative and robustness test cases** (${neg.length}): all of the non-suitable videos above`, "");
  return L;
}
function report() {
  const rows = Object.entries(index.videos).sort((a, b) => (a[1].split + a[1].exercise).localeCompare(b[1].split + b[1].exercise));
  const L = [`# Dataset benchmark ${new Date().toISOString().slice(0, 10)}`, "", `Engine: ${ENGINE}. Counts are the engine's; "labelled" only where the dataset gives independent repetition labels.`, "Development and held-out videos are reported apart; held-out results must not be used to tune anything.", ""];
  L.push(...benchmarkSummary(rows));
  L.push("## Original vs experimental engine, same cached observations (descriptive; NOT accuracy, no ground truth)", "",
    "| exercise | videos | person frames (orig / exp) | started (orig / exp) | view accepted (orig / exp) | full / partial orig | full / partial / unverified exp | gaps recovered (orig / exp) |", "|---|---|---|---|---|---|---|---|");
  const byEx = {};
  for (const [, v] of rows) if (v.result && !v.result.error && v.resultOriginal && !v.resultOriginal.error) (byEx[v.exercise] ??= []).push(v);
  for (const [ex, vs] of Object.entries(byEx).sort()) {
    const s = (k, f) => vs.reduce((a, v) => a + (f(v[k]) ?? 0), 0);
    const va = (k) => { const st = vs.map((v) => v[k].metrics?.statusFrames ?? {}); const tot = st.reduce((a, x) => a + Object.values(x).reduce((p, q) => p + q, 0), 0); const wv = st.reduce((a, x) => a + (x["wrong-view"] ?? 0), 0); return tot ? Math.round((100 * (tot - wv)) / tot) + " %" : "-"; };
    L.push(`| ${ex} | ${vs.length} | ${s("resultOriginal", (x) => x.withPerson)} / ${s("result", (x) => x.withPerson)} | ${vs.filter((v) => v.resultOriginal.firstPlacedMs !== null).length} / ${vs.filter((v) => v.result.firstPlacedMs !== null).length} | ${va("resultOriginal")} / ${va("result")} | ${s("resultOriginal", (x) => x.full)} / ${s("resultOriginal", (x) => x.partial)} | ${s("result", (x) => x.full)} / ${s("result", (x) => x.partial)} / ${s("result", (x) => x.uncertain)} | ${s("resultOriginal", (x) => x.metrics?.recovered)} / ${s("result", (x) => x.metrics?.recovered)} |`);
  }
  L.push("", "Differences show where the engines behave differently on identical input; without independent labels they do not show which is right. The experimental engine also applies outlier rejection before smoothing (live parity).", "");
  for (const split of ["dev", "heldout"]) {
    const r = rows.filter(([, v]) => v.split === split);
    if (!r.length) continue;
    L.push(`## ${split}`, "", "| video | exercise | person frames | started | full (after start) | partial | uncertain | pauses | labelled | category | flags |", "|---|---|---|---|---|---|---|---|---|---|---|");
    for (const [id, v] of r) {
      const x = v.result;
      if (!x) { L.push(`| ${id} | ${v.exercise} | not processed | | | | | | | |`); continue; }
      const lab = v.labels?.reps ?? null;
      const flags = [x.withPerson / x.frames < 0.8 ? "person often missing" : "", x.firstPlacedMs === null ? "never started" : "", lab !== null && (x.fullAfterGo ?? x.full) !== lab ? `count off by ${(x.fullAfterGo ?? x.full) - lab}` : "", x.partial > x.full ? "mostly partial" : "", x.pauses > 2 ? "repeated pauses" : "", x.events?.view ? "view warning" : "", x.suitability && !x.suitability.suitable ? `unsuitable: seen ${x.suitability.viewObserved}/${x.suitability.positionObserved}, needs ${x.suitability.prescribedView}/${x.suitability.prescribedPosition}` : "", v.humanCheck ? "" : "exercise not human-checked"].filter(Boolean).join("; ");
      L.push(`| ${id} | ${v.exercise} | ${Math.round((100 * x.withPerson) / x.frames)} % | ${x.firstPlacedMs === null ? "no" : `${(x.firstPlacedMs / 1000).toFixed(1)} s`} | ${x.full} (${x.fullAfterGo ?? "-"}) | ${x.partial} | ${x.uncertain} | ${x.pauses} | ${lab ?? "-"} | ${category(x)} | ${flags} |`);
    }
    L.push("");
  }
  const file = `${ROOT}/reports/${new Date().toISOString().slice(0, 10)}.md`;
  writeFileSync(file, L.join("\n"));
  console.log(`report: ${file}`);
}

const cmd = process.argv[2] ?? "all";
if (cmd === "acquire" || cmd === "all") await acquire();
if (cmd === "extract" || cmd === "all") await extract();
if (cmd === "replay" || cmd === "all") replay();
if (cmd === "thumbs" || cmd === "all") await thumbs();
if (cmd === "report" || cmd === "all") report();
