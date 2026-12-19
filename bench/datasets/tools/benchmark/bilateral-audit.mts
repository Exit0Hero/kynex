// Independent validation Stage 3: when does a bilateral mean(left, right) metric silently become one-sided?
// On processed (M2) frames where the tracker's required-joint gate passes (no required joint hidden at the tracker's 0.2
// floor, mean visibility >= 0.5): count frames with exactly one side null, and frames where a required joint is below
// RELIABLE_VISIBILITY 0.5 but still enters the mean. usage: tsx bilateral-audit.mts <multiviewDir> <phoneRetestDir> <replayDiag.json.gz>
import { readdirSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
const REPO = process.env.KYNEX_REPO ?? "D:/dev/kynex-wt/reacq", E = `${REPO}/lib/motion-experimental/src`;
const { SubjectContinuity } = await import(`file:///${REPO}/artifacts/web/src/lib/subject-continuity.ts`);
const { PoseIntegrity } = await import(`file:///${REPO}/artifacts/web/src/lib/pose-integrity.ts`);
const { unpackDiagFrame } = await import(`file:///${E}/replay.ts`);
const { PoseSmoother } = await import(`file:///${E}/filters.ts`);
const { hiddenLandmarks, visibility } = await import(`file:///${E}/geometry.ts`);
const { getExercise } = await import(`file:///${E}/exercises/index.ts`);
const [MV, PH, RP] = process.argv.slice(2) as [string, string, string];
const def = getExercise("squat");
function audit(name: string, cands: unknown[][], selectSubject = true) {
  const sc = new SubjectContinuity({ multiple: "continuity" }), ig = new PoseIntegrity(), sm = new PoseSmoother();
  let gated = 0, oneSide = 0, lowVis = 0;
  for (const c of cands) {
    const s = selectSubject ? sc.select(c as never) : c[0]; if (!s) continue; const g = ig.apply(s as never); if (!g) continue; const f = sm.apply(g);
    const req = def.required("left");
    if (hiddenLandmarks(f, req).length || visibility(f, req) < 0.5) continue; gated++;
    const l = def.metric.perSide!(f, "left"), r = def.metric.perSide!(f, "right");
    if ((l === null) !== (r === null)) oneSide++;
    if (req.some((i: number) => (f.image[i]?.visibility ?? 0) < 0.5)) lowVis++;
  }
  console.log(`${name}: gated frames ${gated}, one-side-only ${oneSide}, gated with a required joint < 0.5 visibility ${lowVis} (${(100 * lowVis / Math.max(1, gated)).toFixed(1)}%)`);
}
for (const f of readdirSync(MV).filter((f) => /squat.*\.gz$/.test(f)).sort()) audit(f.slice(0, 30), JSON.parse(gunzipSync(readFileSync(`${MV}/${f}`)).toString()).frames.map((ps: number[][]) => ps.map((p) => unpackDiagFrame(p))));
for (const n of [1, 3]) { const f = readdirSync(PH).find((x) => x.endsWith(`run${n}.json`))!; audit(`phone retest run${n}`, JSON.parse(readFileSync(`${PH}/${f}`, "utf8")).run.frames.filter((x: { pf?: number[] }) => x.pf).map((x: { pf: number[] }) => [unpackDiagFrame(x.pf)])); }
for (const [i, r] of (JSON.parse(gunzipSync(readFileSync(RP)).toString()).runs as { frames: { pf?: number[] }[] }[]).entries()) audit(`288-replay run${i}`, r.frames.filter((x) => x.pf).map((x) => [unpackDiagFrame(x.pf!)]), false);
