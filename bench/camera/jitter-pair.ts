/**
 * Paired skeleton-jitter benchmark (25 Dec 2026; docs/camera-evidence/2026-12-25_skeleton-jitter-root-cause-criteria.md).
 *
 *   node bench/camera/jitter-pair.ts <np1 dir> <np2 dir> [ids.txt] [--per]
 *
 * The same clips extracted twice (numPoses 1 and numPoses 2, same frames, same GPU). Pipelines, all through the app's
 * drawing path (PoseIntegrity -> drawing filter -> limitDisplayTrail):
 *   shipped1  one-person landmarks, shipped DisplaySmoother   (what upstream-like one-person mode would draw)
 *   shipped2  two-person landmarks, shipped DisplaySmoother   (what the patient camera draws today)
 *   cand2     two-person landmarks, candidate drawing filter  (BodyScaleDisplaySmoother)
 * Metrics, torso lengths, no annotated ground truth:
 *   still   frame-to-frame point movement while the body is still (stillness judged on np1 raw hips: same frames for all)
 *   jerk    second difference |p(t+1) - 2p(t) + p(t-1)| while moving (steady motion cancels; shake remains)
 *   lag     ms shift against the centred 5-frame mean of the np2 raw points that minimises error (moving frames)
 *   acc     error against INDEPENDENT landmarks of the same frames: centred 5-frame mean of the np1 raw points (moving)
 *   limbCV  variation of drawn limb lengths
 */
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { unpackDiagFrame } from "../../lib/motion-experimental/src/replay.ts";
import { DisplaySmoother, BodyScaleDisplaySmoother } from "../../lib/motion-experimental/src/filters.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";
import { PoseIntegrity } from "../../artifacts/web/src/lib/pose-integrity.ts";
import { limitDisplayTrail } from "../../artifacts/web/src/lib/display-trailing.ts";

type F = PoseFrame | null;
const J = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
const LIMBS = [[23, 25], [24, 26], [25, 27], [26, 28], [11, 13], [12, 14], [13, 15], [14, 16]] as const;
const VIS = 0.5;
const load = (f: string): F[] => { const d = JSON.parse(gunzipSync(readFileSync(f)).toString()); const fps = d.fps ?? 15; return d.frames.map((a: number[], i: number) => (a.length > 1 ? { ...unpackDiagFrame(a), t: a[0] ?? (i * 1000) / fps } : null)); };
function draw(frames: F[], make: () => { apply(f: PoseFrame): PoseFrame; reset(): void }): F[] {
  const integ = new PoseIntegrity(), ds = make(); let lastT = -1e9;
  return frames.map((raw) => { if (!raw) return null; if (raw.t - lastT >= 500) ds.reset(); lastT = raw.t; const c = integ.apply(raw); return limitDisplayTrail(ds.apply(c), c, raw); });
}
const pt = (f: F, j: number) => { const p = f?.image[j]; return p && (p.visibility ?? 1) >= VIS && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1 ? p : null; };
const q = (a: number[], p: number) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))]! : NaN; };
const centred = (fr: F[]) => fr.map((_, i) => J.map((j) => { const w = [-2, -1, 0, 1, 2].map((o) => pt(fr[i + o] ?? null, j)); if (w.some((p) => !p)) return null; return { x: w.reduce((s, p) => s + p!.x, 0) / 5, y: w.reduce((s, p) => s + p!.y, 0) / 5 }; }));

const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const [dA, dB, idf] = args;
const ids = idf ? readFileSync(idf, "utf8").split(/\r?\n/).map((s) => s.trim()).filter(Boolean) : readdirSync(dA!).filter((f) => f.endsWith(".pf.json.gz")).map((f) => f.replace(".pf.json.gz", ""));
const PIPES = ["shipped1", "shipped2", "cand2"] as const;
type M = Record<string, number>;
const rows: { id: string; m: Record<string, M> }[] = [];
for (const id of ids) {
  const fa = `${dA}/${id}.pf.json.gz`, fb = `${dB}/${id}.pf.json.gz`; if (!existsSync(fa) || !existsSync(fb)) continue;
  const ra = load(fa), rb = load(fb), n = Math.min(ra.length, rb.length);
  const torso = (f: F) => (f && pt(f, 11) && pt(f, 12) && pt(f, 23) && pt(f, 24) ? Math.hypot((f.image[11]!.x + f.image[12]!.x - f.image[23]!.x - f.image[24]!.x) / 2, (f.image[11]!.y + f.image[12]!.y - f.image[23]!.y - f.image[24]!.y) / 2) : NaN);
  const T = q(ra.slice(0, n).map(torso), 0.5); if (!Number.isFinite(T) || T < 0.03) continue;
  const hip = (f: F) => (f && pt(f, 23) && pt(f, 24) ? [(f.image[23]!.x + f.image[24]!.x) / 2, (f.image[23]!.y + f.image[24]!.y) / 2] : null);
  const still: boolean[] = []; for (let i = 0; i < n; i++) { const w = [-2, -1, 0, 1, 2].map((o) => hip(ra[i + o] ?? null)); still.push(w.every(Boolean) && Math.hypot(w[4]![0]! - w[0]![0]!, w[4]![1]! - w[0]![1]!) < 0.03 * T); }
  const refB = centred(rb), refA = centred(ra);
  const out: Record<string, F[]> = { shipped1: draw(ra, () => new DisplaySmoother()), shipped2: draw(rb, () => new DisplaySmoother()), cand2: draw(rb, () => new BodyScaleDisplaySmoother()) };
  const m: Record<string, M> = {};
  for (const k of PIPES) {
    const D = out[k]!; const sS: number[] = [], mJ: number[] = [], acc: number[] = [], lim: number[][] = LIMBS.map(() => []);
    for (let i = 1; i < n - 1; i++) {
      const a = D[i - 1], b = D[i], c = D[i + 1]; if (!a || !b || !c || !ra[i] || !rb[i]) continue;
      J.forEach((j, jj) => { const p0 = pt(a, j), p1 = pt(b, j), p2 = pt(c, j); if (!p0 || !p1) return;
        if (still[i]) sS.push(Math.hypot(p1.x - p0.x, p1.y - p0.y) / T);
        else { if (p2) mJ.push(Math.hypot(p2.x - 2 * p1.x + p0.x, p2.y - 2 * p1.y + p0.y) / T); const r = refA[i]![jj]; if (r) acc.push(Math.hypot(p1.x - r.x, p1.y - r.y) / T); } });
      LIMBS.forEach(([u, v], kk) => { const pu = pt(b, u), pv = pt(b, v); if (pu && pv) lim[kk]!.push(Math.hypot(pu.x - pv.x, pu.y - pv.y) / T); });
    }
    // lag: shift s (ms) that minimises mean error between output(t) and the np2 raw centred mean at (t - s), moving frames
    let best = 0, bestE = Infinity;
    for (let s = 0; s <= 200; s += 5) {
      let e = 0, c = 0;
      for (let i = 3; i < n - 3; i++) { if (still[i] || !D[i] || !rb[i]) continue; const t = rb[i]!.t - s; let k2 = i; while (k2 > 0 && rb[k2] && rb[k2]!.t > t) k2--; const r0 = refB[k2], r1 = refB[k2 + 1]; const f0 = rb[k2], f1 = rb[k2 + 1]; if (!r0 || !r1 || !f0 || !f1 || f1.t === f0.t) continue; const w = (t - f0.t) / (f1.t - f0.t);
        J.forEach((j, jj) => { const p = pt(D[i]!, j), a0 = r0[jj], a1 = r1[jj]; if (!p || !a0 || !a1) return; e += Math.hypot(p.x - (a0.x + w * (a1.x - a0.x)), p.y - (a0.y + w * (a1.y - a0.y))); c++; }); }
      if (c && e / c < bestE) { bestE = e / c; best = s; }
    }
    const cv = lim.filter((l) => l.length > 10).map((l) => { const mu = l.reduce((s, x) => s + x, 0) / l.length; return Math.sqrt(l.reduce((s, x) => s + (x - mu) ** 2, 0) / l.length) / mu; });
    m[k] = { still: q(sS, 0.5), still95: q(sS, 0.95), jerk: q(mJ, 0.5), jerk95: q(mJ, 0.95), accMed: q(acc, 0.5), acc95: q(acc, 0.95), lag: best, limbCV: q(cv, 0.5) };
  }
  rows.push({ id, m });
}
const K = ["still", "still95", "jerk", "jerk95", "accMed", "acc95", "limbCV"];
if (process.argv.includes("--per")) for (const r of rows) console.log(r.id.padEnd(24), K.map((k) => `${k} ${(r.m.shipped2![k]! / r.m.shipped1![k]!).toFixed(2)}/${(r.m.cand2![k]! / r.m.shipped2![k]!).toFixed(2)}`).join(" "), `lag ${r.m.shipped2!.lag}->${r.m.cand2!.lag}`);
console.log(`clips ${rows.length}. Median per-clip ratio (lower = steadier / more accurate); medians of the raw values in brackets`);
const ratio = (x: string, y: string, k: string) => q(rows.map((r) => r.m[x]![k]! / r.m[y]![k]!).filter(Number.isFinite), 0.5).toFixed(3);
console.log("measure   two-person/one-person (shipped)   candidate/shipped (two-person)   candidate(two)/shipped(one)");
for (const k of K) console.log(k.padEnd(9), ratio("shipped2", "shipped1", k).padStart(10), `[${q(rows.map((r) => r.m.shipped2![k]!), 0.5).toFixed(4)} vs ${q(rows.map((r) => r.m.shipped1![k]!), 0.5).toFixed(4)}]`.padEnd(22), ratio("cand2", "shipped2", k).padStart(10), `[${q(rows.map((r) => r.m.cand2![k]!), 0.5).toFixed(4)}]`.padEnd(12), ratio("cand2", "shipped1", k).padStart(10));
const dl = rows.map((r) => r.m.cand2!.lag - r.m.shipped2!.lag);
console.log(`lag ms    shipped one ${q(rows.map((r) => r.m.shipped1!.lag), 0.5)}  shipped two ${q(rows.map((r) => r.m.shipped2!.lag), 0.5)}  candidate two ${q(rows.map((r) => r.m.cand2!.lag), 0.5)};  candidate - shipped: median +${q(dl, 0.5)} p90 +${q(dl, 0.9)}`);
