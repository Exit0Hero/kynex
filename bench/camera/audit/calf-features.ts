// Calf raise vs step / lunge / whole-foot lift (27 Dec 2026, owner item 4): candidate evidence per movement, measured on
// the unsmoothed landmarks, near side, at the movement's highest ankle point against the standing level 1 s before it.
//   toe      = toe (foot index) rise / ankle rise          (forefoot contact: a calf raise pivots on the toes)
//   pitch    = change of the heel-to-toe angle, degrees     (a calf raise tips the foot; a lifted foot stays flatter)
//   travel   = sideways ankle movement start -> end, / shin (a step or lunge moves the foot)
//   sway     = largest sideways ankle movement during, / shin
//   far      = far-side ankle rise / near-side ankle rise   (bilateral: both heels rise; shown only if both seen)
//   hip      = hip rise / ankle rise                        (the body rises with the heels)
// Movements come from the calf-raise tracker run on each recording (every movement that started).
//   node bench/camera/audit/calf-features.ts <jobs.json> <out.jsonl>
//   jobs: [{ "label": "pos" | "neg", "name": "...", "file": "<diag.json.gz | poses.pf.json.gz>", "run": 0 }]
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { unpackDiagFrame } from "../../../lib/motion-experimental/src/replay.ts";
import { PoseSmoother } from "../../../lib/motion-experimental/src/filters.ts";
import { ExerciseTracker, framingFor } from "../../../lib/motion-experimental/src/tracker.ts";
import { getExercise } from "../../../lib/motion-experimental/src/exercises/index.ts";
import { START_FOOT_ROOM } from "../../../lib/motion-experimental/src/framing.ts";
import { img, nearSide } from "../../../lib/motion-experimental/src/geometry.ts";
import { LM } from "../../../lib/motion-experimental/src/landmarks.ts";
import type { PoseFrame } from "../../../lib/motion-experimental/src/types.ts";
import { SubjectContinuity } from "../../../artifacts/web/src/lib/subject-continuity.ts";
import { PoseIntegrity } from "../../../artifacts/web/src/lib/pose-integrity.ts";

const [jobsFile, outFile] = process.argv.slice(2) as [string, string];
const jobs = JSON.parse(readFileSync(jobsFile, "utf8")) as { label: string; name: string; file: string; run?: number }[];
const def = getExercise("calf-raise")!;
const med = (a: number[]) => { const s = a.filter(Number.isFinite).sort((p, q) => p - q); return s.length ? s[s.length >> 1]! : NaN; };
const out: string[] = [];
for (const job of jobs) {
  const d = JSON.parse(gunzipSync(readFileSync(job.file)).toString());
  let frames: (PoseFrame | null)[];
  if (d.runs) frames = d.runs[job.run ?? 0].frames.map((x: { pf?: number[] | null }) => (x.pf ? unpackDiagFrame(x.pf) : null));
  else frames = (d.frames as (number[] | null)[]).map((x, i) => (x && x.length > 10 ? { ...unpackDiagFrame(x), t: (i / d.fps) * 1000 } : null));
  const tracker = new ExerciseTracker(def, { placement: true, framing: framingFor(def), startFootRoom: START_FOOT_ROOM, peakRefinement: true, resetCycleOnReacquisition: true } as never);
  const subject = new SubjectContinuity({ multiple: "continuity" } as never), integrity = new PoseIntegrity(), smoother = new PoseSmoother({ keepUnsmoothed: true } as never);
  const raw: { t: number; f: PoseFrame }[] = [];
  for (const f0 of frames) {
    if (f0) raw.push({ t: f0.t, f: f0 });
    const sel = subject.select(f0 ? [f0] : []);
    if (!sel) { tracker.miss(); continue; }
    tracker.update(smoother.apply(integrity.apply(sel)) as PoseFrame);
  }
  const r = tracker.finish();
  const t0 = raw[0]?.t ?? 0;
  const movs = [
    ...r.reps.map((x) => ({ s: x.startMs, e: x.endMs, outcome: x.full ? "counted" : "attempt", peak: x.peak })),
    ...r.uncertain.map((x) => ({ s: x.startMs, e: x.endMs, outcome: "unconfirmed", peak: x.peak })),
    ...(r.small ?? []).map((x) => ({ s: x.startMs, e: x.endMs, outcome: "small", peak: x.peak })),
  ];
  for (const m of movs) {
    const inR = raw.filter((x) => x.t >= m.s && x.t <= m.e), pre = raw.filter((x) => x.t >= m.s - 1000 && x.t < m.s), post = raw.filter((x) => x.t > m.e && x.t <= m.e + 500);
    if (inR.length < 3 || pre.length < 3) continue;
    const side = nearSide(inR[inR.length >> 1]!.f), far = side === "left" ? "right" : "left";
    const J = (s: string, j: string) => LM[`${s}${j}` as keyof typeof LM];
    const y = (f: PoseFrame, i: number) => img(f, i).y, x = (f: PoseFrame, i: number) => img(f, i).x;
    const vis = (f: PoseFrame, i: number) => f.image[i]?.visibility ?? 0;
    const A = J(side, "Ankle"), K = J(side, "Knee"), T = J(side, "FootIndex"), Hl = J(side, "Heel"), FA = J(far, "Ankle");
    const pk = inR.reduce((p, q) => (y(q.f, A) < y(p.f, A) ? q : p));
    const asp = pk.f.aspect ?? 1;
    const st = (i: number, g: (f: PoseFrame, i: number) => number) => med(pre.map((q) => g(q.f, i)));
    const shin = med(pre.map((q) => Math.hypot((x(q.f, K) - x(q.f, A)) * asp, y(q.f, K) - y(q.f, A))));
    const rise = st(A, y) - y(pk.f, A);
    const pitchOf = (f: PoseFrame) => (Math.atan2(y(f, T) - y(f, Hl), Math.abs(x(f, T) - x(f, Hl)) * asp) * 180) / Math.PI;
    const hipY = (f: PoseFrame) => (y(f, LM.leftHip) + y(f, LM.rightHip)) / 2;
    const farSeen = vis(pk.f, FA) >= 0.5 && pre.every((q) => vis(q.f, FA) >= 0.5);
    const endX = post.length ? med(post.map((q) => x(q.f, A))) : NaN;
    const row = {
      label: job.label, name: job.name, start: +((m.s - t0) / 1000).toFixed(1), outcome: m.outcome, peakCm: +m.peak.toFixed(1),
      toe: (st(T, y) - y(pk.f, T)) / rise,
      pitch: pitchOf(pk.f) - med(pre.map((q) => pitchOf(q.f))),
      travel: (Math.abs(endX - st(A, x)) * asp) / shin,
      sway: (Math.max(...inR.map((q) => Math.abs(x(q.f, A) - st(A, x)))) * asp) / shin,
      far: farSeen ? (st(FA, y) - y(pk.f, FA)) / rise : null,
      hip: (med(pre.map((q) => hipY(q.f))) - hipY(pk.f)) / rise,
      footSeen: vis(pk.f, T) >= 0.5 && vis(pk.f, Hl) >= 0.5,
    };
    out.push(JSON.stringify(row));
  }
}
writeFileSync(outFile, out.join("\n") + "\n");
// Summary: counted raises in positive recordings vs every movement that reached an attempt in negative recordings.
const rows = out.map((l) => JSON.parse(l));
const P = rows.filter((r) => r.label === "pos" && r.outcome === "counted"), N = rows.filter((r) => r.label === "neg" && r.outcome !== "small");
const q = (a: number[], p: number) => { const s = a.filter((v) => v !== null && Number.isFinite(v)).sort((u, v) => u - v); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))]! : NaN; };
console.log(`positives: ${P.length} counted raises; negatives: ${N.length} movements (attempt or more) in non-calf recordings`);
for (const k of ["toe", "pitch", "travel", "sway", "far", "hip"]) {
  const pv = P.map((r) => r[k]), nv = N.map((r) => r[k]);
  console.log(`${k.padEnd(7)} raises: 5th ${q(pv, 0.05).toFixed(2)} median ${q(pv, 0.5).toFixed(2)} 95th ${q(pv, 0.95).toFixed(2)} (n ${pv.filter((v) => v !== null).length}) | non-raises: 5th ${q(nv, 0.05).toFixed(2)} median ${q(nv, 0.5).toFixed(2)} 95th ${q(nv, 0.95).toFixed(2)} (n ${nv.filter((v) => v !== null).length})`);
}
