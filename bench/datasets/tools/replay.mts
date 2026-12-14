// Replays cached pose observations (kynex-diag-pf/1) through the experimental engine exactly as a session would
// (placement on, the exercise's framing, start-only foot room). Prints one JSON line. No model runs here.
//   npx tsx replay.mts <engineSrc> <pf.json.gz> <exerciseId>
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
const [E, PF, EX, KIND] = process.argv.slice(2) as [string, string, string, string | undefined];
// KIND "original": E is lib/motion/src. Live parity for the original engine: its own smoother, no outlier rejection,
// no start-only foot room (pose.ts applies PoseIntegrity to experimental sessions only). Frames are unpacked with the
// experimental package's unpackDiagFrame (same PoseFrame format).
const ORIG = KIND === "original", X = ORIG ? E.replace(/lib[\\/]motion[\\/]src$/, "lib/motion-experimental/src") : E;
const { getExercise } = await import(`file:///${E}/exercises/index.ts`);
const { PoseSmoother } = await import(`file:///${E}/filters.ts`);
const { unpackDiagFrame } = await import(`file:///${X}/replay.ts`);
const { ExerciseTracker, framingFor } = await import(`file:///${E}/tracker.ts`);
const { START_FOOT_ROOM } = ORIG ? { START_FOOT_ROOM: undefined } : await import(`file:///${E}/framing.ts`);
// Live parity: experimental sessions run the outlier rejection (camera switch outlierRejection, on by default) before smoothing.
const { PoseIntegrity } = await import(`file:///${X}/../../../artifacts/web/src/lib/pose-integrity.ts`);
const integrity = ORIG ? { apply: (f: unknown) => f } : new PoseIntegrity();
const data = JSON.parse(gunzipSync(readFileSync(PF)).toString());
const def = getExercise(EX);
if (!def) { console.log(JSON.stringify({ error: `unknown exercise ${EX}` })); process.exit(0); }
const tr = new ExerciseTracker(def, ORIG ? { placement: true, framing: framingFor(def) } : { placement: true, framing: framingFor(def), startFootRoom: START_FOOT_ROOM });
const sm = new PoseSmoother();
const ev: Record<string, number> = {};
let withPerson = 0, firstPlaced: number | null = null;
// Benchmark metrics (descriptive, not accuracy): status time, visibility, gaps >= 1 s and recovery, replay latency.
const st: Record<string, number> = {}; let visSum = 0, visN = 0, lastPersonT: number | null = null, gaps = 0, recovered = 0, procMs = 0;
for (const pf of data.frames as number[][]) {
  if (pf.length < 2) continue; // no person in this frame
  if (lastPersonT !== null && pf[0]! - lastPersonT >= 1000) { gaps++; recovered++; } // a gap ended by a person returning
  lastPersonT = pf[0]!;
  const t0 = performance.now();
  const up = unpackDiagFrame(pf); for (const p of up.image) { visSum += p.visibility; visN++; }
  const intact = integrity.apply(up);
  if (!intact) continue; // live: a rejected frame counts as no pose
  withPerson++;
  for (const e of tr.update(sm.apply(intact))) {
    ev[e.type] = (ev[e.type] ?? 0) + 1;
    if (e.type === "placement" && (e as { ok: boolean }).ok && firstPlaced === null) firstPlaced = pf[0]!;
  }
  procMs += performance.now() - t0;
  const s = (tr as unknown as { status: string }).status; st[s] = (st[s] ?? 0) + 1;
}
// Suitability screen (dataset triage only, not engine logic): observed viewpoint and body position from the cached
// landmarks, compared with the exercise's prescribed view/position. Heuristic: shoulder width / torso length (front-on
// is wide, side-on narrow); torso direction (upright vs lying).
const ratios: number[] = [], upright: number[] = [];
for (const pf of data.frames as number[][]) {
  if (pf.length < 2) continue;
  const p = unpackDiagFrame(pf).image, a = pf[1]!;
  const sh = { x: (p[11].x + p[12].x) / 2, y: (p[11].y + p[12].y) / 2 }, hp = { x: (p[23].x + p[24].x) / 2, y: (p[23].y + p[24].y) / 2 };
  const torso = Math.hypot((sh.x - hp.x) * a, sh.y - hp.y);
  if (torso < 1e-3) continue;
  ratios.push((Math.abs(p[11].x - p[12].x) * a) / torso);
  upright.push(Math.abs(sh.y - hp.y) / torso);
}
const med = (v: number[]) => (v.length ? [...v].sort((x, y) => x - y)[v.length >> 1]! : null);
const r = med(ratios), u = med(upright);
const viewObserved = r === null ? null : r > 0.55 ? "front" : r < 0.3 ? "side" : "oblique";
const positionObserved = u === null ? null : u > 0.7 ? "upright" : u < 0.4 ? "lying" : "inclined";
const wantUpright = ["standing", "seated"].includes(def.position);
const suitable = viewObserved === def.view && ((positionObserved === "upright") === wantUpright) && withPerson / Math.max(1, data.frames.length) >= 0.8;
const lastT = (data.frames as number[][]).at(-1)?.[0] ?? 0;
if (lastPersonT !== null && lastT - lastPersonT >= 1000) gaps++; // gap at the end, not recovered
const res = tr.finish();
// Live start gate (artifacts/web/src/lib/start-gate.ts): counting begins after the in-place instruction; with voice off
// that is NO_VOICE_MS (1500 ms) after the first placement. Reps finished before it are not counted live.
const goMs = firstPlaced === null ? null : firstPlaced + 1500;
const afterGo = (r: { endMs: number }) => goMs !== null && r.endMs >= goMs;
console.log(JSON.stringify({
  frames: data.frames.length, withPerson, fps: data.fps, firstPlacedMs: firstPlaced,
  full: res.reps.filter((r: { full: boolean }) => r.full).length, fullAfterGo: res.reps.filter((r: { full: boolean; endMs: number }) => r.full && afterGo(r)).length, goMs, partial: res.reps.filter((r: { full: boolean }) => !r.full).length,
  holds: res.holds?.length ?? 0, uncertain: (res as { uncertain?: unknown[] }).uncertain?.length ?? 0,
  suitability: { viewObserved, prescribedView: def.view, positionObserved, prescribedPosition: def.position, suitable },
  metrics: { statusFrames: st, meanVisibility: visN ? +(visSum / visN).toFixed(2) : null, gaps, recovered, replayMsPerFrame: withPerson ? +(procMs / withPerson).toFixed(3) : null },
  pauses: ev["placement"] ? ev["placement"] - (firstPlaced === null ? 0 : 1) : 0, events: ev,
}));
