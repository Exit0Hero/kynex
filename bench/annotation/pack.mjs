// Annotation pack tools (23 Dec 2026). Everything stays on the local disk; nothing here uploads anything.
//   node pack.mjs manifest <map.tsv> <videos.tsv> <out.json> [inventory.tsv] [seed]
//       clip list for annotate.html from a map (id \t exercise ...). Clip order is shuffled with a fixed seed so
//       annotators do not work through one exercise in a block. videos.tsv: id \t video path (the extraction list);
//       the optional inventory (header row with "file" and "fps" columns, quoted or not) supplies frame rates.
//   node pack.mjs merge <out.json> <export.json>... [--annotator XY]
//       merge per-clip exports into one { clipId: SequenceLabels } file for bench/camera/score-events.ts
//   node pack.mjs agree <exportsA.json> <exportsB.json>
//       agreement between two annotators' merged files (count, matched reps, timing differences)
import { readFileSync, writeFileSync } from "node:fs";
import { problems, mergeExports, agreement } from "./format.mjs";
const [cmd, ...a] = process.argv.slice(2);
const read = (f) => JSON.parse(readFileSync(f, "utf8"));
if (cmd === "manifest") {
  const [map, list, out, inv, seed = "23"] = a;
  const tsv = (f) => readFileSync(f, "utf8").split(/\r?\n/).filter(Boolean).map((l) => l.split("\t").map((x) => x.replace(/^"|"$/g, "")));
  const fps = new Map();
  if (inv) { const [head = [], ...rows] = tsv(inv); for (const r of rows) fps.set(r[head.indexOf("file")], r[head.indexOf("fps")]); }
  const info = new Map(tsv(list).map(([id, path]) => { const video = path.split(/[\\/]/).pop(); return [id, { video, fps: fps.get(video) }]; }));
  const rate = (s) => { const [n, d = "1"] = String(s ?? "").split("/"); const v = Number(n) / Number(d); return Number.isFinite(v) && v > 0 ? Math.round(v * 1000) / 1000 : null; };
  const clips = readFileSync(map, "utf8").split(/\r?\n/).map((l) => l.split("\t")).filter(([id, ex]) => id && ex && !id.startsWith("#"))
    .map(([id, exercise]) => ({ id, exercise, video: info.get(id)?.video ?? null, fps: rate(info.get(id)?.fps) }));
  let s = Number(seed) >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  for (let i = clips.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [clips[i], clips[j]] = [clips[j], clips[i]]; }
  clips.forEach((c, i) => (c.order = i + 1));
  writeFileSync(out, JSON.stringify({ format: "kynex-annotation-pack/1", createdAt: new Date().toISOString(), seed: Number(seed), clips }, null, 1));
  console.log(`${clips.length} clips, ${clips.filter((c) => !c.video).length} without a matching video file`);
} else if (cmd === "merge") {
  const ai = a.indexOf("--annotator"), who = ai >= 0 ? a.splice(ai, 2)[1] : null;
  const [out, ...files] = a;
  const { merged, conflicts } = mergeExports(files.map(read), who);
  let bad = 0;
  for (const [id, lab] of Object.entries(merged)) {
    const p = problems({ ...lab, clipId: id }, lab.durationMs ?? NaN);
    if (p.length) { bad++; console.error(`${id}: ${p.join("; ")}`); }
  }
  if (conflicts.length) console.error(`annotated by more than one person (pass --annotator): ${conflicts.join(", ")}`);
  if (bad || conflicts.length) process.exit(1);
  writeFileSync(out, JSON.stringify(merged, null, 1));
  console.log(`${Object.keys(merged).length} clips merged`);
} else if (cmd === "agree") {
  const [x, y] = a.map(read), med = (v) => (v.length ? [...v].sort((p, q) => p - q)[v.length >> 1] : null);
  for (const id of Object.keys(x).filter((k) => y[k])) {
    const g = agreement(x[id], y[id]);
    console.log(`${id}\tcount ${g.countA}/${g.countB}\tmatched ${g.matched}\tsame kind ${g.kindAgree}\tmedian |diff| ms start ${med(g.startDiffMs)} peak ${med(g.peakDiffMs)} end ${med(g.endDiffMs)}`);
  }
} else {
  console.error("usage: pack.mjs manifest|merge|agree ...");
  process.exit(2);
}
