// Negative-movement test for the calf-raise rule (27 Dec 2026). Builds a clip from one real standing frame of a phone
// session (with small landmark noise), inserts movements that are NOT calf raises plus one real-raise-shaped positive
// control, and replays it through the patient pipeline at 20 fps. SIMULATED: geometric changes of real landmarks, not
// recordings; it shows which safeguards hold for each kind of movement, not how often people make it.
//   node bench/camera/audit/calf-negatives.ts <diag.json.gz> <run> <standing time s>
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { unpackDiagFrame } from "../../../lib/motion-experimental/src/replay.ts";
import { PoseSmoother } from "../../../lib/motion-experimental/src/filters.ts";
import { ExerciseTracker, framingFor } from "../../../lib/motion-experimental/src/tracker.ts";
import { getExercise } from "../../../lib/motion-experimental/src/exercises/index.ts";
import { START_FOOT_ROOM } from "../../../lib/motion-experimental/src/framing.ts";
import { LM } from "../../../lib/motion-experimental/src/landmarks.ts";
import type { PoseFrame } from "../../../lib/motion-experimental/src/types.ts";
import { SubjectContinuity } from "../../../artifacts/web/src/lib/subject-continuity.ts";
import { PoseIntegrity } from "../../../artifacts/web/src/lib/pose-integrity.ts";

const [file, runArg, atArg] = process.argv.slice(2) as [string, string, string];
const d = JSON.parse(gunzipSync(readFileSync(file)).toString());
const run = d.runs.filter((r: { frames: unknown[] }) => r.frames.length)[Number(runArg)];
const t0 = run.frames[0].start;
const base = unpackDiagFrame(run.frames.reduce((a: { start: number; pf?: unknown }, b: { start: number; pf?: unknown }) => (b.pf && Math.abs(b.start - t0 - Number(atArg) * 1000) < Math.abs(a.start - t0 - Number(atArg) * 1000) ? b : a)).pf);
const def = getExercise("calf-raise")!;
const near = (base.image[LM.leftAnkle]!.visibility ?? 0) >= (base.image[LM.rightAnkle]!.visibility ?? 0) ? "left" : "right";
const far = near === "left" ? "right" : "left";
const shin = Math.hypot(base.image[LM[`${near}Knee`]]!.x - base.image[LM[`${near}Ankle`]]!.x, base.image[LM[`${near}Knee`]]!.y - base.image[LM[`${near}Ankle`]]!.y);
const facing = Math.sign(base.image[LM.nose]!.x - (base.image[LM.leftEar]!.x + base.image[LM.rightEar]!.x) / 2) || 1;
const TOES = [LM.leftFootIndex, LM.rightFootIndex];
const FEET = [LM.leftAnkle, LM.rightAnkle, LM.leftHeel, LM.rightHeel, ...TOES];
const LEG = (s: string) => [LM[`${s}Ankle` as keyof typeof LM], LM[`${s}Heel` as keyof typeof LM], LM[`${s}FootIndex` as keyof typeof LM]];
type Pert = (k: number, w: number, p: { x: number; y: number; visibility?: number }, isWorld: boolean) => void;
// Smooth 0 -> 1 -> 0 bump over the event.
const bump = (u: number) => (u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u) ** 2);
const events: { name: string; dur: number; f: Pert }[] = [
  { name: "camera moved down then back (whole picture shifts up 4 %)", dur: 2.0, f: (_k, w, p, wo) => { if (!wo) p.y -= 0.04 * w; } },
  { name: "camera tilted (picture rotates 4 degrees)", dur: 2.0, f: (_k, w, p, wo) => { if (wo) return; const a = (4 * Math.PI / 180) * w, cx = 0.5, cy = 0.5, x = p.x - cx, y = p.y - cy; p.x = cx + x * Math.cos(a) - y * Math.sin(a); p.y = cy + x * Math.sin(a) + y * Math.cos(a); } },
  { name: "body bounce, feet included (2 bounces, 1.5 % of picture)", dur: 1.6, f: (_k, w, p, wo) => { if (!wo) p.y -= 0.015 * w; } },
  { name: "knee bend, heels planted (hips drop 0.25 shin, knees forward)", dur: 2.0, f: (k, w, p, wo) => { if (wo || FEET.includes(k)) return; if (k === LM.leftKnee || k === LM.rightKnee) { p.y += 0.08 * shin * w; p.x += facing * 0.15 * shin * w; } else p.y += 0.25 * shin * w; } },
  { name: "forward lean (shoulders and head forward 0.4 shin)", dur: 2.0, f: (k, w, p, wo) => { if (wo) return; if (k <= LM.rightHip && k !== LM.leftHip && k !== LM.rightHip) { p.x += facing * 0.4 * shin * w; p.y += 0.08 * shin * w; } } },
  { name: "weight shift sideways (whole body 3 % sideways)", dur: 2.0, f: (_k, w, p, wo) => { if (!wo) p.x += 0.03 * w; } },
  { name: "step: far foot lifted 0.2 shin and moved forward", dur: 1.5, f: (k, w, p, wo) => { if (wo) return; if (LEG(far).includes(k) || k === LM[`${far}Knee`]) { p.y -= 0.2 * shin * w; p.x += facing * 0.3 * shin * w; } } },
  { name: "step: near foot lifted 0.2 shin and moved forward", dur: 1.5, f: (k, w, p, wo) => { if (wo) return; if (LEG(near).includes(k) || k === LM[`${near}Knee`]) { p.y -= 0.2 * shin * w; p.x += facing * 0.3 * shin * w; } } },
  { name: "POSITIVE CONTROL: calf raise, body up 0.17 shin, toes fixed, held 1 s", dur: 2.6, f: (k, w, p, wo) => { if (wo || TOES.includes(k)) return; p.y -= 0.17 * shin * w * (k === LM.leftHeel || k === LM.rightHeel ? 1.3 : 1); } },
  { name: "POSITIVE CONTROL with feet hidden (heel and toe points not seen)", dur: 2.6, f: (k, w, p, wo) => { if (wo) return; if (k === LM.leftHeel || k === LM.rightHeel || TOES.includes(k)) p.visibility = 0.1; if (!TOES.includes(k)) p.y -= 0.17 * shin * w * (k === LM.leftHeel || k === LM.rightHeel ? 1.3 : 1); } },
];
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
const FPS = 20, LEAD = 6, GAP = 3;
const frames: { t: number; f: PoseFrame; ev: number }[] = [];
let t = 0;
const push = (ev: number, w: number, k0: number) => {
  const img = base.image.map((p) => ({ ...p, x: p.x + rnd() * 0.002, y: p.y + rnd() * 0.002 }));
  const wld = base.world?.map((p) => ({ ...p }));
  if (ev >= 0) { const E = events[ev]!; img.forEach((p, k) => E.f(k, w, p, false)); wld?.forEach((p, k) => E.f(k, w, p, true)); }
  frames.push({ t: t * 1000, f: { ...base, t: t * 1000, image: img, ...(wld ? { world: wld } : {}) }, ev });
  void k0;
};
for (; t < LEAD; t += 1 / FPS) push(-1, 0, 0);
events.forEach((E, i) => {
  const s = t;
  for (; t < s + E.dur; t += 1 / FPS) { const u = (t - s) / E.dur; const hold = E.name.includes("held 1 s") || E.name.includes("feet hidden") ? Math.min(1, bump(Math.min(u, 0.25) * 2) + (u > 0.25 && u < 0.75 ? 1 : 0)) || bump(u) : E.name.includes("bounce") ? Math.abs(Math.sin(2 * Math.PI * u)) : bump(u); push(i, Math.min(1, hold), 0); }
  for (const g = t; t < g + GAP; t += 1 / FPS) push(-1, 0, 0);
});
const tracker = new ExerciseTracker(def, { placement: true, framing: framingFor(def), startFootRoom: START_FOOT_ROOM, peakRefinement: true, resetCycleOnReacquisition: true, ...(process.env.OPTS ? JSON.parse(process.env.OPTS) : {}) } as never);
const subject = new SubjectContinuity({ multiple: "continuity" } as never), integrity = new PoseIntegrity(), smoother = new PoseSmoother({ keepUnsmoothed: true } as never);
const evAt = (ms: number) => frames.find((x) => x.t >= ms)?.ev ?? -1;
const out = events.map(() => [] as string[]);
let placedAt: number | null = null;
for (const fr of frames) {
  const sel = subject.select([fr.f]);
  if (!sel) { tracker.miss(); continue; }
  for (const e of tracker.update(smoother.apply(integrity.apply(sel)) as PoseFrame)) {
    if (e.type === "placement" && e.ok && placedAt === null) placedAt = fr.t;
    const r = (e as { rep?: { startMs: number; progress: number; peak: number } }).rep;
    if ((e.type === "rep" || e.type === "partial" || e.type === "uncertain") && r) {
      // The event a movement belongs to: the one under way at its peak half-way point (start + 0.4 s).
      const i = evAt(r.startMs + 400);
      const label = e.type === "rep" ? "COUNTED" : e.type === "partial" ? "attempt (not counted)" : `not confirmed (${(e as { reason?: string }).reason})`;
      (out[i] ?? (out[i] = [])).push(`${label}, ${r.peak.toFixed(1)} cm`);
    }
  }
}
const res = tracker.finish();
for (const m of res.small ?? []) { const i = evAt(m.startMs + 200); (out[i] ?? (out[i] = [])).push(`small movement (${m.reason}), ${m.peak.toFixed(1)} cm`); }
console.log(`base frame ${atArg} s, near side ${near}, shin ${(shin * 100).toFixed(1)} % of picture; placed at ${placedAt === null ? "never" : (placedAt / 1000).toFixed(1) + " s"}`);
events.forEach((E, i) => console.log(`${E.name}: ${out[i]?.length ? out[i]!.join("; ") : "nothing"}`));
