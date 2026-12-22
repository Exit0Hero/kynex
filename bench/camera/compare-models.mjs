// Compare pose models (or extraction settings) on identical clips: eval-videos.ts JSON (counts) plus
// skeleton-stability.ts JSON (raw landmark stability) per model. Prints one markdown table by split.
// usage: node bench/camera/compare-models.mjs <name>=<counts.json>,<stability.json> ...
import { readFileSync } from "node:fs";
const runs = process.argv.slice(2).map((a) => { const [name, files] = a.split("="); const [c, s] = files.split(","); return { name, counts: JSON.parse(readFileSync(c, "utf8")), stab: JSON.parse(readFileSync(s, "utf8")) }; });
const q = (v, p) => { const s = v.filter((x) => typeof x === "number" && Number.isFinite(x)).sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN; };
const ids = new Set(runs[0].counts.map((r) => r.id));
for (const r of runs) for (const id of [...ids]) if (!r.counts.some((x) => x.id === id)) ids.delete(id);
const splits = [...new Set(runs[0].counts.filter((r) => ids.has(r.id)).map((r) => r.split))].sort();
console.log("| model | split | clips | labelled exact | labelled |error| | over-counts (clips) | negative false reps | never placed | person % med | required-joint % med | detect ms med / p95 |");
console.log("|---|---|---|---|---|---|---|---|---|---|---|");
for (const split of [...splits, "ALL"]) for (const r of runs) {
  const rows = r.counts.filter((x) => ids.has(x.id) && (split === "ALL" || x.split === split));
  const lab = rows.filter((x) => x.label !== null && x.label !== undefined);
  const neg = rows.filter((x) => x.label === 0);
  console.log(`| ${r.name} | ${split} | ${rows.length} | ${lab.filter((x) => x.countErr === 0).length}/${lab.length} | ${lab.reduce((s, x) => s + Math.abs(x.countErr ?? 0), 0)} | ${lab.filter((x) => (x.countErr ?? 0) > 0).length} | ${neg.reduce((s, x) => s + x.full, 0)} | ${rows.filter((x) => !x.placed).length} | ${q(rows.map((x) => x.personPct), .5)} | ${q(rows.map((x) => x.requiredPct), .5)} | ${q(rows.map((x) => x.detectMed), .5)} / ${q(rows.map((x) => x.detectP95), .5)} |`);
}
console.log("");
console.log("| model | clips (stability) | raw jitter median (torso) | raw limb-length CV median | raw spike frames median % | drawn jitter median |");
console.log("|---|---|---|---|---|---|");
const common = new Set(runs[0].stab.map((x) => x.id).filter((id) => runs.every((r) => r.stab.some((y) => y.id === id))));
for (const r of runs) {
  const s = r.stab.filter((x) => common.has(x.id));
  console.log(`| ${r.name} | ${s.length} | ${q(s.map((x) => x.jitterRaw), .5).toFixed(4)} | ${q(s.map((x) => x.boneCvRaw), .5).toFixed(3)} | ${(100 * q(s.map((x) => x.spikeRaw), .5)).toFixed(2)} | ${q(s.map((x) => x.jitterDrawn), .5).toFixed(4)} |`);
}
console.log("");
console.log("Per labelled clip (counted / label):");
for (const id of [...ids].sort()) {
  const label = runs[0].counts.find((x) => x.id === id).label;
  if (label === null || label === undefined) continue;
  const vals = runs.map((r) => r.counts.find((x) => x.id === id).full);
  if (new Set(vals).size > 1) console.log(`  ${id} (label ${label}): ${runs.map((r, k) => `${r.name} ${vals[k]}`).join(", ")}`);
}
