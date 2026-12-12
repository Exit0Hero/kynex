// Root-cause audit of the 13 Dec phone retest (9 runs). Local only; no engine change.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
const D = "D:/dev/kynex-fixtures/phone-2026-12-12-retest/";
const X = "D:/dev/kynex-wt/integrated/lib/motion-experimental/src", O = "D:/dev/kynex-wt/integrated/lib/motion/src";
const ex = { ...(await import(`file:///${X}/exercises/index.ts`)), ...(await import(`file:///${X}/filters.ts`)), ...(await import(`file:///${X}/replay.ts`)), ...(await import(`file:///${X}/tracker.ts`)) };
const og = { ...(await import(`file:///${O}/exercises/index.ts`)), ...(await import(`file:///${O}/filters.ts`)), ...(await import(`file:///${O}/tracker.ts`)) };
const { PoseIntegrity } = await import(`file:///D:/dev/kynex-wt/integrated/artifacts/web/src/lib/pose-integrity.ts`);
const IDS = ["squat", "calf-raise", "forward-lunge", "glute-bridge", "elbow-flexion", "neck-side-bend", "chin-tuck", "neck-rotation", "shoulder-flexion"];
const G: Record<string, number[]> = { face: [0, 2, 5, 7, 8], shoulders: [11, 12], elbows: [13, 14], wrists: [15, 16], hips: [23, 24], knees: [25, 26], ankles: [27, 28], feet: [29, 30, 31, 32] };
const BONES: [number, number, string][] = [[11, 13, "upperArm"], [13, 15, "forearm"], [23, 25, "thigh"], [25, 27, "shin"], [11, 23, "trunk"]];
const q = (v: number[], p: number) => { if (!v.length) return NaN; const s = [...v].sort((a, b) => a - b); return s[Math.floor(p * (s.length - 1))]!; };
const r1 = (x: number) => Math.round(x * 10) / 10, r2 = (x: number) => Math.round(x * 100) / 100;
const out: string[] = []; const rows: any[] = [];
const files = readdirSync(D).filter((f) => f.startsWith("session-")).sort((a, b) => +a.match(/run(\d+)/)![1] - +b.match(/run(\d+)/)![1]);
files.forEach((f, i) => {
  const r = JSON.parse(readFileSync(D + f, "utf8")).run; const id = IDS[i]!; const fr = r.frames; const ev = r.events;
  const T0 = fr[0].start, T1 = fr.at(-1).start, dur = (T1 - T0) / 1000;
  // 1. person-tracking state time (transitions integrated): missing = model found nobody; withheld = our continuity layer rejected
  const ss = ev.filter((e: any) => e.kind === "subject-state"); const st: Record<string, number> = {};
  for (let k = 0; k < ss.length; k++) { const a = Math.max(ss[k].t, T0), b = Math.min(ss[k + 1]?.t ?? T1, T1); if (b > a) { const key = String(ss[k].value).startsWith("accepted") ? "accepted" : ss[k].value === "missing" ? "missing(model)" : String(ss[k].value).includes(":") ? "withheld(2+ people)" : "withheld(1 person rejected)"; st[key] = (st[key] ?? 0) + (b - a) / 1000; } }
  // 2. landmark confidence / stability on accepted frames
  const P = fr.filter((x: any) => x.pf).map((x: any) => ex.unpackDiagFrame(x.pf));
  const vis: Record<string, string> = {}, jit: Record<string, string> = {};
  for (const [g, ids] of Object.entries(G)) {
    const v = P.flatMap((p: any) => ids.map((j) => p.image[j].visibility)); vis[g] = r2(q(v, 0.5)) + "";
    const res: number[] = [];
    for (let k = 1; k + 1 < P.length; k++) { const a = P[k - 1], b = P[k], c = P[k + 1]; if (c.t - a.t > 250) continue;
      const tl = Math.hypot(b.image[11].x - b.image[23].x, (b.image[11].y - b.image[23].y) / b.aspect) || 1;
      for (const j of ids) if (b.image[j].visibility > 0.5) res.push(Math.hypot(b.image[j].x - (a.image[j].x + c.image[j].x) / 2, b.image[j].y - (a.image[j].y + c.image[j].y) / 2) / tl * 100); }
    jit[g] = r1(q(res, 0.5)) + "/" + r1(q(res, 0.9));
  }
  // 3. anatomical consistency: world bone length CV (%) and depth noise
  const bone: Record<string, number> = {};
  for (const [a, b, n] of BONES) { const L = P.filter((p: any) => p.world[a].visibility > 0.5 && p.world[b].visibility > 0.5).map((p: any) => Math.hypot(p.world[a].x - p.world[b].x, p.world[a].y - p.world[b].y, p.world[a].z - p.world[b].z)); const m = L.reduce((s, x) => s + x, 0) / (L.length || 1); bone[n] = L.length > 10 ? r1(100 * Math.sqrt(L.reduce((s, x) => s + (x - m) ** 2, 0) / L.length) / m) : NaN; }
  const dz: number[] = []; for (let k = 1; k < P.length; k++) if (P[k].t - P[k - 1].t < 120) for (const j of [11, 12, 23, 24]) dz.push(Math.abs(P[k].world[j].z - P[k - 1].world[j].z) * 100);
  // 4. latency
  const inf = fr.map((x: any) => x.inferMs).filter((x: any) => x > 0), lat = fr.filter((x: any) => x.drawn && x.capture).map((x: any) => x.drawn - x.capture);
  const fps = fr.filter((x: any) => x.pose).length / dur;
  // 5. coaching
  const said = ev.filter((e: any) => e.kind === "speech" && e.value?.stage === "delivered").map((e: any) => e.value.text as string);
  const warn = said.filter((s) => !/^\d+\.|Well done|Get into position|Start with|Now the|beep/i.test(s));
  const g = ev.filter((e: any) => e.kind === "guidance").map((e: any) => e.value?.cause); const gc: Record<string, number> = {}; for (const c of g) gc[c] = (gc[c] ?? 0) + 1;
  // 6. face shadow
  const face = ev.filter((e: any) => e.kind === "face"); const faceOk = face.filter((e: any) => e.value.face).length, shOk = face.filter((e: any) => e.value.shoulders).length;
  const yaw = face.filter((e: any) => e.value.angles).map((e: any) => e.value.angles.yaw);
  const yawJit: number[] = []; for (let k = 1; k < yaw.length; k++) yawJit.push(Math.abs(yaw[k] - yaw[k - 1]));
  const faceInf = face.map((e: any) => e.value.inferMs);
  // 7. engines on identical input (pf as recorded = after integrity+smoothing in the live experimental path? use raw pf with each engine's own smoother)
  const run = (M: any, integ: boolean) => { const def = M.getExercise(id); const tr = new M.ExerciseTracker(def, { placement: true, framing: M.framingFor(def) }); const sm = new M.PoseSmoother(); const pi = integ ? new PoseIntegrity() : null;
    for (const x of fr) if (x.pf) { let p = ex.unpackDiagFrame(x.pf); if (pi) { p = pi.apply(p); if (!p) continue; } tr.update(sm.apply(p)); } const res = tr.finish(); return `${res.reps.filter((z: any) => z.full).length}/${res.reps.filter((z: any) => !z.full).length}${res.uncertain ? "/" + res.uncertain.length : ""}`; };
  const engO = run(og, false), engX = run(ex, true);
  rows.push({ id, dur: Math.round(dur), st, vis, jit, bone, dz: r1(q(dz, 0.9)), inf: `${Math.round(q(inf, 0.5))}/${Math.round(q(inf, 0.9))}`, lat: `${Math.round(q(lat, 0.5))}/${Math.round(q(lat, 0.9))}`, fps: r1(fps), warn: warn.length, warnTop: [...new Set(warn)].slice(0, 3), gc, face: face.length ? `${Math.round(100 * faceOk / face.length)}% face, ${Math.round(100 * shOk / face.length)}% shoulders, yaw step p50/p90 ${r1(q(yawJit, .5))}/${r1(q(yawJit, .9))} deg, ${Math.round(q(faceInf, .5))} ms` : "-", engO, engX, longTasks: r.longTasks?.length ?? 0 });
});
writeFileSync("D:/dev/tmp/retest-audit.json", JSON.stringify(rows, null, 1));
for (const x of rows) { console.log(`\n## ${x.id} (${x.dur}s) fps ${x.fps} infer p50/p90 ${x.inf} ms capture->draw ${x.lat} ms longTasks ${x.longTasks}`);
  console.log(" state s:", JSON.stringify(Object.fromEntries(Object.entries(x.st).map(([k, v]: any) => [k, Math.round(v)]))));
  console.log(" visibility p50:", JSON.stringify(x.vis)); console.log(" jitter %torso p50/p90:", JSON.stringify(x.jit));
  console.log(" bone length CV %:", JSON.stringify(x.bone), "depth step p90 cm:", x.dz);
  console.log(" warnings:", x.warn, JSON.stringify(x.gc), x.warnTop.map((s: string) => s.slice(0, 50)).join(" || "));
  console.log(" face:", x.face, "| engines orig full/partial:", x.engO, "exp full/partial/unverified:", x.engX); }
