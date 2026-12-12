// Internet Archive source (12 Dec 2026). Searches title/subject per exercise, keeps only items whose licenseurl is
// CC0 / public domain / CC BY / CC BY-SA (rejects NC, ND and unlicensed), picks one MP4 <= MAXMB, records attribution.
// Polite: one request at a time, gap + Retry-After (polite-fetch.mjs). Searched queries are remembered in
// cache/searched.json so the same source/query is not searched again.
// usage: node tools/archive.mjs [perExercise=3] [maxMB=60]
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { politeFetch } from "./polite-fetch.mjs";
const ROOT = "D:/dev/kynex-datasets", PER = Number(process.argv[2] ?? 3), MAXMB = Number(process.argv[3] ?? 60);
const Q = {
  "calf-raise": ["calf raise", "heel raise"], "forward-lunge": ["lunge"], "neck-side-bend": ["neck stretch"], "chin-tuck": ["chin tuck"],
  "neck-rotation": ["neck exercise"], "glute-bridge": ["glute bridge", "hip bridge"], "elbow-flexion": ["bicep curl", "biceps curl"],
  "single-leg-stance": ["balance exercise"], squat: ["squat exercise"], "sit-to-stand": ["sit to stand"], "shoulder-flexion": ["shoulder exercise"],
  plank: ["plank exercise"], "trunk-rotation": ["trunk rotation"], marching: ["marching in place"], "straight-leg-raise": ["leg raise"],
};
const OK = /creativecommons\.org\/(publicdomain\/(zero|mark)|licenses\/by(-sa)?\/)/i;
const S = `${ROOT}/cache/searched.json`, searched = existsSync(S) ? JSON.parse(readFileSync(S, "utf8")) : {};
const m = JSON.parse(readFileSync(`${ROOT}/manifest.json`, "utf8"));
const have = new Set(m.videos.map((v) => v.source.url ?? v.source.path));
let added = 0, rejected = 0;
for (const [exercise, qs] of Object.entries(Q)) for (const q of qs) {
  const key = `archive:${q}`; if (searched[key]) continue;
  const query = `(title:("${q}") OR subject:("${q}")) AND mediatype:movies AND licenseurl:*creativecommons*`;
  const r = await politeFetch(`https://archive.org/advancedsearch.php?q=${encodeURIComponent(query)}&fl[]=identifier&fl[]=title&fl[]=licenseurl&fl[]=creator&rows=25&output=json`, 3000);
  if (!r.ok) { console.log(`${exercise} "${q}": HTTP ${r.status}`); continue; }
  searched[key] = new Date().toISOString();
  let n = m.videos.filter((v) => v.exercise === exercise && v.dataset === "internet-archive").length;
  for (const d of (await r.json()).response?.docs ?? []) {
    if (n >= PER) break;
    if (!OK.test(d.licenseurl ?? "")) { rejected++; continue; }
    const md = await politeFetch(`https://archive.org/metadata/${encodeURIComponent(d.identifier)}`, 3000);
    if (!md.ok) continue;
    const files = ((await md.json()).files ?? []).filter((f) => /\.mp4$/i.test(f.name) && Number(f.size) <= MAXMB * 1e6).sort((a, b) => Number(a.size) - Number(b.size));
    const f = files.at(-1); if (!f) { rejected++; continue; }
    const url = `https://archive.org/download/${encodeURIComponent(d.identifier)}/${encodeURIComponent(f.name)}`;
    if (have.has(url)) continue;
    m.videos.push({ id: `archive-${exercise}-${d.identifier}`.slice(0, 120), dataset: "internet-archive", exercise, split: "dev", source: { url },
      licence: { name: d.licenseurl, commercialUse: true, url: d.licenseurl, artist: String(d.creator ?? ""), page: `https://archive.org/details/${d.identifier}`, title: String(d.title ?? "") },
      labels: null, note: "query match only: the exercise shown is NOT verified; no independent labels" });
    have.add(url); n++; added++;
  }
  console.log(`${exercise} "${q}": ${n}`);
}
writeFileSync(`${ROOT}/manifest.json`, JSON.stringify(m, null, 2)); writeFileSync(S, JSON.stringify(searched, null, 1));
console.log(`added ${added}, rejected ${rejected} (licence NC/ND/none, or no small MP4)`);
