// Independent validation R1-R5: score methods M1-M4 and the engine against a blinded human annotation.
// The annotated 2D knee angle is an image-plane reference; it approximates true knee flexion only in sagittal (side) views.
// usage: tsx score-annotations.mts <annotation.json> <cache.mpf.json.gz> <flipFiltersTs> [exerciseId=squat]
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
const REPO = process.env.KYNEX_REPO ?? "D:/dev/kynex-wt/reacq", E = `${REPO}/lib/motion-experimental/src`;
const { SubjectContinuity } = await import(`file:///${REPO}/artifacts/web/src/lib/subject-continuity.ts`);
const { PoseIntegrity } = await import(`file:///${REPO}/artifacts/web/src/lib/pose-integrity.ts`);
const { unpackDiagFrame } = await import(`file:///${E}/replay.ts`);
const { PoseSmoother } = await import(`file:///${E}/filters.ts`);
const { getExercise } = await import(`file:///${E}/exercises/index.ts`);
const { ExerciseTracker, framingFor } = await import(`file:///${E}/tracker.ts`);
const { START_FOOT_ROOM } = await import(`file:///${E}/framing.ts`);
const [ANN, CACHE, FLIP, EX = "squat"] = process.argv.slice(2) as [string, string, string, string?];
const { PoseSmoother: FlipSmoother } = await import(`file:///${FLIP}`);
type P = { x: number; y: number; z: number; visibility: number };
type F = { t: number; aspect: number; image: P[]; world: P[] };
type AP = { x: number; y: number; r: number } | null;
const ann = JSON.parse(readFileSync(ANN, "utf8")) as { videoWidth: number; videoHeight: number; frames: { t: number; repeat: boolean; points: Record<string, AP> }[]; reps: { start: number; bottom?: number; end?: number }[] };
const asp = ann.videoWidth / ann.videoHeight;
const ang = (u: number[], v: number[]) => { const n = Math.hypot(...u) * Math.hypot(...v); if (!(n > 1e-9)) return NaN; let c = 0; for (let i = 0; i < u.length; i++) c += u[i]! * v[i]!; return (Math.acos(Math.max(-1, Math.min(1, c / n))) * 180) / Math.PI; };
const annAngle = (pts: Record<string, AP>, s: "left" | "right") => { const h = pts[`${s}Hip`], k = pts[`${s}Knee`], a = pts[`${s}Ankle`]; if (!h || !k || !a) return NaN; return ang([(h.x - k.x) * asp, h.y - k.y], [(a.x - k.x) * asp, a.y - k.y]); };
const IDS = { left: [23, 25, 27], right: [24, 26, 28] } as const;
const vis = (f: F, ids: readonly number[]) => ids.every((k) => f.image[k]!.visibility >= 0.5);
const a3 = (f: F | null, ids: readonly number[], gate: F) => { if (!f || !vis(gate, ids)) return NaN; const w = f.world, [h, k, a] = ids as [number, number, number]; return ang([w[h]!.x - w[k]!.x, w[h]!.y - w[k]!.y, w[h]!.z - w[k]!.z], [w[a]!.x - w[k]!.x, w[a]!.y - w[k]!.y, w[a]!.z - w[k]!.z]); };
const a2 = (f: F, ids: readonly number[]) => { if (!vis(f, ids)) return NaN; const i = f.image, s = f.aspect, [h, k, a] = ids as [number, number, number]; return ang([(i[h]!.x - i[k]!.x) * s, i[h]!.y - i[k]!.y], [(i[a]!.x - i[k]!.x) * s, i[a]!.y - i[k]!.y]); };

// method series, same chain as Stage 1, plus the engine on M2
const cache = JSON.parse(gunzipSync(readFileSync(CACHE)).toString()) as { frames: number[][][] };
const sc = new SubjectContinuity({ multiple: "continuity" }), i2 = new PoseIntegrity(), i3 = new PoseIntegrity(), s2 = new PoseSmoother(), s3 = new FlipSmoother();
const def = getExercise(EX), tr = new ExerciseTracker(def, { placement: true, framing: framingFor(def), startFootRoom: START_FOOT_ROOM });
const rows: { t: number; m: Record<string, Record<string, number>> }[] = [];
for (const ps of cache.frames) {
  const sel = sc.select(ps.map((p) => unpackDiagFrame(p)) as never) as F | null; if (!sel) continue;
  const g2 = i2.apply(sel as never) as F | null, g3 = i3.apply(sel as never) as F | null;
  const m2 = g2 ? (s2.apply(g2) as F) : null, m3 = g3 ? (s3.apply(g3) as F) : null;
  if (m2) tr.update(m2 as never);
  const m: Record<string, Record<string, number>> = {};
  for (const s of ["left", "right"] as const) m[s] = { M1: a3(sel, IDS[s], sel), M2: a3(m2, IDS[s], sel), M3: a3(m3, IDS[s], sel), M4: a2(sel, IDS[s]) };
  rows.push({ t: sel.t, m });
}
const engine = tr.finish() as { reps: { startMs: number; endMs: number; full: boolean }[] };
const near = (tMs: number) => { let b = -1; for (let i = 0; i < rows.length; i++) if (Math.abs(rows[i]!.t - tMs) <= 34 && (b < 0 || Math.abs(rows[i]!.t - tMs) < Math.abs(rows[b]!.t - tMs))) b = i; return b < 0 ? null : rows[b]!; };
const stats = (d: number[]) => d.length ? { n: d.length, mae: d.reduce((a, b) => a + Math.abs(b), 0) / d.length, bias: d.reduce((a, b) => a + b, 0) / d.length } : { n: 0, mae: NaN, bias: NaN };
const first = ann.frames.filter((f) => !f.repeat);

// R1 + R4
const R1: Record<string, unknown> = {};
for (const M of ["M1", "M2", "M3", "M4"]) for (const s of ["left", "right"] as const) {
  const d: number[] = []; let refN = 0, avail = 0;
  for (const f of first) { const ref = annAngle(f.points, s); if (!Number.isFinite(ref)) continue; refN++; const r = near(f.t * 1000); const v = r?.m[s]![M]; if (v !== undefined && Number.isFinite(v)) { avail++; d.push(v - ref); } }
  R1[`${M}.${s}`] = { ...stats(d), availability: refN ? avail / refN : NaN };
}
// R2: bottom angle (min of left/right mean where both defined, else the defined side) at annotated bottoms
const R2: Record<string, unknown> = {};
for (const M of ["M1", "M2", "M3", "M4"]) {
  const dv: number[] = [], dt: number[] = [];
  for (const rep of ann.reps.filter((r) => r.bottom !== undefined && r.end !== undefined)) {
    const inRep = rows.filter((r) => r.t >= rep.start * 1000 && r.t <= rep.end! * 1000);
    const val = (r: (typeof rows)[number]) => { const v = [r.m.left![M]!, r.m.right![M]!].filter(Number.isFinite); return v.length ? v.reduce((a, b) => a + b) / v.length : NaN; };
    const best = inRep.filter((r) => Number.isFinite(val(r))).sort((a, b) => val(a) - val(b))[0];
    const annF = first.filter((f) => f.t >= rep.start && f.t <= rep.end!).map((f) => ({ t: f.t, v: [annAngle(f.points, "left"), annAngle(f.points, "right")].filter(Number.isFinite) })).filter((x) => x.v.length).map((x) => ({ t: x.t, v: x.v.reduce((a, b) => a + b) / x.v.length }));
    const annMin = annF.sort((a, b) => a.v - b.v)[0];
    if (best && annMin) dv.push(val(best) - annMin.v);
    if (best) dt.push(best.t - rep.bottom! * 1000);
  }
  R2[M] = { bottomAngle: stats(dv), bottomTimingMs: stats(dt) };
}
// R3: engine reps vs annotated reps (a match = engine rep whose interval overlaps an annotated rep, one-to-one)
const used = new Set<number>(); let tp = 0;
for (const a of ann.reps.filter((r) => r.end !== undefined)) { const i = engine.reps.findIndex((e, k) => !used.has(k) && e.startMs < a.end! * 1000 && e.endMs > a.start * 1000); if (i >= 0) { used.add(i); tp++; } }
const annotatedReps = ann.reps.filter((r) => r.end !== undefined).length;
const R3 = { annotatedReps, engineReps: engine.reps.length, engineFull: engine.reps.filter((r) => r.full).length, matched: tp, missed: annotatedReps - tp, falsePositives: engine.reps.length - tp, countError: engine.reps.length - annotatedReps };
// R5: repeatability (repeat frames vs their first annotation)
const pd: number[] = [], ad: number[] = [], radii: number[] = [];
for (const r of ann.frames.filter((f) => f.repeat)) {
  const o = first.find((f) => Math.abs(f.t - r.t) < 1e-6); if (!o) continue;
  for (const [k, p] of Object.entries(r.points)) { const q = o.points[k]; if (p && q) pd.push(Math.hypot((p.x - q.x) * ann.videoWidth, (p.y - q.y) * ann.videoHeight)); }
  for (const s of ["left", "right"] as const) { const x = annAngle(r.points, s), y = annAngle(o.points, s); if (Number.isFinite(x) && Number.isFinite(y)) ad.push(Math.abs(x - y)); }
}
for (const f of first) for (const p of Object.values(f.points)) if (p) radii.push(p.r * ann.videoWidth);
const med = (v: number[]) => (v.length ? [...v].sort((a, b) => a - b)[v.length >> 1]! : NaN);
const R5 = { repeatFrames: ann.frames.filter((f) => f.repeat).length, pointDiffPxMedian: med(pd), angleDiffDegMedian: med(ad), angleDiffDegMax: ad.length ? Math.max(...ad) : NaN, uncertaintyRadiusPxMedian: med(radii) };
console.log(JSON.stringify({ format: "kynex-annotation-score/1", annotation: ANN, note: "annotated 2D angle = image-plane reference; approximate 3D reference only in side views", R1, R2, R3, R5 }, null, 1));
