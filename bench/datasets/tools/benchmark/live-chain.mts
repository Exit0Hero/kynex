// Replays cached multi-pose observations (bench/camera/extract-live.mjs, kynex-multi-pf/1) through the LIVE experimental
// camera chain, in pose.ts order: SubjectContinuity(continuity) -> PoseIntegrity -> [LimbSwapGuard] -> [JointJumpGuard]
// -> PoseSmoother -> ExerciseTracker (with the re-acquisition flag). Configurations (identical input):
//   A accepted (both guards off) | B LimbSwapGuard only | C JointJumpGuard (non-adaptive) only | D both
// LimbSwapGuard is wired exactly as live: groups ["arms","legs"] only for non-bilateral exercises (else no-op).
// Engineering metrics only. Nothing here is anatomical accuracy (no independent positions exist for this dataset).
//   tsx live-chain.mts <dir with *.mpf.json.gz> <out.json>
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
const REPO = process.env.KYNEX_REPO ?? "D:/dev/kynex-wt/integrated", E = `${REPO}/lib/motion-experimental/src`;
const { SubjectContinuity } = await import(`file:///${REPO}/artifacts/web/src/lib/subject-continuity.ts`);
const { PoseIntegrity } = await import(`file:///${REPO}/artifacts/web/src/lib/pose-integrity.ts`);
const { unpackDiagFrame } = await import(`file:///${E}/replay.ts`);
const { getExercise } = await import(`file:///${E}/exercises/index.ts`);
const { PoseSmoother } = await import(`file:///${E}/filters.ts`);
const { ExerciseTracker, framingFor } = await import(`file:///${E}/tracker.ts`);
const { START_FOOT_ROOM } = await import(`file:///${E}/framing.ts`);
const { LimbSwapGuard } = await import(`file:///${E}/limb-swap.ts`);
const { JointJumpGuard } = await import(`file:///${E}/joint-jump.ts`);

const [DIR, OUT] = process.argv.slice(2) as [string, string];
const KYNEX: Record<string, string | null> = { squat: "squat", bicep_curl: "elbow-flexion", shoulder: null }; // shoulder (press) has no compatible Kynex definition
const ANGLES: Record<string, [number, number, number][]> = { squat: [[23, 25, 27], [24, 26, 28]], bicep_curl: [[11, 13, 15], [12, 14, 16]], shoulder: [[23, 11, 13], [24, 12, 14]] };
const BONES: Record<string, [number, number]> = { thighL: [23, 25], thighR: [24, 26], shankL: [25, 27], shankR: [26, 28], upperArmL: [11, 13], upperArmR: [12, 14], forearmL: [13, 15], forearmR: [14, 16] };
const KEY = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
type P = { x: number; y: number; z: number; visibility: number };
const ang = (a: P, b: P, c: P) => { const u = [a.x - b.x, a.y - b.y, a.z - b.z], v = [c.x - b.x, c.y - b.y, c.z - b.z]; const n = Math.hypot(...u) * Math.hypot(...v); return n < 1e-9 ? NaN : (Math.acos(Math.max(-1, Math.min(1, (u[0]! * v[0]! + u[1]! * v[1]! + u[2]! * v[2]!) / n))) * 180) / Math.PI; };
const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const pct = (v: number[], q: number) => { if (!v.length) return null; const s = [...v].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]!; };
const r3 = (x: number | null) => (x === null || !Number.isFinite(x) ? null : Math.round(x * 1000) / 1000);

function run(file: string, cfg: "A" | "B" | "C" | "D") {
  const name = file.replace(".mpf.json.gz", ""), m = /subject_(\d+)_([a-z_]+?)_(good|bad)_(front|side|diagonal)/.exec(name)!;
  const [subject, ex, label, view] = [Number(m[1]), m[2]!, m[3]!, m[4]!];
  const data = JSON.parse(gunzipSync(readFileSync(`${DIR}/${file}`)).toString()) as { fps: number; frames: number[][][] };
  const def = KYNEX[ex] ? getExercise(KYNEX[ex]!) : null;
  const subject_ = new SubjectContinuity({ multiple: "continuity" }), integrity = new PoseIntegrity(), sm = new PoseSmoother();
  const swap = (cfg === "B" || cfg === "D") && def && def.laterality !== "bilateral" ? new LimbSwapGuard({ groups: ["arms", "legs"] }) : null;
  const jump = cfg === "C" || cfg === "D" ? new JointJumpGuard({ adaptive: false }) : null;
  const tr = def ? new ExerciseTracker(def, { placement: true, framing: framingFor(def), startFootRoom: START_FOOT_ROOM }) : null;
  const N = data.frames.length, reasons: Record<string, number> = {}, status: Record<string, number> = {}, ev: Record<string, number> = {};
  let rejStart: number | null = null, longestRej = 0, readiness = 0;
  let detected = 0, multi = 0, accepted = 0, intactN = 0, swaps = 0, jumps = 0, visS = 0, visN = 0, reacq = 0, discont = 0, procMs = 0;
  const gaps: number[] = []; let lastT: number | null = null, prev: P[] | null = null, prevTorso = 0;
  const angleSeries: number[] = [], bones: Record<string, number[]> = {};
  for (const poses of data.frames) {
    const t = poses[0]?.[0] ?? null;
    const cands = poses.map((pf) => unpackDiagFrame(pf));
    if (cands.length) detected++; if (cands.length > 1) multi++;
    const t0 = performance.now();
    const sel = subject_.select(cands);
    reasons[subject_.lastReason] = (reasons[subject_.lastReason] ?? 0) + 1;
    if (!sel) { if (cands.length && t !== null) { rejStart ??= t; longestRej = Math.max(longestRej, t - rejStart + 1000 / data.fps); } procMs += performance.now() - t0; angleSeries.push(NaN); prev = null; continue; }
    rejStart = null;
    if ((subject_ as { needsReadiness?: boolean }).needsReadiness ?? subject_.lastReason === "reacquired") readiness++;
    accepted++;
    if (subject_.lastReason === "reacquired") reacq++;
    const tt = sel.t;
    if (lastT !== null && tt - lastT >= 1000) gaps.push(tt - lastT);
    lastT = tt;
    let f = integrity.apply(sel);
    if (!f) { angleSeries.push(NaN); prev = null; continue; }
    intactN++;
    if (swap) { const d = swap.apply(f); f = d.frame; swaps += d.swapped.length; }
    if (jump) { const j = jump.apply(f); f = j.frame; jumps += j.jumped.length; }
    const s = sm.apply(f);
    if (subject_.lastReason === "reacquired" && s) (s as { reacquired?: boolean }).reacquired = true;
    if (tr && s) for (const e of tr.update(s)) ev[e.type] = (ev[e.type] ?? 0) + 1;
    procMs += performance.now() - t0;
    if (tr) { const st = (tr as unknown as { status: string }).status; status[st] = (status[st] ?? 0) + 1; }
    const im = (s ?? f).image as P[], w = (s ?? f).world as P[], a = (s ?? f).aspect as number;
    for (const k of KEY) { visS += im[k]!.visibility; visN++; }
    // anatomical discontinuity (bench metric): a key joint moving > 0.5 torso lengths between consecutive frames (15 fps)
    const torso = Math.hypot(((im[11]!.x + im[12]!.x) / 2 - (im[23]!.x + im[24]!.x) / 2) * a, (im[11]!.y + im[12]!.y) / 2 - (im[23]!.y + im[24]!.y) / 2);
    if (prev && prevTorso > 1e-3 && KEY.some((k) => Math.hypot((im[k]!.x - prev![k]!.x) * a, im[k]!.y - prev![k]!.y) > 0.5 * prevTorso)) discont++;
    prev = im; prevTorso = torso;
    const vs = ANGLES[ex]!.map(([i, j, k]) => (Math.min(w[i]!.visibility, w[j]!.visibility, w[k]!.visibility) >= 0.5 ? ang(w[i]!, w[j]!, w[k]!) : NaN)).filter(Number.isFinite);
    angleSeries.push(vs.length ? vs.reduce((x, y) => x + y) / vs.length : NaN);
    for (const [b, [i, j]] of Object.entries(BONES)) if (Math.min(w[i]!.visibility, w[j]!.visibility) >= 0.5) (bones[b] ??= []).push(dist(w[i]!, w[j]!));
  }
  // joint-angle temporal stability: |second difference| of the primary angle (deg/frame^2); robust to smooth genuine motion
  const d2: number[] = [];
  for (let i = 2; i < angleSeries.length; i++) { const [a0, a1, a2] = [angleSeries[i - 2]!, angleSeries[i - 1]!, angleSeries[i]!]; if ([a0, a1, a2].every(Number.isFinite)) d2.push(Math.abs(a2 - 2 * a1 + a0)); }
  const fin = angleSeries.filter(Number.isFinite);
  const cv = Object.fromEntries(Object.entries(bones).filter(([, v]) => v.length > 10).map(([b, v]) => { const mu = v.reduce((x, y) => x + y) / v.length; return [b, r3(Math.sqrt(v.reduce((x, y) => x + (y - mu) ** 2, 0) / v.length) / mu)]; }));
  const res = tr?.finish();
  const viewFrames = Object.values(status).reduce((x, y) => x + y, 0);
  return {
    video: name, subject, exercise: ex, kynex: KYNEX[ex], label, view, cfg, frames: N,
    rawDetection: r3(detected / N), multiPersonFrames: r3(multi / N), acceptedTracking: r3(accepted / N), trackingLossPts: r3((detected - accepted) / N),
    afterIntegrity: r3(intactN / N), rejectionReasons: reasons, reacquisitions: reacq, readinessConfirmations: readiness, longestRejectionMs: Math.round(longestRej),
    meanKeyVisibility: r3(visN ? visS / visN : null), interruptions1s: gaps.length, recoveryMs: { mean: gaps.length ? Math.round(gaps.reduce((x, y) => x + y) / gaps.length) : null, max: gaps.length ? Math.max(...gaps) : null },
    boneCV: cv, discontinuitiesPerMin: r3((discont / Math.max(1, N)) * data.fps * 60),
    angle: { p5: r3(pct(fin, 0.05)), p95: r3(pct(fin, 0.95)), range: fin.length ? r3(pct(fin, 0.95)! - pct(fin, 0.05)!) : null, jitterMedian: r3(pct(d2, 0.5)), jitterP90: r3(pct(d2, 0.9)) },
    guards: { swaps, jumps, swapGuardActive: !!swap },
    viewpoint: tr ? { wrongViewShare: r3((status["wrong-view"] ?? 0) / Math.max(1, viewFrames)), statusFrames: status } : null,
    engine: res ? { full: res.reps.filter((r: { full: boolean }) => r.full).length, partial: res.reps.filter((r: { full: boolean }) => !r.full).length, uncertain: (res as { uncertain?: unknown[] }).uncertain?.length ?? 0, faults: ev["fault"] ?? 0, events: ev } : null,
    procMsPerFrame: r3(procMs / Math.max(1, N)),
  };
}
const files = readdirSync(DIR).filter((f) => f.endsWith(".mpf.json.gz")).sort();
const out = files.flatMap((f) => (["A", "B", "C", "D"] as const).map((c) => run(f, c)));
writeFileSync(OUT, JSON.stringify({ format: "kynex-livechain/1", note: "engineering metrics; not anatomical accuracy", results: out }, null, 1));
console.log(`${files.length} videos x 4 configs -> ${OUT}`);
