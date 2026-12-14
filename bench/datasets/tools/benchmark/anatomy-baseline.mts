// Phase 8 Stage 1: anatomical reliability baseline (engineering metrics, no independent ground truth).
// Inputs: cached Multi-View RGB pose files (dev subjects 1-2, 2 poses) and phone diagnostics runs (raw landmarks).
// Chain as live: SubjectContinuity -> PoseIntegrity -> PoseSmoother. Metrics at stage "model" (selected, before
// integrity) and "live" (after integrity + smoother). Image-plane and estimated-3D (world) kept separate.
// usage: tsx anatomy-baseline.mts <multiviewDir> <phoneDir> <out.json>
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
const REPO = process.env.KYNEX_REPO ?? "D:/dev/kynex-wt/reacq", E = `${REPO}/lib/motion-experimental/src`;
const { SubjectContinuity } = await import(`file:///${REPO}/artifacts/web/src/lib/subject-continuity.ts`);
const { PoseIntegrity } = await import(`file:///${REPO}/artifacts/web/src/lib/pose-integrity.ts`);
const { unpackDiagFrame } = await import(`file:///${E}/replay.ts`);
const { PoseSmoother } = await import(`file:///${E}/filters.ts`);
type P = { x: number; y: number; z: number; visibility: number };
type F = { t: number; aspect: number; image: P[]; world: P[] };
const [MV, PH, OUT] = process.argv.slice(2) as [string, string, string];
const PHONE_ORDER = ["squat", "calf-raise", "forward-lunge", "glute-bridge", "elbow-flexion", "neck-side-bend", "chin-tuck", "neck-rotation", "shoulder-flexion"];
const VIS = 0.5;
const GROUPS: Record<string, number[]> = { nose: [0], ears: [7, 8], shoulders: [11, 12], wrists: [15, 16], hips: [23, 24], knees: [25, 26], ankles: [27, 28], heels: [29, 30], toes: [31, 32] };
const BONES: Record<string, [number, number]> = { thighL: [23, 25], thighR: [24, 26], shankL: [25, 27], shankR: [26, 28], upperArmL: [11, 13], upperArmR: [12, 14], forearmL: [13, 15], forearmR: [14, 16], heelL: [27, 29], heelR: [28, 30], footL: [29, 31], footR: [30, 32] };
const PAIRS: Record<string, [number, number]> = { ankles: [27, 28], knees: [25, 26], wrists: [15, 16], toes: [31, 32] };
const JITTER: Record<string, number[]> = { foot: [27, 28, 29, 30, 31, 32], knee: [25, 26], hip: [23, 24] };
const ANG: Record<string, [number, number, number][]> = { knee: [[23, 25, 27], [24, 26, 28]], elbow: [[11, 13, 15], [12, 14, 16]] };
const q = (v: number[], p: number) => { if (!v.length) return null; const s = [...v].sort((a, b) => a - b); return r3(s[Math.min(s.length - 1, Math.floor(p * s.length))]!); };
const r3 = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 1000) / 1000);
const ok = (p: P | undefined) => !!p && p.visibility >= VIS;
const d2 = (a: P, b: P, asp: number) => Math.hypot((a.x - b.x) * asp, a.y - b.y);
const d3 = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const angle = (u: number[], v: number[]) => { const n = Math.hypot(...u) * Math.hypot(...v); if (n < 1e-9) return NaN; let c = 0; for (let i = 0; i < u.length; i++) c += u[i]! * v[i]!; return (Math.acos(Math.max(-1, Math.min(1, c / n))) * 180) / Math.PI; };
const torsoOf = (f: F) => { const im = f.image, a = f.aspect; if (![11, 12, 23, 24].every((k) => ok(im[k]))) return null; const v = Math.hypot(((im[11]!.x + im[12]!.x) / 2 - (im[23]!.x + im[24]!.x) / 2) * a, (im[11]!.y + im[12]!.y) / 2 - (im[23]!.y + im[24]!.y) / 2); return v > 0.02 ? v : null; };

class Acc {
  n = 0; vis: Record<string, number> = {}; jit: Record<string, number[]> = {}; len: Record<string, { im: number[]; w: number[] }> = {};
  disc: Record<string, number> = {}; swaps: Record<string, number> = {}; angDiff: Record<string, number[]> = {}; neck: number[] = []; neckD2: number[] = [];
  prev: F | null = null; prevNeck: number[] = []; lastLen: Record<string, { t: number; v: number }> = {}; worldWithheld = 0;
  add(f: F) {
    this.n++;
    const im = f.image, w = f.world, a = f.aspect, torso = torsoOf(f);
    for (const [g, ks] of Object.entries(GROUPS)) this.vis[g] = (this.vis[g] ?? 0) + ks.filter((k) => ok(im[k])).length / ks.length;
    const pv = this.prev, pt = pv && Math.abs(f.t - pv.t) < 250 ? pv : null;
    // estimated-3D availability: a joint is usable in world only when image-visible AND its world coordinates are finite
    const wok = (k: number) => ok(im[k]) && Number.isFinite(w[k]!.x) && Number.isFinite(w[k]!.y) && Number.isFinite(w[k]!.z);
    if (!Number.isFinite(w[23]!.x)) this.worldWithheld++;
    if (torso) {
      for (const [b, [i, j]] of Object.entries(BONES)) {
        const L = (this.len[b] ??= { im: [], w: [] });
        if (ok(im[i]) && ok(im[j])) L.im.push(d2(im[i]!, im[j]!, a) / torso);
        if (!wok(i) || !wok(j)) continue;
        const v = d3(w[i]!, w[j]!); L.w.push(v);
        // compare with this bone's last AVAILABLE world length within 250 ms (a withheld frame cannot hide a jump)
        const last = this.lastLen[b];
        if (last && f.t - last.t < 250) { const r = v / Math.max(1e-6, last.v); if (r > 1.43 || r < 0.7) this.disc[b] = (this.disc[b] ?? 0) + 1; }
        this.lastLen[b] = { t: f.t, v };
      }
      if (pt) {
        for (const [g, ks] of Object.entries(JITTER)) for (const k of ks) if (ok(im[k]) && ok(pt.image[k])) (this.jit[g] ??= []).push(d2(im[k]!, pt.image[k]!, a) / torso);
        for (const [g, [l, r]] of Object.entries(PAIRS)) if ([l, r].every((k) => ok(im[k]) && ok(pt.image[k]))) {
          const sep = d2(pt.image[l]!, pt.image[r]!, a) / torso; if (sep < 0.15) continue;
          const same = d2(im[l]!, pt.image[l]!, a) + d2(im[r]!, pt.image[r]!, a), cross = d2(im[l]!, pt.image[r]!, a) + d2(im[r]!, pt.image[l]!, a);
          if (cross < 0.5 * same) this.swaps[g] = (this.swaps[g] ?? 0) + 1;
        }
      }
      for (const [g, tri] of Object.entries(ANG)) for (const [i, j, k] of tri) if ([i, j, k].every((x) => wok(x))) {
        const ai = angle([(im[i]!.x - im[j]!.x) * a, im[i]!.y - im[j]!.y], [(im[k]!.x - im[j]!.x) * a, im[k]!.y - im[j]!.y]);
        const aw = angle([w[i]!.x - w[j]!.x, w[i]!.y - w[j]!.y, w[i]!.z - w[j]!.z], [w[k]!.x - w[j]!.x, w[k]!.y - w[j]!.y, w[k]!.z - w[j]!.z]);
        if (Number.isFinite(ai) && Number.isFinite(aw)) (this.angDiff[g] ??= []).push(Math.abs(ai - aw));
      }
      // cervical proxy (image plane): nose lateral offset from shoulder midpoint, in shoulder widths
      if (ok(im[0]) && ok(im[11]) && ok(im[12])) { const sw = d2(im[11]!, im[12]!, a); if (sw > 0.02) { const v = (((im[0]!.x - (im[11]!.x + im[12]!.x) / 2) * a) / sw); this.neck.push(v); if (pt && this.prevNeck.length >= 2) this.neckD2.push(Math.abs(v - 2 * this.prevNeck.at(-1)! + this.prevNeck.at(-2)!)); this.prevNeck.push(v); } }
    }
    this.prev = f;
  }
  out(fps: number) {
    const min = this.n / fps / 60 || 1e-9, cv = (v: number[]) => { if (v.length < 15) return null; const m = v.reduce((x, y) => x + y) / v.length; return r3(Math.sqrt(v.reduce((x, y) => x + (y - m) ** 2, 0) / v.length) / m); };
    return {
      frames: this.n, worldWithheldShare: r3(this.worldWithheld / Math.max(1, this.n)),
      availability: Object.fromEntries(Object.entries(this.vis).map(([g, s]) => [g, r3(s / Math.max(1, this.n))])),
      jitterTorso: Object.fromEntries(Object.entries(this.jit).map(([g, v]) => [g, { p50: q(v, 0.5), p90: q(v, 0.9) }])),
      lengthCV: Object.fromEntries(Object.entries(this.len).map(([b, L]) => [b, { image: cv(L.im), world: cv(L.w) }])),
      lengthJumpsPerMin: Object.fromEntries(Object.entries(this.disc).map(([b, c]) => [b, r3(c / min)])),
      swapsPerMin: Object.fromEntries(Object.entries(this.swaps).map(([g, c]) => [g, r3(c / min)])),
      angle2d3dAbsDiff: Object.fromEntries(Object.entries(this.angDiff).map(([g, v]) => [g, { p50: q(v, 0.5), p90: q(v, 0.9), n: v.length }])),
      cervical: this.neck.length ? { range: r3(q(this.neck, 0.95)! - q(this.neck, 0.05)!), d2p50: q(this.neckD2, 0.5), d2p90: q(this.neckD2, 0.9), n: this.neck.length } : null,
    };
  }
}

const PRIMARY: Record<string, [number, number, number]> = { squat: [23, 25, 27], "forward-lunge": [23, 25, 27], "glute-bridge": [11, 23, 25], bicep_curl: [11, 13, 15], "elbow-flexion": [11, 13, 15], shoulder: [23, 11, 13], "shoulder-flexion": [23, 11, 13] };
const wAng = (f: F, [i, j, k]: [number, number, number]) => { const w = f.world; if (![i, j, k].every((x) => ok(w[x]) && ok(f.image[x]) && Number.isFinite(w[x]!.x))) return NaN; return angle([w[i]!.x - w[j]!.x, w[i]!.y - w[j]!.y, w[i]!.z - w[j]!.z], [w[k]!.x - w[j]!.x, w[k]!.y - w[j]!.y, w[k]!.z - w[j]!.z]); };
function peakLag(a: number[], b: number[]) {
  const fin = (v: number[]) => v.filter(Number.isFinite), ra = fin(a), rb = fin(b);
  if (ra.length < 30 || rb.length < 30) return null;
  const rng = (v: number[]) => q(v, 0.95)! - q(v, 0.05)!;
  let best = 0, bestC = -Infinity;
  for (let L = -5; L <= 5; L++) { let c = 0, n = 0; for (let i = 0; i < a.length; i++) { const j = i + L; if (j < 0 || j >= b.length || !Number.isFinite(a[i]!) || !Number.isFinite(b[j]!)) continue; c += -Math.abs(a[i]! - b[j]!); n++; } if (n && c / n > bestC) { bestC = c / n; best = L; } }
  return { rangeModel: r3(rng(ra)), rangeLive: r3(rng(rb)), lagFrames: best, maxModel: q(ra, 0.98), maxLive: q(rb, 0.98), minModel: q(ra, 0.02), minLive: q(rb, 0.02) };
}
function runSeq(id: string, meta: Record<string, unknown>, fps: number, frames: F[][]) {
  const FD = process.env.FLIP_DEG;
  const sc = new SubjectContinuity({ multiple: "continuity" }), integ = new PoseIntegrity(), sm = new PoseSmoother(FD !== undefined ? ({ worldFlipDeg: +FD } as never) : {});
  const model = new Acc(), live = new Acc(); let tracked = 0, csum = 0, t0 = performance.now(), smMs = 0;
  const prim = PRIMARY[meta.exercise as string], aModel: number[] = [], aLive: number[] = [];
  for (const cands of frames) {
    const sel = sc.select(cands) as F | null; if (!sel) continue; tracked++;
    model.add(sel);
    if (prim) aModel.push(wAng(sel, prim));
    const CH = process.env.CHAIN ?? "both";
    const f = CH === "smooth" ? sel : integ.apply(sel); if (!f) continue;
    const ts = performance.now(); const s = (CH === "integ" ? f : sm.apply(f)) as F | null; smMs += performance.now() - ts;
    if (s) { live.add(s); for (const p of s.image) csum = (csum * 31 + Math.round(p.x * 1e6) + 7 * Math.round(p.y * 1e6) + 13 * Math.round(p.visibility * 1e3)) % 1e12; }
    if (prim) aLive.push(s ? wAng(s, prim) : NaN);
  }
  void t0;
  return { id, ...meta, fps, frames: frames.length, tracked, worldResets: (sm as unknown as { worldResets?: number }).worldResets ?? 0, worldHeld: (sm as unknown as { worldHeld?: number }).worldHeld ?? 0, imageChecksum: csum, smoothMsPerFrame: r3(smMs / Math.max(1, tracked)), primaryAngle: prim ? peakLag(aModel, aLive) : null, model: model.out(fps), live: live.out(fps) };
}

const results: unknown[] = [];
for (const file of readdirSync(MV).filter((f) => f.endsWith(".mpf.json.gz")).sort()) {
  const m = /subject_(\d+)_([a-z_]+?)_(good|bad)_(front|side|diagonal)/.exec(file)!;
  const d = JSON.parse(gunzipSync(readFileSync(`${MV}/${file}`)).toString()) as { fps: number; frames: number[][][] };
  results.push(runSeq(file.replace(".mpf.json.gz", ""), { source: "multiview", subject: +m[1]!, exercise: m[2], label: m[3], view: m[4] }, d.fps, d.frames.map((ps) => ps.map((p) => unpackDiagFrame(p) as F))));
}
for (const file of readdirSync(PH).filter((f) => /^session-.*run\d+\.json$/.test(f))) {
  const n = +/run(\d+)/.exec(file)![1]!, run = JSON.parse(readFileSync(`${PH}/${file}`, "utf8")).run as { frames: { pf?: number[] }[] };
  const fr = run.frames.filter((x) => x.pf).map((x) => [unpackDiagFrame(x.pf!) as F]);
  const span = fr.length > 1 ? (fr.at(-1)![0]!.t - fr[0]![0]!.t) / 1000 : 1;
  results.push(runSeq(`phone-retest-run${n}`, { source: "phone-2026-12-12-retest", exercise: PHONE_ORDER[n - 1], view: "phone" }, fr.length / span, fr));
}
writeFileSync(OUT, JSON.stringify({ format: "kynex-anatomy-baseline/1", note: "engineering metrics; no independent anatomical ground truth", visFloor: VIS, results }, null, 1));
console.log(`${results.length} sequences -> ${OUT}`);
