// Targeted verification of three shared-library audit concerns (SIMULATED; read-only; outside Git).
// Engine: D:/dev/kynex-wt/calf-b/lib/motion-experimental/src (identical to 7963c00; branch adds docs only).
// Run: node D:/dev/reviews/verification/verify-shared-risks.ts
const E = "file:///D:/dev/kynex-wt/calf-b/lib/motion-experimental";
const { ExerciseTracker } = await import(`${E}/src/tracker.ts`);
const { getExercise } = await import(`${E}/src/exercises/index.ts`);
const { makeFrame } = await import(`${E}/test/synthetic.ts`);
const { bridge } = await import(`${E}/test/side-synthetic.ts`);
const DT = 66;
const cos = (u: number) => 0.5 - 0.5 * Math.cos(u * 2 * Math.PI);
function run(id: string, frame: (t: number) => any, ms: number, opts: any = {}) {
  const tr = new ExerciseTracker(getExercise(id)!, opts); const ev: any[] = [];
  for (let t = 0; t <= ms; t += DT) for (const e of tr.update(frame(t))) ev.push({ ...e, at: t });
  const res = tr.finish();
  const snap = tr.snapshot();
  return { reps: res.reps.map((r: any) => `${r.full ? "FULL" : "part"}@${(r.startMs / 1000).toFixed(1)}-${(r.endMs / 1000).toFixed(1)}s pk${r.peak.toFixed(0)}`),
    nFull: res.reps.filter((r: any) => r.full).length, unc: ev.filter((e) => e.type === "uncertain").map((e) => `${(e.at / 1000).toFixed(1)}s ${e.reason}`), last: (snap as any).lastRejection ?? null };
}
const show = (name: string, x: any) => console.log(`${name}\n   full ${x.nFull} | ${x.reps.join(", ") || "(no records)"}${x.unc.length ? " | uncertain: " + x.unc.join("; ") : ""}${x.last ? " | lastRejection: " + JSON.stringify(x.last) : ""}`);

console.log("=== V1 squat restAdapt (front view; knee flexion; straight standing reads 150 deg = flex 30, as in squat-rest.test.ts) ===");
// six squats to 80 deg (flex 100), 1.8 s each, 1.2 s stand between
const squat = (t0: number, n: number, stand: number, mod?: (u: number, f: number) => number) => (t: number) => {
  if (t < t0) return null; const k = Math.floor((t - t0) / 3000); if (k >= n) return stand; const u = (t - t0) % 3000;
  let f = u < 1800 ? stand + (100 - stand) * cos(u / 1800) : stand; return mod ? mod(u, f) : f; };
const S = (pre: (t: number) => number, body: (t: number) => number | null) => (t: number) => makeFrame(t, { kneeFlex: body(t) ?? pre(t) });
show("V1a control: stand 3 s, 6 squats", run("squat", S(() => 30, squat(3000, 6, 30)), 3000 + 18000 + 1500));
show("V1b set-up: held part-squat at 140 deg (flex 40) for 2 s, stand 1 s, then 6 squats", run("squat", S((t) => (t < 2000 ? 40 : 30), squat(3000, 6, 30)), 3000 + 18000 + 1500));
show("V1c set-up: held part-squat at 135 deg (flex 45) for 2 s, then 6 squats", run("squat", S((t) => (t < 2000 ? 45 : 30), squat(3000, 6, 30)), 3000 + 18000 + 1500));
// mid-rep hesitation: on the way up, pause 1.2 s at flex 40 (140 deg), then continue up
const hes = (t0: number, n: number) => (t: number) => { if (t < t0) return null; const k = Math.floor((t - t0) / 4200); if (k >= n) return 30; const u = (t - t0) % 4200;
  if (u < 900) return 30 + 70 * cos(u / 1800); if (u < 1500) return 100 - 60 * ((u - 900) / 600); if (u < 2700) return 40; if (u < 3000) return 40 - 10 * ((u - 2700) / 300); return 30; };
show("V1d mid-rep hesitation: 1.2 s pause at 140 deg on the way up, 5 squats", run("squat", S(() => 30, hes(3000, 5)), 3000 + 21000 + 1500));
// stuttering ascent: up to 140 deg (flex 40), back down to 124 deg (flex 56), then up to standing
const stut = (t0: number, n: number) => (t: number) => { if (t < t0) return null; const k = Math.floor((t - t0) / 4200); if (k >= n) return 30; const u = (t - t0) % 4200;
  if (u < 900) return 30 + 70 * cos(u / 1800); if (u < 1500) return 100 - 60 * ((u - 900) / 600); if (u < 1900) return 40 + 16 * ((u - 1500) / 400); if (u < 2700) return 56 - 26 * ((u - 1900) / 800); return 30; };
show("V1e stuttering ascent: 140 -> 124 -> standing, 5 squats", run("squat", S(() => 30, stut(3000, 5)), 3000 + 21000 + 1500));

console.log("\n=== V2 glute bridge resting reading (side view, supine; synthetic geometry only) ===");
{ const def = getExercise("glute-bridge")!; console.log("   definition reps:", JSON.stringify(def.reps));
  const tr = new ExerciseTracker(def); for (let t = 0; t <= 3000; t += DT) tr.update(bridge(t, 0, 0));
  const s: any = tr.snapshot(); console.log("   lying flat (lift 0): snapshot metric value", s.value?.toFixed?.(1) ?? JSON.stringify(s.value), "progress", s.progress?.toFixed?.(2));
  for (const L of [0.06, 0.1, 0.14, 0.18]) { const tr2 = new ExerciseTracker(def); for (let t = 0; t <= 1500; t += DT) tr2.update(bridge(t, L, L)); const s2: any = tr2.snapshot(); console.log(`   hips raised ${L} m: value ${s2.value?.toFixed?.(1)} progress ${s2.progress?.toFixed?.(2)}`); }
  const lift = (t: number) => { if (t < 1500) return 0; const u = (t - 1500) % 5000; return u < 600 ? cos(u / 1200) : u < 2600 ? 1 : u < 3200 ? 1 - cos((u - 2600) / 1200) : 0; };
  show("V2a 5 bridges, hips 0.18 m, 2 s hold", run("glute-bridge", (t) => bridge(t, 0.18 * lift(t), 0.18 * lift(t)), 1500 + 25000));
  show("V2b 5 bridges, rest with hips 0.03 m off the floor between reps", run("glute-bridge", (t) => bridge(t, 0.03 + 0.15 * lift(t), 0.03 + 0.15 * lift(t)), 1500 + 25000));
  show("V2c 5 bridges, rest with hips 0.06 m off the floor between reps", run("glute-bridge", (t) => bridge(t, 0.06 + 0.12 * lift(t), 0.06 + 0.12 * lift(t)), 1500 + 25000)); }

console.log("\n=== V3 range level and start / return levels (shoulder abduction, rest 30, target 150; front view) ===");
{ const ab = (peak: number) => (t: number) => { const u = t % 3000; const a = t < 1500 ? 0 : u < 1500 ? peak * cos(u / 1500) : 0; return makeFrame(t, { abdL: a, abdR: a }); };
  for (const peakDeg of [40, 50, 60, 70, 80, 100, 120]) {
    const line = ["reduced", "standard", "advanced"].map((rl) => { const x = run("shoulder-abduction", ab(peakDeg), 1500 + 5 * 3000, { range: rl }); return `${rl}: full ${x.nFull} records ${x.reps.length}`; });
    console.log(`   arm raised to ${peakDeg} deg (abduction input; the metric's own reading may differ): ${line.join(" | ")}`); }
  const one = run("shoulder-abduction", ab(120), 6000, {}); console.log("   reading check, input 120 deg:", one.reps.join(", ")); }
