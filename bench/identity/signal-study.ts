// Identity safety research, step 1 (29 Dec 2026, docs/camera-evidence/2026-12-29_identity-safety-research-plan.md).
// Offline signal study, no app change. For three per-frame signals on the pose the patient chain accepts:
//   jump   torso-centre movement between consecutive accepted frames (picture widths)
//   scale  relative change of torso height between consecutive accepted frames
//   bones  largest relative change of a bone-length ratio (thigh/shin, upper arm/forearm, shoulder/hip width; world
//          landmarks) against the session's first 2 s median
// compares the value AT the moment the accepted pose switches from the patient to someone else (composites, truth by
// construction) with the largest values seen in single-person real clips. A signal is useful only if they don't overlap.
//   node bench/identity/signal-study.ts <poses dir> <map.tsv> <composite set dir>...
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { unpackDiagFrame } from "../../lib/motion-experimental/src/replay.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";
import { SubjectContinuity } from "../../artifacts/web/src/lib/subject-continuity.ts";
import { PoseIntegrity } from "../../artifacts/web/src/lib/pose-integrity.ts";
import { scoreSelection, type SourceFrame } from "../src/subject-score.ts";

type Sig = { jump: number; scale: number; bones: number };
const torso = (f: PoseFrame) => { const i = f.image; return { x: (i[11]!.x + i[12]!.x + i[23]!.x + i[24]!.x) / 4, y: (i[11]!.y + i[12]!.y + i[23]!.y + i[24]!.y) / 4, h: Math.abs((i[23]!.y + i[24]!.y - i[11]!.y - i[12]!.y) / 2) }; };
const d = (f: PoseFrame, a: number, b: number) => Math.hypot(f.world[a]!.x - f.world[b]!.x, f.world[a]!.y - f.world[b]!.y, f.world[a]!.z - f.world[b]!.z);
const ratios = (f: PoseFrame) => [d(f, 23, 25) / d(f, 25, 27), d(f, 24, 26) / d(f, 26, 28), d(f, 11, 13) / d(f, 13, 15), d(f, 12, 14) / d(f, 14, 16), d(f, 11, 12) / d(f, 23, 24)];
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s[s.length >> 1] ?? NaN; };

class Signals {
  private prev: ReturnType<typeof torso> | null = null;
  private base: number[][] = []; private ref: number[] | null = null; private t0: number | null = null;
  /** A frame with no accepted pose: the next frame starts fresh (the app re-places the person after a gap). */
  gap(): void { this.prev = null; }
  next(f: PoseFrame): Sig {
    const tc = torso(f), r = ratios(f);
    this.t0 ??= f.t;
    if (!this.ref) { if (f.t - this.t0 < 2000) this.base.push(r); else this.ref = r.map((_, i) => median(this.base.map((b) => b[i]!))); }
    const s: Sig = {
      jump: this.prev ? Math.hypot((tc.x - this.prev.x) * (f.aspect ?? 1), tc.y - this.prev.y) : 0,
      scale: this.prev && this.prev.h > 0 ? Math.abs(tc.h - this.prev.h) / this.prev.h : 0,
      bones: this.ref ? Math.max(...r.map((v, i) => Math.abs(v - this.ref![i]!) / this.ref![i]!).filter(Number.isFinite)) : 0,
    };
    this.prev = tc;
    return s;
  }
}

const [poses, mapPath, ...sets] = process.argv.slice(2);
// Single-person real clips: per clip the maximum of each signal (after the 2 s baseline), patient chain = guard + integrity.
const single: Sig[] = [];
const all: Sig[] = [];
for (const line of readFileSync(mapPath!, "utf8").split("\n").map((l) => l.replace(/\r$/, "")).filter(Boolean)) {
  const [id, ex] = line.split("\t");
  if (!id || ex === "-" || id === "dr-squat-2" || id === "dr-squat-3") continue;
  const p = join(poses!, `${id}.pf.json.gz`); if (!existsSync(p)) continue;
  const frames = (JSON.parse(gunzipSync(readFileSync(p)).toString()) as { frames: number[][] }).frames;
  const sc = new SubjectContinuity({ multiple: "withhold" }), integ = new PoseIntegrity(), sig = new Signals();
  const m: Sig = { jump: 0, scale: 0, bones: 0 };
  for (const a of frames) {
    if (a.length <= 1) { sc.select([]); sig.gap(); continue; }
    const f = sc.select([unpackDiagFrame(a)]); if (!f) { sig.gap(); continue; }
    const s = sig.next(integ.apply(f)); all.push(s);
    for (const k of ["jump", "scale", "bones"] as const) m[k] = Math.max(m[k], s[k]);
  }
  single.push(m);
}
// Composites: value at each patient -> other switch of the accepted pose (and the max within the next 5 frames).
const takeovers: (Sig & { where: string })[] = [];
for (const dir of sets) for (const f of readdirSync(dir).filter((x) => x.endsWith(".adaptive.json.gz")).sort()) {
  const doc = JSON.parse(gunzipSync(readFileSync(join(dir, f))).toString()) as { scenario: string; k: number; one: number[][][]; truth: SourceFrame[] };
  const sc = new SubjectContinuity({ multiple: "withhold" }), integ = new PoseIntegrity(), sig = new Signals();
  let prevWho: string | null = null, afterGap = false; let pending: (Sig & { where: string; left: number }) | null = null;
  for (let k = 0; k < doc.k; k++) {
    const sel = sc.select(doc.one[k]!.map((a) => unpackDiagFrame(a)));
    if (!sel) { sig.gap(); afterGap = true; continue; }
    const s = sig.next(integ.apply(sel));
    const { who } = scoreSelection(doc.truth[k]!, [torso(sel).x, torso(sel).y], sel.aspect ?? 1);
    if (pending) { for (const key of ["jump", "scale", "bones"] as const) pending[key] = Math.max(pending[key], s[key]); if (--pending.left === 0) { takeovers.push(pending); pending = null; } }
    if (prevWho !== "other" && who === "other" && doc.scenario !== "substitution") pending = { ...s, where: `${dir.split(/[\\/]/).pop()} ${doc.scenario} k=${k}${afterGap ? " (after a gap: the app re-places)" : ""}`, left: 5 };
    if (who !== "unknown") prevWho = who;
    afterGap = false;
  }
}
const q = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]!; };
console.log(`single-person clips: ${single.length}; accepted frames: ${all.length}; takeovers found in composites: ${takeovers.length}`);
for (const k of ["jump", "scale", "bones"] as const) {
  const smax = Math.max(...single.map((s) => s[k])), sP999 = q(all.map((s) => s[k]), 0.999);
  const tv = takeovers.map((t) => t[k]);
  const caught = tv.filter((v) => v > smax).length;
  console.log(`${k.padEnd(5)} single-person: largest ${smax.toFixed(3)}, 99.9th pct of frames ${sP999.toFixed(3)} | takeovers (max over 5 frames): min ${Math.min(...tv).toFixed(3)} median ${median(tv).toFixed(3)} | takeovers above the single-person largest: ${caught}/${tv.length}`);
}
for (const t of takeovers) console.log(`  ${t.where}: jump ${t.jump.toFixed(3)} scale ${t.scale.toFixed(3)} bones ${t.bones.toFixed(3)}`);
// Overlap of the bone-ratio signal: share of single-person frames, and of single-person clips, above each takeover level.
for (const level of [0.15, 0.2, 0.25, 0.3]) {
  const fr = all.filter((s) => s.bones > level).length / all.length, cl = single.filter((s) => s.bones > level).length;
  const tk = takeovers.filter((t) => t.bones > level).length;
  console.log(`bones > ${level}: takeovers caught ${tk}/${takeovers.length} | single-person frames above ${(100 * fr).toFixed(1)}% | single-person clips with any frame above ${cl}/${single.length}`);
}
