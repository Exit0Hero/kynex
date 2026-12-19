// Independent validation Stage 1 (docs/camera-evidence/2026-12-14_independent-validation-criteria.md):
// knee angle by four methods (M1 raw-3D, M2 processed-3D, M3 flip-3D, M4 aspect-corrected 2D), near/far leg, by view.
// No independent reference: disagreement is NOT accuracy.
// usage: tsx knee-methods.mts <multiviewDir> <phoneDir> <flipFiltersTs> <out.json>
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
const REPO = process.env.KYNEX_REPO ?? "D:/dev/kynex-wt/reacq", E = `${REPO}/lib/motion-experimental/src`;
const { SubjectContinuity } = await import(`file:///${REPO}/artifacts/web/src/lib/subject-continuity.ts`);
const { PoseIntegrity } = await import(`file:///${REPO}/artifacts/web/src/lib/pose-integrity.ts`);
const { unpackDiagFrame } = await import(`file:///${E}/replay.ts`);
const { PoseSmoother } = await import(`file:///${E}/filters.ts`);
const { bodyTurn } = await import(`file:///${E}/geometry.ts`);
const [MV, PH, FLIP, OUT] = process.argv.slice(2) as [string, string, string, string];
const { PoseSmoother: FlipSmoother } = await import(`file:///${FLIP}`);
type P = { x: number; y: number; z: number; visibility: number };
type F = { t: number; aspect: number; image: P[]; world: P[] };
const LEGS = { L: [23, 25, 27], R: [24, 26, 28] } as const;
const M = ["M1", "M2", "M3", "M4"] as const;
const ang = (u: number[], v: number[]) => { const n = Math.hypot(...u) * Math.hypot(...v); if (!(n > 1e-9)) return NaN; let c = 0; for (let i = 0; i < u.length; i++) c += u[i]! * v[i]!; return (Math.acos(Math.max(-1, Math.min(1, c / n))) * 180) / Math.PI; };
const vis = (f: F, ids: readonly number[]) => ids.every((k) => f.image[k]!.visibility >= 0.5);
const a3 = (f: F | null, [h, k, a]: readonly number[], gate: F) => { if (!f || !vis(gate, [h!, k!, a!])) return NaN; const w = f.world; return ang([w[h!]!.x - w[k!]!.x, w[h!]!.y - w[k!]!.y, w[h!]!.z - w[k!]!.z], [w[a!]!.x - w[k!]!.x, w[a!]!.y - w[k!]!.y, w[a!]!.z - w[k!]!.z]); };
const a2 = (f: F, [h, k, a]: readonly number[]) => { if (!vis(f, [h!, k!, a!])) return NaN; const i = f.image, s = f.aspect; return ang([(i[h!]!.x - i[k!]!.x) * s, i[h!]!.y - i[k!]!.y], [(i[a!]!.x - i[k!]!.x) * s, i[a!]!.y - i[k!]!.y]); };
const q = (v: number[], p: number) => { const s = v.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))]! : NaN; };

type Series = { t: number[]; near: Record<string, number[]>; far: Record<string, number[]>; turn: number[] };
function series(cands: F[][]): Series {
  const sc = new SubjectContinuity({ multiple: "continuity" }), i2 = new PoseIntegrity(), i3 = new PoseIntegrity(), s2 = new PoseSmoother(), s3 = new FlipSmoother();
  const S: Series = { t: [], near: { M1: [], M2: [], M3: [], M4: [] }, far: { M1: [], M2: [], M3: [], M4: [] }, turn: [] };
  for (const c of cands) {
    const sel = sc.select(c) as F | null; if (!sel) continue;
    const g2 = i2.apply(sel), g3 = i3.apply(sel);
    const m2 = g2 ? (s2.apply(g2) as F) : null, m3 = g3 ? (s3.apply(g3) as F) : null;
    const zl = (sel.image[23]!.z + sel.image[25]!.z + sel.image[27]!.z) / 3, zr = (sel.image[24]!.z + sel.image[26]!.z + sel.image[28]!.z) / 3;
    const [n, fa] = zl <= zr ? [LEGS.L, LEGS.R] : [LEGS.R, LEGS.L];
    S.t.push(sel.t); S.turn.push(bodyTurn(sel as never) ?? NaN);
    for (const [leg, ids] of [["near", n], ["far", fa]] as const) {
      S[leg].M1!.push(a3(sel, ids, sel)); S[leg].M2!.push(a3(m2, ids, sel)); S[leg].M3!.push(a3(m3, ids, sel)); S[leg].M4!.push(a2(sel, ids));
    }
  }
  return S;
}
function metrics(S: Series) {
  const out: Record<string, unknown> = {}; const N = S.t.length;
  for (const leg of ["near", "far"] as const) {
    const m1 = S[leg].M1!, p90 = q(m1, 0.9);
    // S4 bottoms on M1: local minima >= 20 deg below p90, >= 900 ms apart
    const bottoms: number[] = [];
    for (let i = 2; i < N - 2; i++) { const v = m1[i]!; if (!Number.isFinite(v) || v > p90 - 20) continue; let lo = true; for (let j = i - 4; j <= i + 4; j++) if (j !== i && j >= 0 && j < N && Number.isFinite(m1[j]!) && m1[j]! < v) lo = false; if (!lo) continue; if (bottoms.length && S.t[i]! - S.t[bottoms.at(-1)!]! < 900) { if (v < m1[bottoms.at(-1)!]!) bottoms[bottoms.length - 1] = i; continue; } bottoms.push(i); }
    for (const m of M) {
      const x = S[leg][m]!, av = x.filter(Number.isFinite).length / Math.max(1, N);
      let gap = 0, g0: number | null = null; for (let i = 0; i < N; i++) { if (Number.isFinite(x[i]!)) { if (g0 !== null) gap = Math.max(gap, S.t[i]! - g0); g0 = null; } else g0 ??= S.t[i - 1] ?? S.t[i]!; }
      const d = x.map((v, i) => v - m1[i]!).filter(Number.isFinite);
      const peaks = bottoms.map((b) => { let best = -1; for (let j = 0; j < N; j++) { if (Math.abs(S.t[j]! - S.t[b]!) > 500 || !Number.isFinite(x[j]!)) continue; if (best < 0 || x[j]! < x[best]!) best = j; } return best < 0 ? null : { dt: S.t[best]! - S.t[b]!, dv: x[best]! - m1[b]! }; });
      const hit = peaks.filter((p): p is { dt: number; dv: number } => !!p);
      // S5 drift: p90 per 10 s window, slope deg/min
      const w: [number, number][] = []; const t0 = S.t[0] ?? 0;
      for (let s = 0; ; s++) { const idx = S.t.map((t, i) => (t - t0 >= s * 10000 && t - t0 < (s + 1) * 10000 ? i : -1)).filter((i) => i >= 0); if (!idx.length) break; const v = q(idx.map((i) => x[i]!), 0.9); if (Number.isFinite(v)) w.push([s * 10 / 60, v]); }
      let slope = NaN; if (w.length >= 3) { const mx = w.reduce((a, b) => a + b[0], 0) / w.length, my = w.reduce((a, b) => a + b[1], 0) / w.length; slope = w.reduce((a, b) => a + (b[0] - mx) * (b[1] - my), 0) / w.reduce((a, b) => a + (b[0] - mx) ** 2, 0); }
      out[`${leg}.${m}`] = { avail: av, gapS: gap / 1000, absMed: q(d.map(Math.abs), 0.5), absP90: q(d.map(Math.abs), 0.9), signed: d.length ? d.reduce((a, b) => a + b) / d.length : NaN,
        range: q(x, 0.95) - q(x, 0.05), bottoms: bottoms.length, peakMissed: peaks.length - hit.length, peakDtMs: q(hit.map((p) => Math.abs(p.dt)), 0.5), peakDv: hit.length ? hit.reduce((a, b) => a + b.dv, 0) / hit.length : NaN, driftDegPerMin: slope };
    }
  }
  return out;
}
const res: { id: string; view: string; m: Record<string, unknown> }[] = [];
for (const f of readdirSync(MV).filter((f) => /squat.*\.mpf\.json\.gz$/.test(f)).sort()) {
  const d = JSON.parse(gunzipSync(readFileSync(`${MV}/${f}`)).toString()) as { frames: number[][][] };
  res.push({ id: f.replace(".mpf.json.gz", ""), view: /_(front|side|diagonal)\./.exec(f)![1]!, m: metrics(series(d.frames.map((ps) => ps.map((p) => unpackDiagFrame(p) as F)))) });
}
for (const [n, ex] of [[1, "squat"], [3, "forward-lunge"]] as const) {
  const f = readdirSync(PH).find((x) => x.endsWith(`run${n}.json`))!;
  const fr = (JSON.parse(readFileSync(`${PH}/${f}`, "utf8")).run.frames as { pf?: number[] }[]).filter((x) => x.pf).map((x) => [unpackDiagFrame(x.pf!) as F]);
  const S = series(fr), turn = q(S.turn, 0.5), view = turn < 30 ? "front" : turn > 60 ? "side" : "diagonal";
  res.push({ id: `phone-${ex}`, view: `phone-${view} (turn ${turn.toFixed(0)})`, m: metrics(S) });
}
writeFileSync(OUT, JSON.stringify({ format: "kynex-knee-methods/1", note: "no independent reference; disagreement is not accuracy", results: res }, null, 1));
// compact table: group by view (multiview) / id (phone)
const g: Record<string, typeof res> = {};
for (const r of res) (g[r.id.startsWith("phone") ? `${r.id} ${r.view}` : `squat/${r.view}`] ??= []).push(r);
const avg = (rs: typeof res, k: string, f: string) => { const v = rs.map((r) => (r.m[k] as Record<string, number>)[f]!).filter(Number.isFinite); return v.length ? v.reduce((a, b) => a + b) / v.length : NaN; };
console.log("group | leg | method | avail | |d|med/p90 vs M1 | signed | range | bottoms (missed) | peak dt ms / dv deg | drift deg/min");
for (const [k, rs] of Object.entries(g)) for (const leg of ["near", "far"]) for (const m of M) {
  const K = `${leg}.${m}`, f = (x: number, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : "-");
  console.log([k, leg, m, f(avg(rs, K, "avail"), 2), `${f(avg(rs, K, "absMed"))}/${f(avg(rs, K, "absP90"))}`, f(avg(rs, K, "signed")), f(avg(rs, K, "range")), `${f(avg(rs, K, "bottoms"), 1)} (${f(avg(rs, K, "peakMissed"), 1)})`, `${f(avg(rs, K, "peakDtMs"), 0)} / ${f(avg(rs, K, "peakDv"))}`, f(avg(rs, K, "driftDegPerMin"))].join(" | "));
}
