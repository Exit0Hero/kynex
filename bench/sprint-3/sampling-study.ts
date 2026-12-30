/**
 * Sprint 3, recording-rate benchmark (criteria bench/results/2026-12-30-sprint3-sampling/CRITERIA.md, frozen first).
 * Compares the existing 10 per second joint-position recording (artifacts/web/src/lib/track.ts, fixed grid) with 15, 20
 * and 30 per second, in grid and native-timestamp modes, against every processed frame. SIMULATED (synthetic, with
 * ground truth) and RECORDED VIDEO (65 private clips, reference = full-rate pipeline). Host numbers are not phone numbers;
 * battery is pending a physical test.
 *   node bench/sprint-3/sampling-study.ts [<poses dir> <map.tsv>] > out.md
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { unpackDiagFrame } from "../../lib/motion-experimental/src/replay.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";
import { runPipeline, type PipelineOutput } from "../src/pipeline.ts";
import { generate, PERTURBATIONS, type ScenarioSpec, type Speed } from "../src/synthetic.ts";

/** The recorder's 19 joints (TRACK_JOINTS in artifacts/web/src/lib/track.ts, MediaPipe indices). */
const JOINTS = [0, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32];
const EXTREMITIES = new Set([15, 16, 27, 28]);
const RATES = [10, 15, 20, 30];
const MODES = ["grid", "native"] as const;
type Mode = (typeof MODES)[number];

interface Sample { claimed: number; actual: number; fill: boolean; idx: number }

/** Today's TrackRecorder (grid) or the native variant: which processed frames are kept and at what stored time. */
function sampleFrames(ts: number[], rate: number, mode: Mode): Sample[] {
  const step = 1000 / rate, out: Sample[] = [];
  const t0 = ts[0]!;
  let frames = 0, nextT = 0;
  ts.forEach((t, idx) => {
    const rel = t - t0;
    if (rel + 1 < nextT) return;
    if (mode === "grid") {
      const start = frames;
      while (frames * step <= rel) frames++;
      for (let k = start; k < frames; k++) out.push({ claimed: k * step, actual: rel, fill: k < frames - 1, idx });
      nextT = frames * step;
    } else {
      out.push({ claimed: Math.round(rel), actual: rel, fill: false, idx });
      nextT = (Math.floor(rel / step) + 1) * step;
    }
  });
  return out;
}

/** Linear interpolation of stored values at reference times; NaN across a gap longer than 2 sample intervals or a NaN neighbour. */
function reconstruct(st: number[], sv: number[], refT: number[], maxGap: number): number[] {
  const out: number[] = []; let j = 0;
  for (const t of refT) {
    while (j < st.length - 2 && st[j + 1]! < t) j++;
    const a = st[j]!, b = st[j + 1];
    if (b === undefined) { out.push(Math.abs(t - a) < 1 ? sv[j]! : NaN); continue; }
    if (t < a - 1 || t > b + 1 || b - a > maxGap) { out.push(t >= a - 1 && t <= a + 1 ? sv[j]! : NaN); continue; }
    const w = b === a ? 0 : Math.min(1, Math.max(0, (t - a) / (b - a)));
    out.push(sv[j]! + w * (sv[j + 1]! - sv[j]!));
  }
  return out;
}

const q = (xs: number[], p: number) => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))]! : NaN; };
const rms = (xs: number[]) => { const v = xs.filter(Number.isFinite); return v.length ? Math.sqrt(v.reduce((a, b) => a + b * b, 0) / v.length) : NaN; };
function velocity(t: number[], v: number[]): number[] {
  return v.map((_, i) => (i === 0 || i === v.length - 1 ? NaN : (v[i + 1]! - v[i - 1]!) / ((t[i + 1]! - t[i - 1]!) / 1000)));
}

interface Acc { seqRms: number[]; peakErr: number[]; peakTruthErr: number[]; peakT: number[]; startT: number[]; sync: number[]; fill: number; samples: number; velErr: number[]; velRef: number[]; pvErr: number[]; skel: number[]; skelX: number[]; bytesPerMin: number[]; b64PerMin: number[]; gzPerMin: number[]; zeroStored: number; lowVisStored: number; stored: number }
const newAcc = (): Acc => ({ seqRms: [], peakErr: [], peakTruthErr: [], peakT: [], startT: [], sync: [], fill: 0, samples: 0, velErr: [], velRef: [], pvErr: [], skel: [], skelX: [], bytesPerMin: [], b64PerMin: [], gzPerMin: [], zeroStored: 0, lowVisStored: 0, stored: 0 });

/** One sequence: reference = every processed frame of the pipeline output. */
function study(out: PipelineOutput, rate: number, mode: Mode, acc: Acc, truth?: { t: number; v: number }[]) {
  const frames = out.frames, tr = out.trace;
  if (frames.length < 10) return;
  const t0 = frames[0]!.t, refT = frames.map((f) => f.t - t0);
  const smp = sampleFrames(frames.map((f) => f.t), rate, mode);
  const step = 1000 / rate, maxGap = 2 * step + 1;
  const st = smp.map((s) => s.claimed);
  acc.samples += smp.length; acc.fill += smp.filter((s) => s.fill).length;
  for (const s of smp) if (!s.fill) acc.sync.push(Math.abs(s.claimed - s.actual));
  // Angles (both sides), stored at 0.1 unit.
  const sides = ["l", "r"] as const;
  const recon: Record<"l" | "r", number[]> = { l: [], r: [] };
  const errs: number[] = [];
  for (const sd of sides) {
    const sv = smp.map((s) => Math.round(tr[s.idx]![sd] * 10) / 10);
    recon[sd] = reconstruct(st, sv, refT, maxGap);
    tr.forEach((x, i) => { if (Number.isFinite(x[sd]) && Number.isFinite(recon[sd][i]!)) errs.push(recon[sd][i]! - x[sd]); });
    const vr = velocity(refT, tr.map((x) => x[sd])), vs = velocity(refT, recon[sd]);
    vr.forEach((v, i) => { if (Number.isFinite(v) && Number.isFinite(vs[i]!)) { acc.velErr.push(vs[i]! - v); acc.velRef.push(v); } });
  }
  if (errs.length) acc.seqRms.push(rms(errs));
  // Per rep: peak, peak time, movement start, peak velocity.
  for (const rep of out.reps) {
    const s0 = rep.startMs - t0, s1 = rep.endMs - t0;
    const idx = refT.map((t, i) => (t >= s0 && t <= s1 ? i : -1)).filter((i) => i >= 0);
    if (idx.length < 3) continue;
    const pick = (sd: "l" | "r") => idx.filter((i) => Number.isFinite(tr[i]![sd])).length;
    const sd: "l" | "r" = rep.side === "left" ? "l" : rep.side === "right" ? "r" : pick("l") >= pick("r") ? "l" : "r";
    const ref = idx.map((i) => tr[i]![sd]), rec = idx.map((i) => recon[sd][i]!);
    const ext = (vals: number[]) => {
      const base = vals.find(Number.isFinite); if (base === undefined) return null;
      let k = -1, best = -1;
      vals.forEach((v, i) => { if (Number.isFinite(v) && Math.abs(v - base) > best) { best = Math.abs(v - base); k = i; } });
      const startK = vals.findIndex((v) => Number.isFinite(v) && Math.abs(v - base) >= 0.2 * best);
      return { peak: vals[k]!, peakT: refT[idx[k]!]!, startT: refT[idx[Math.max(0, startK)]!]! };
    };
    const a = ext(ref), b = ext(rec);
    if (!a || !b) continue;
    acc.peakErr.push(Math.abs(b.peak - a.peak)); acc.peakT.push(Math.abs(b.peakT - a.peakT)); acc.startT.push(Math.abs(b.startT - a.startT));
    // Ground truth (synthetic): the generator's exact metric over the same window, its extreme from the same start value.
    const tw = truth?.filter((x) => x.t >= rep.startMs && x.t <= rep.endMs).map((x) => x.v);
    if (tw && tw.length > 2) { const base = tw[0]!; const tp = tw.reduce((m, v) => (Math.abs(v - base) > Math.abs(m - base) ? v : m), base); acc.peakTruthErr.push(Math.abs(b.peak - tp)); }
    const vr = velocity(idx.map((i) => refT[i]!), ref), vs = velocity(idx.map((i) => refT[i]!), rec);
    const pr = Math.max(...vr.filter(Number.isFinite).map(Math.abs)), ps = Math.max(...vs.filter(Number.isFinite).map(Math.abs));
    if (Number.isFinite(pr) && Number.isFinite(ps) && pr > 1) acc.pvErr.push(Math.abs(ps - pr) / pr * 100);
  }
  // Skeleton: int16 mm, interpolated to every frame.
  const durMin = (refT.at(-1)! - refT[0]!) / 60000 || 1 / 60000;
  const buf = new DataView(new ArrayBuffer(smp.length * JOINTS.length * 6 + (mode === "native" ? smp.length * 4 : 0)));
  let o = 0;
  for (const s of smp) {
    const f = frames[s.idx]!;
    for (const j of JOINTS) {
      const p = f.world[j];
      acc.stored++;
      if (!p) acc.zeroStored++; else if ((p.visibility ?? 1) < 0.5) acc.lowVisStored++;
      for (const c of ["x", "y", "z"] as const) { buf.setInt16(o, Math.max(-32000, Math.min(32000, Math.round((p?.[c] ?? 0) * 1000))), true); o += 2; }
    }
    if (mode === "native") { buf.setUint32(o, Math.round(s.claimed), true); o += 4; }
  }
  const bytes = new Uint8Array(buf.buffer);
  acc.bytesPerMin.push(bytes.length / durMin); acc.b64PerMin.push(Math.ceil(bytes.length / 3) * 4 / durMin); acc.gzPerMin.push(gzipSync(bytes).length / durMin);
  for (const j of JOINTS) {
    const comp = (c: "x" | "y" | "z") => reconstruct(st, smp.map((s) => Math.round((frames[s.idx]!.world[j]?.[c] ?? 0) * 1000)), refT, maxGap);
    const X = comp("x"), Y = comp("y"), Z = comp("z");
    frames.forEach((f, i) => {
      const p = f.world[j]; if (!p || !Number.isFinite(X[i]!)) return;
      const d = Math.hypot(X[i]! - p.x * 1000, Y[i]! - p.y * 1000, Z[i]! - p.z * 1000);
      acc.skel.push(d); if (EXTREMITIES.has(j)) acc.skelX.push(d);
    });
  }
}

/** Host cost of recording: today's grid loop vs native, per camera frame (microseconds), and encode per minute. */
function hostCost(frames: PoseFrame[], rate: number, mode: Mode) {
  const step = 1000 / rate; const reps = 30; const t = performance.now();
  for (let r = 0; r < reps; r++) {
    const values: number[] = []; let n = 0, nextT = 0; const t0 = frames[0]!.t;
    for (const f of frames) {
      const rel = f.t - t0; if (rel + 1 < nextT) continue;
      const push = () => { for (const j of JOINTS) { const p = f.world[j]; values.push(Math.round((p?.x ?? 0) * 1000), Math.round((p?.y ?? 0) * 1000), Math.round((p?.z ?? 0) * 1000)); } };
      if (mode === "grid") { while (n * step <= rel) { push(); n++; } nextT = n * step; } else { push(); values.push(Math.round(rel)); nextT = (Math.floor(rel / step) + 1) * step; }
    }
  }
  const perFrameUs = ((performance.now() - t) / reps / frames.length) * 1000;
  return perFrameUs;
}

const fmt = (x: number, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : "n/a");
function row(name: string, rate: number, mode: Mode, a: Acc, us: number) {
  const relVel = rms(a.velErr) / rms(a.velRef) * 100;
  return { name, rate, mode, m1: q(a.seqRms, 0.95), m2med: q(a.peakErr, 0.5), m2: q(a.peakErr, 0.95), m2truth: q(a.peakTruthErr, 0.95), m3p: q(a.peakT, 0.95), m3s: q(a.startT, 0.95), m4: q(a.sync, 0.95), m4max: a.sync.reduce((m, x) => (x > m ? x : m), 0), fill: (100 * a.fill) / Math.max(1, a.samples), m5: relVel, m5pv: q(a.pvErr, 0.5), m6: us, kb: q(a.bytesPerMin, 0.5) / 1024, kb64: q(a.b64PerMin, 0.5) / 1024, kbgz: q(a.gzPerMin, 0.5) / 1024, m9: q(a.skel, 0.95), m9x: q(a.skelX, 0.95), zero: (100 * a.zeroStored) / Math.max(1, a.stored), lowVis: (100 * a.lowVisStored) / Math.max(1, a.stored), reps: a.peakErr.length };
}
type Row = ReturnType<typeof row>;
const HEAD = "| Data | Rate | Timing | M1 angle RMS p95 (deg) | M2 peak err median / p95 (deg) | M3 peak / start time p95 (ms) | M4 sync p95 / max (ms), fill % | M5 velocity RMS err %, peak vel err median % | M6 host us/frame | M8 KB/min raw / base64 / gzip | M9 skeleton p95 all / wrists-ankles (mm) | M10 stored 0 mm % (low-visibility stored as seen %) | reps |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|";
const line = (r: Row) => `| ${r.name} | ${r.rate} | ${r.mode} | ${fmt(r.m1, 2)} | ${fmt(r.m2med, 2)} / ${fmt(r.m2, 2)} | ${fmt(r.m3p, 0)} / ${fmt(r.m3s, 0)} | ${fmt(r.m4, 1)} / ${fmt(r.m4max, 1)}, ${fmt(r.fill, 1)} | ${fmt(r.m5, 1)}, ${fmt(r.m5pv, 1)} | ${fmt(r.m6, 2)} | ${fmt(r.kb, 1)} / ${fmt(r.kb64, 1)} / ${fmt(r.kbgz, 1)} | ${fmt(r.m9, 1)} / ${fmt(r.m9x, 1)} | ${fmt(r.zero, 2)} (${fmt(r.lowVis, 1)}) | ${r.reps} |`;

const rows: Row[] = [];
function runGroup(name: string, outs: { out: PipelineOutput; truth?: { t: number; v: number }[] }[]) {
  for (const rate of RATES) for (const mode of MODES) {
    const acc = newAcc(); let us = 0, n = 0;
    for (const { out, truth } of outs) { study(out, rate, mode, acc, truth); if (n < 5 && out.frames.length > 50) { us += hostCost(out.frames, rate, mode); n++; } }
    const r = row(name, rate, mode, acc, n ? us / n : NaN); rows.push(r); console.error(line(r));
  }
}

// SIMULATED
const EXS: ScenarioSpec["exercise"][] = ["squat", "shoulder-abduction", "marching"];
const PERTS = ["clean", "noise", "irregular", "combined"].filter((p) => p in PERTURBATIONS);
for (const [split, seeds] of [["synthetic dev", [101, 120]], ["synthetic validation", [501, 520]]] as const)
  for (const fps of [30, 15])
    for (const speed of ["slow", "normal", "fast"] as Speed[]) {
      const outs: { out: PipelineOutput; truth?: { t: number; v: number }[] }[] = [];
      for (const exercise of EXS) for (const perturb of PERTS) for (let seed = seeds[0]; seed <= seeds[1]; seed++) {
        const seq = generate({ exercise, fps, speed, seed, reps: 4, perturb: PERTURBATIONS[perturb] });
        const out = runPipeline(exercise, seq.frames, { filter: new PoseSmoother({ keepUnsmoothed: true }), peakRefinement: true });
        outs.push({ out, truth: seq.labels.truth });
      }
      runGroup(`${split}, ${fps} fps, ${speed}`, outs);
    }

// RECORDED VIDEO
const [dir, mapPath] = process.argv.slice(2);
if (dir && mapPath && existsSync(dir)) {
  const map = new Map(readFileSync(mapPath, "utf8").split("\n").map((l) => l.replace(/\r$/, "").split("\t")).filter((c) => c.length >= 2 && !c[0]!.startsWith("#")).map(([id, ex, split]) => [id!, { ex: ex!, split: split ?? "dev" }]));
  const groups: Record<string, { out: PipelineOutput }[]> = { "real clips, dev": [], "real clips, val+test+heldout": [] };
  const fpsSeen: number[] = [];
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".pf.json.gz")).sort()) {
    const id = f.replace(/\.pf\.json\.gz$/, ""); const m = map.get(id);
    if (!m || m.ex === "-" || m.split === "neg") continue;
    const j = JSON.parse(gunzipSync(readFileSync(join(dir, f))).toString()) as { fps: number; frames: number[][] };
    fpsSeen.push(j.fps);
    const frames = j.frames.map((a) => (a.length > 1 ? unpackDiagFrame(a) : null));
    let out: PipelineOutput;
    try { out = runPipeline(m.ex, frames, { filter: new PoseSmoother({ keepUnsmoothed: true }), placement: true, peakRefinement: true }); } catch { continue; }
    groups[m.split === "dev" ? "real clips, dev" : "real clips, val+test+heldout"]!.push({ out });
  }
  console.error(`real clips: ${Object.values(groups).map((g) => g.length).join(" + ")}; recorded fps median ${q(fpsSeen, 0.5)} (min ${Math.min(...fpsSeen)}, max ${Math.max(...fpsSeen)})`);
  for (const [k, g] of Object.entries(groups)) runGroup(`${k} (${g.length})`, g);
}

console.log(HEAD);
for (const r of rows) console.log(line(r));

// Frozen rules and decision (CRITERIA.md). Decision data: synthetic validation (30 fps; slow and normal) and real clips val+test+heldout.
const dec = rows.filter((r) => (r.name.startsWith("synthetic validation, 30 fps") && !r.name.endsWith("fast")) || r.name.startsWith("real clips, val"));
const SESSION_MIN = 30;
const verdict = (rate: number, mode: Mode, anglesFromSkeleton: boolean) => {
  const rs = dec.filter((r) => r.rate === rate && r.mode === mode);
  const fails: string[] = [];
  const all = (f: (r: Row) => boolean, name: string) => { if (!rs.every(f)) fails.push(name); };
  if (anglesFromSkeleton) {
    all((r) => r.m1 <= 1.0, "SR-1"); all((r) => r.m2 <= 1.0, "SR-2"); all((r) => r.m3p <= 50 && r.m3s <= 50, "SR-3"); all((r) => r.m5 <= 10 && r.m5pv <= 10, "SR-5");
  }
  all((r) => r.m4 <= 5 && r.m4max <= 34 && r.fill === 0, "SR-4");
  all((r) => r.m6 <= 50, "SR-6");
  const angleKb = anglesFromSkeleton ? 0 : (30 * 10 * 60) / 1024 * 4 / 3; // angle series at 30 fps, 10 bytes/frame, base64
  all((r) => ((r.kb64 + angleKb) * SESSION_MIN) / 1024 <= 5, "SR-7");
  all((r) => r.m9 <= 15 || !r.name.includes("normal"), "SK-1");
  all((r) => r.zero === 0, "SK-2");
  return fails;
};
console.log("\n## Rules on the decision data (synthetic validation 30 fps slow+normal; real clips val+test+heldout)\n");
console.log("| Rate | Timing | Angles from the skeleton stream: failed rules | Skeleton only (angles from the camera-rate angle series): failed rules |\n|---|---|---|---|");
for (const rate of RATES) for (const mode of MODES) console.log(`| ${rate} | ${mode} | ${verdict(rate, mode, true).join(", ") || "none"} | ${verdict(rate, mode, false).join(", ") || "none"} |`);
const one = RATES.flatMap((r) => MODES.map((m) => [r, m] as const)).find(([r, m]) => verdict(r, m, true).length === 0);
const two = RATES.flatMap((r) => MODES.map((m) => [r, m] as const)).find(([r, m]) => verdict(r, m, false).length === 0);
console.log(`\nDecision rule 1 (one stream): ${one ? `${one[0]} per second, ${one[1]} timing` : "no option passes"}`);
console.log(`Decision rule 2 (angle series at camera rate + skeleton): ${two ? `skeleton at ${two[0]} per second, ${two[1]} timing` : "no option passes"}`);
