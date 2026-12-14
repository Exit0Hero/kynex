// Finds exercise videos on Wikimedia Commons whose OWN licence allows commercial use and modification
// (CC0, public domain, CC BY, CC BY-SA), and adds them to manifest.json (dataset "wikimedia-commons", split dev).
// Licence and attribution are stored per video. NC/ND and unknown licences are skipped. No labels are invented.
//   node tools/commons.mjs [maxPerQuery=4] [maxMB=60]
import { readFileSync, writeFileSync, existsSync } from "node:fs";
const ROOT = "D:/dev/kynex-datasets";
const [PER = 4, MAXMB = 60] = process.argv.slice(2).map(Number);
const UA = { "User-Agent": "KynexDatasetPipeline/0.1 (internal research tooling)" };
import { politeFetch } from "./polite-fetch.mjs";
const QUERIES = {
  // 12 Dec round 3: the 12 exercises without videos, synonyms + view/position terms.
  "plank": ["plank exercise","forearm plank","front plank side view","plank hold"],
  "bird-dog": ["bird dog exercise","quadruped arm leg raise","bird dog core"],
  "trunk-rotation": ["trunk rotation exercise","torso twist","standing trunk twist"],
  "side-bend": ["side bend exercise","lateral trunk flexion","standing side stretch"],
  "straight-leg-raise": ["straight leg raise","supine leg raise","lying leg raise"],
  "hamstring-curl": ["standing hamstring curl","standing leg curl","knee flexion standing"],
  "hip-extension": ["standing hip extension","standing leg extension backward","glute kickback standing"],
  "seated-knee-extension": ["seated knee extension","seated leg extension exercise","sitting knee straightening"],
  "forward-bend": ["forward bend stretch","standing toe touch","forward fold"],
  "back-extension": ["standing back extension","standing backbend exercise","lumbar extension standing"],
  "shoulder-flexion": ["front raise exercise","shoulder flexion exercise","arm raise forward"],
  "shoulder-abduction": ["lateral raise exercise","shoulder abduction exercise","side arm raise"],
  "calf-raise": ["calf raise side view", "heel raise standing side", "calf raise", "heel raise exercise", "standing calf raise", "tiptoe exercise"],
  "forward-lunge": ["lunge side view", "forward lunge side", "forward lunge", "lunges", "lunge workout"],
  "neck-side-bend": ["neck lateral flexion front", "neck side stretch", "neck stretch", "neck side bend", "lateral neck flexion"],
  "chin-tuck": ["chin tuck side view", "head retraction", "chin tuck", "neck retraction exercise", "cervical retraction"],
  "neck-rotation": ["neck rotation front", "head rotation exercise", "neck rotation", "head turn exercise", "neck exercise"],
  "glute-bridge": ["glute bridge side view", "bridge exercise lying", "glute bridge", "hip bridge exercise", "bridge exercise physiotherapy"],
  "elbow-flexion": ["biceps curl front view", "arm curl standing", "biceps curl", "dumbbell curl", "elbow flexion"],
  "single-leg-stance": ["one leg stand front", "single leg stance", "single leg balance", "standing on one leg", "balance exercise"],
  squat: ["squat exercise", "bodyweight squat"], 
   "sit-to-stand": ["sit to stand", "chair stand test"],
  "hip-abduction": ["standing hip abduction"], marching: ["marching in place"],  
    
    
  "shoulder-shrug": ["shoulder shrug"],  
};
const OK = /^(cc0|public domain|pd|cc by(-sa)? ?\d(\.\d)?|cc-by(-sa)?-\d(\.\d)?)/i;
const BAD = /nc|nd/i;
const strip = (h) => String(h ?? "").replace(/<[^>]*>/g, "").trim().slice(0, 200);
const m = JSON.parse(readFileSync(`${ROOT}/manifest.json`, "utf8"));
const have = new Set(m.videos.map((v) => v.source.url ?? v.source.path));
let added = 0, skipped = 0;
const S = `${ROOT}/cache/searched.json`, searched = existsSync(S) ? JSON.parse(readFileSync(S, "utf8")) : {};
const ONLY = process.env.ONLY ? new Set(process.env.ONLY.split(",")) : null;
for (const [exercise, qs] of Object.entries(QUERIES)) for (const q of (Array.isArray(qs) ? qs : [])) {
  if (ONLY && !ONLY.has(exercise)) continue;
  if (searched[`commons:${q}`]) continue; // searched before: do not repeat
  const u = `https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=20&gsrsearch=${encodeURIComponent(`${q} filetype:video`)}&prop=imageinfo&iiprop=url|size|dimensions|extmetadata|mime`;
  const r = await politeFetch(u, 2500);
  if (!r.ok) { console.log(`${exercise}: HTTP ${r.status}`); continue; }
  searched[`commons:${q}`] = new Date().toISOString();
  const pages = Object.values((await r.json()).query?.pages ?? {});
  let n = m.videos.filter((v) => v.exercise === exercise && v.dataset === "wikimedia-commons").length;
  for (const p of pages) {
    const ii = p.imageinfo?.[0]; if (!ii || n >= PER) continue;
    const md = ii.extmetadata ?? {}, lic = strip(md.LicenseShortName?.value);
    if (!OK.test(lic) || BAD.test(lic.replace(/^cc0/i, ""))) { skipped++; continue; }
    if (!/^video\//.test(ii.mime) || ii.size > MAXMB * 1e6 || have.has(ii.url) || Math.min(ii.width ?? 0, ii.height ?? 0) < 360) { skipped++; continue; } // >= 360 px short side
    m.videos.push({ id: `commons-${exercise}-${p.pageid}`, dataset: "wikimedia-commons", exercise, split: "dev", source: { url: ii.url },
      licence: { name: lic, commercialUse: true, url: strip(md.LicenseUrl?.value), artist: strip(md.Artist?.value), page: `https://commons.wikimedia.org/?curid=${p.pageid}`, title: p.title },
      labels: null, note: "query match only: the exercise shown is NOT verified; no independent labels" });
    have.add(ii.url); n++; added++;
  }
  console.log(`${exercise} "${q}": ${n}`);
}
writeFileSync(`${ROOT}/manifest.json`, JSON.stringify(m, null, 2)); writeFileSync(S, JSON.stringify(searched, null, 1));
console.log(`added ${added}, skipped ${skipped} (licence, size, type or duplicate)`);
