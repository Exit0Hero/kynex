// DEVELOPMENT ONLY: replays extracted landmarks (extract-batch.mjs output) through the patient app's engine with the
// patient defaults (PoseSmoother keeping unsmoothed landmarks + ExerciseTracker with placement, framing and rep peak
// refinement, as ExerciseRun builds it) and writes a per-video and per-exercise report. Optional reference labels
// (independent annotations, never the engine's own output) give count error per video.
//
//   node bench/camera/eval-videos.ts <dir with *.pf.json.gz> <map.tsv> <out.md> [labels.tsv]
// map.tsv: "<id>\t<exercise id>\t<split>\t<kind>" (kind: demo | patient | public). labels.tsv: "<id>\t<reps>\t<note>".
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { ExerciseTracker, framingFor, type TrackerEvent } from "../../lib/motion-experimental/src/tracker.ts";
import { getExercise } from "../../lib/motion-experimental/src/exercises/index.ts";
import { hiddenLandmarks } from "../../lib/motion-experimental/src/geometry.ts";
import { unpackDiagFrame } from "../../lib/motion-experimental/src/replay.ts";

const [dir, mapPath, outPath, labelsPath] = process.argv.slice(2);
if (!dir || !mapPath || !outPath) { console.error("usage: eval-videos.ts <dir> <map.tsv> <out.md> [labels.tsv]"); process.exit(2); }
const tsv = (p: string) => readFileSync(p, "utf8").split("\n").map((l) => l.replace(/\r$/, "")).filter((l) => l && !l.startsWith("#")).map((l) => l.split("\t"));
const map = new Map(tsv(mapPath).map(([id, ex, split, kind]) => [id!, { ex: ex!, split: split ?? "dev", kind: kind ?? "demo" }]));
const labels = new Map(labelsPath && existsSync(labelsPath) ? tsv(labelsPath).map(([id, n, note]) => [id!, { reps: Number(n), note: note ?? "" }]) : []);

export interface VideoRow {
  id: string; exercise: string; split: string; kind: string; seconds: number; frames: number; personPct: number; requiredPct: number;
  full: number; partial: number; uncertain: number; label: number | null; countErr: number | null;
  faults: Record<string, number>; faultEvents: number; framingEvents: number; detectMed: number | null; detectP95: number | null; multiPerson: number;
}
const rows: VideoRow[] = [];
for (const f of readdirSync(dir).filter((x) => x.endsWith(".pf.json.gz")).sort()) {
  const id = f.replace(/\.pf\.json\.gz$/, "");
  const m = map.get(id);
  if (!m || m.ex === "-") continue;
  const def = getExercise(m.ex);
  if (!def) { console.error(`${id}: unknown exercise ${m.ex}`); continue; }
  const j = JSON.parse(gunzipSync(readFileSync(join(dir, f))).toString()) as { fps: number; frames: number[][]; meta?: Record<string, unknown> };
  const sm = new PoseSmoother({ keepUnsmoothed: true } as never);
  const tr = new ExerciseTracker(def, { placement: true, framing: framingFor(def), peakRefinement: true } as never);
  const events: TrackerEvent[] = [];
  let person = 0, required = 0;
  const need = [...new Set(def.required("left").concat(def.required("right")))];
  for (const a of j.frames) {
    if (a.length <= 1) { tr.miss(); continue; }
    person++;
    const fr = sm.apply(unpackDiagFrame(a));
    const seen = def.laterality === "bilateral" ? !hiddenLandmarks(fr, need, 0.5).length : !hiddenLandmarks(fr, def.required("left"), 0.5).length || !hiddenLandmarks(fr, def.required("right"), 0.5).length;
    if (seen) required++;
    events.push(...tr.update(fr));
  }
  const res = tr.finish() as unknown as { reps: { full: boolean }[]; uncertain?: unknown[] };
  const faults: Record<string, number> = {};
  for (const e of events) if (e.type === "fault") faults[e.fault.id] = (faults[e.fault.id] ?? 0) + 1;
  const full = res.reps.filter((r) => r.full).length;
  const lab = labels.get(id)?.reps ?? null;
  const meta = j.meta ?? {};
  rows.push({
    id, exercise: m.ex, split: m.split, kind: m.kind, seconds: Math.round(j.frames.length / j.fps), frames: j.frames.length,
    personPct: Math.round((100 * person) / Math.max(1, j.frames.length)), requiredPct: Math.round((100 * required) / Math.max(1, j.frames.length)),
    full, partial: res.reps.length - full, uncertain: res.uncertain?.length ?? 0, label: lab, countErr: lab === null ? null : full - lab,
    faults, faultEvents: events.filter((e) => e.type === "fault").length, framingEvents: events.filter((e) => e.type === "framing").length,
    detectMed: (meta.detectMsMedian as number) ?? null, detectP95: (meta.detectMsP95 as number) ?? null, multiPerson: (meta.multiPerson as number) ?? 0,
  });
}
const md = [
  "| video | exercise | split | kind | s | person % | required joints % | full | partial | uncertain | label | count err | correction events (by rule) | framing events | detect ms med / p95 | frames with 2+ people |",
  "|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|",
  ...rows.map((r) => `| ${r.id} | ${r.exercise} | ${r.split} | ${r.kind} | ${r.seconds} | ${r.personPct} | ${r.requiredPct} | ${r.full} | ${r.partial} | ${r.uncertain} | ${r.label ?? "–"} | ${r.countErr ?? "–"} | ${Object.entries(r.faults).map(([k, v]) => `${k} ${v}`).join(", ") || "0"} | ${r.framingEvents} | ${r.detectMed ?? "–"} / ${r.detectP95 ?? "–"} | ${r.multiPerson} |`),
];
const lab = rows.filter((r) => r.label !== null);
if (lab.length) {
  const exact = lab.filter((r) => r.countErr === 0).length, abs = lab.reduce((s, r) => s + Math.abs(r.countErr!), 0), labReps = lab.reduce((s, r) => s + r.label!, 0);
  const exactAny = lab.filter((r) => r.full + r.partial === r.label).length, absAny = lab.reduce((s, r) => s + Math.abs(r.full + r.partial - r.label!), 0);
  md.push("", `Labelled videos: ${lab.length} (${labReps} labelled reps). Full reps only: exact ${exact}/${lab.length}, total |count error| ${abs}. Full + partial (every recorded attempt): exact ${exactAny}/${lab.length}, total |error| ${absAny}.`);
}
writeFileSync(outPath, md.join("\n") + "\n");
writeFileSync(outPath.replace(/\.md$/, ".json"), JSON.stringify(rows, null, 1));
console.log(md.join("\n"));
