// Sprint 2 Days 2-3, step 1 (30 Dec 2026): offline study of identity signals that need NO extra model.
// Sprint 1 (bench/identity/signal-study.ts) showed frame-to-frame changes cannot reveal a takeover. This study measures
// signals over longer spans, relative to where the patient started:
//   anchor  distance of the torso centre from the patient's start position (median of the first 1 s of measured
//           frames after a (re)start), in torso lengths (shoulder-centre to hip-centre, aspect-corrected)
//   size    |torso length / start torso length - 1|
//   drift   horizontal torso movement over the last 1 s, in torso lengths
//   vis     mean visibility of shoulders, hips, knees, ankles (the model's own confidence)
// It compares other-person frames that reached measurement in the identity composites (truth by construction) with
// every measured frame of the single-person real clips (development data, SPLITS.md). Exploratory: no tuning; it only
// shows whether a signal separates the two at all. A start-anchor resets after a gap of more than 500 ms (the app
// re-places the patient after a gap).
//   node bench/sprint-2/anchor-study.ts <poses dir> <map.tsv> <composite set dir>...
// <map.tsv> must be the Sprint 1 baseline list (baselines/sprint-1-471ffd50/ref/map-all.tsv), whose split column marks
// the 8 locked held-out clips; the script refuses a list without them.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { unpackDiagFrame } from "../../lib/motion-experimental/src/replay.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";
import { SubjectContinuity } from "../../artifacts/web/src/lib/subject-continuity.ts";
import { PoseIntegrity } from "../../artifacts/web/src/lib/pose-integrity.ts";
import { scoreSelection, type SourceFrame } from "../src/subject-score.ts";

export type Sig = { anchor: number; size: number; drift: number; vis: number };
const KEY = [11, 12, 23, 24, 25, 26, 27, 28];
const centre = (f: PoseFrame) => {
  const i = f.image, a = f.aspect ?? 1;
  const sx = ((i[11]!.x + i[12]!.x) / 2) * a, sy = (i[11]!.y + i[12]!.y) / 2, hx = ((i[23]!.x + i[24]!.x) / 2) * a, hy = (i[23]!.y + i[24]!.y) / 2;
  return { x: (sx + hx) / 2, y: (sy + hy) / 2, len: Math.hypot(sx - hx, sy - hy) };
};
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s[s.length >> 1] ?? NaN; };

export class AnchorSignals {
  private start: { x: number; y: number; len: number } | null = null;
  private warm: { t: number; x: number; y: number; len: number }[] = [];
  private hist: { t: number; x: number }[] = [];
  private lastT = -Infinity;
  next(f: PoseFrame): Sig | null {
    if (f.t - this.lastT > 500) { this.start = null; this.warm = []; this.hist = []; }
    this.lastT = f.t;
    const c = centre(f);
    if (!this.start) {
      this.warm.push({ t: f.t, ...c });
      if (f.t - this.warm[0]!.t >= 1000) this.start = { x: median(this.warm.map((w) => w.x)), y: median(this.warm.map((w) => w.y)), len: median(this.warm.map((w) => w.len)) };
      return null; // no signal during the first second
    }
    this.hist.push({ t: f.t, x: c.x });
    while (this.hist.length && f.t - this.hist[0]!.t > 1000) this.hist.shift();
    const L = this.start.len || 1e-6;
    const vis = KEY.reduce((s, k) => s + (f.image[k]!.visibility ?? 1), 0) / KEY.length;
    return { anchor: Math.hypot(c.x - this.start.x, c.y - this.start.y) / L, size: Math.abs(c.len / L - 1), drift: Math.abs(c.x - this.hist[0]!.x) / L, vis };
  }
}

if (!process.env.NO_MAIN) {
  const [poses, mapPath, ...sets] = process.argv.slice(2);
  const single: (Sig & { ex: string })[] = [];
  if (!readFileSync(mapPath!, "utf8").includes("\theldout")) throw new Error("map has no held-out split: use the Sprint 1 baseline list");
  for (const line of readFileSync(mapPath!, "utf8").split("\n").map((l) => l.replace(/\r$/, "")).filter(Boolean)) {
    const [id, ex, split] = line.split("\t");
    if (!id || !ex || ex === "-" || split === "heldout" || id === "dr-squat-2" || id === "dr-squat-3") continue; // held-out never used
    const p = join(poses!, `${id}.pf.json.gz`); if (!existsSync(p)) continue;
    const frames = (JSON.parse(gunzipSync(readFileSync(p)).toString()) as { frames: number[][] }).frames;
    const sc = new SubjectContinuity({ multiple: "withhold" }), integ = new PoseIntegrity(), sig = new AnchorSignals();
    for (const a of frames) {
      if (a.length <= 1) { sc.select([]); continue; }
      const f = sc.select([unpackDiagFrame(a)]); if (!f) continue;
      const s = sig.next(integ.apply(f)); if (s) single.push({ ...s, ex });
    }
  }
  const wrong: (Sig & { scen: string })[] = [], patient: Sig[] = [];
  const firstWrong: { scen: string; framesToCatch: Record<string, number | null> }[] = [];
  for (const dir of sets) for (const fn of readdirSync(dir).filter((x) => x.endsWith(".adaptive.json.gz")).sort()) {
    const doc = JSON.parse(gunzipSync(readFileSync(join(dir, fn))).toString()) as { scenario: string; k: number; one: number[][][]; truth: SourceFrame[] };
    if (doc.scenario === "substitution") continue;
    const sc = new SubjectContinuity({ multiple: "withhold" }), integ = new PoseIntegrity(), sig = new AnchorSignals();
    let run: Sig[] | null = null;
    for (let k = 0; k < doc.k; k++) {
      const sel = sc.select(doc.one[k]!.map((a) => unpackDiagFrame(a)));
      if (!sel) { run = null; continue; }
      const f = integ.apply(sel); const s = sig.next(f);
      const c = centre(f);
      const { who } = scoreSelection(doc.truth[k]!, [c.x / (f.aspect ?? 1), c.y], f.aspect ?? 1);
      if (!s) continue;
      if (who === "other" || who === "absent") { wrong.push({ ...s, scen: doc.scenario }); (run ??= []).push(s); }
      else { if (run) firstWrong.push({ scen: doc.scenario, framesToCatch: {} as Record<string, number | null>, ...{ run } } as never); run = null; if (who === "patient") patient.push(s); }
    }
    if (run) firstWrong.push({ scen: doc.scenario, run } as never);
  }
  const q = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]!; };
  console.log(`single-person measured frames (65-clip development set, held-out excluded): ${single.length}; other-person measured frames in composites (no substitution): ${wrong.length}; patient frames in composites: ${patient.length}; other-person runs: ${firstWrong.length}`);
  for (const k of ["anchor", "size", "drift"] as const) {
    for (const p of [0.99, 0.995, 0.999, 1]) {
      const level = p === 1 ? Math.max(...single.map((s) => s[k])) : q(single.map((s) => s[k]), p);
      const w = wrong.filter((s) => s[k] > level).length, pt = patient.filter((s) => s[k] > level).length;
      const runs = (firstWrong as unknown as { run: Sig[] }[]).filter((r) => r.run.some((s) => s[k] > level)).length;
      console.log(`${k.padEnd(6)} level = single-person ${p === 1 ? "max" : `${p * 100}th pct`} ${level.toFixed(3)}: other-person frames above ${w}/${wrong.length} | runs touched ${runs}/${firstWrong.length} | composite patient frames above ${pt}/${patient.length}`);
    }
  }
  for (const p of [0.01, 0.005, 0.001]) {
    const level = q(single.map((s) => s.vis), p);
    console.log(`vis    level = single-person ${p * 100}th pct (low) ${level.toFixed(3)}: other-person frames below ${wrong.filter((s) => s.vis < level).length}/${wrong.length} | composite patient frames below ${patient.filter((s) => s.vis < level).length}/${patient.length}`);
  }
  // By exercise: where single-person values are largest (which exercises would be interrupted by an anchor rule).
  const exs = [...new Set(single.map((s) => s.ex))].sort();
  console.log("single-person anchor by exercise: " + exs.map((e) => { const v = single.filter((s) => s.ex === e).map((s) => s.anchor); return `${e} p99 ${q(v, 0.99).toFixed(2)} max ${Math.max(...v).toFixed(2)}`; }).join("; "));
  console.log("other-person anchor by scenario: " + [...new Set(wrong.map((w) => w.scen))].sort().map((sn) => { const v = wrong.filter((w) => w.scen === sn).map((w) => w.anchor); return `${sn} n=${v.length} median ${median(v).toFixed(2)} max ${Math.max(...v).toFixed(2)}`; }).join("; "));
}
