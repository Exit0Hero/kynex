// DEVELOPMENT ONLY: why did a neck rep count? Runs one clip through the same patient path as eval-videos.ts and, for
// every counted rep (full or partial), prints head and trunk measurements at the start, peak and end, plus their
// range during the rep. Used to find the cause of each false rep (23 Dec 2026, head-and-shoulders investigation).
// usage: node bench/camera/neck-why.ts <exercise id> <clip.pf.json.gz>   (HEAD_FRAMING=1 for head-and-shoulders mode)
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { getExercise } from "../../lib/motion-experimental/src/exercises/index.ts";
import { unpackDiagFrame } from "../../lib/motion-experimental/src/replay.ts";
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { ExerciseTracker, framingFor, headFramingEligible } from "../../lib/motion-experimental/src/tracker.ts";
import { START_FOOT_ROOM } from "../../lib/motion-experimental/src/framing.ts";
import { img, tilt, wld, wrap, yaw } from "../../lib/motion-experimental/src/geometry.ts";
import { LM } from "../../lib/motion-experimental/src/landmarks.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";
import { PoseIntegrity } from "../../artifacts/web/src/lib/pose-integrity.ts";
import { resetDisplay, type Stamp } from "../../artifacts/web/src/lib/camera-continuity.ts";
import { SubjectContinuity } from "../../artifacts/web/src/lib/subject-continuity.ts";

const HEAD = process.env.HEAD_FRAMING === "1";
const [ex, path] = process.argv.slice(2);
const def = getExercise(ex ?? "");
if (!def || !path) throw new Error("usage: neck-why.ts <exercise> <clip.pf.json.gz>");
const j = JSON.parse(gunzipSync(readFileSync(path)).toString()) as { frames: number[][]; extra?: Record<string, number[][]> };
const head = HEAD && headFramingEligible(def);
const subject = new SubjectContinuity({ multiple: "continuity", anchor: head ? "head-shoulders" : "torso" });
const integrity = new PoseIntegrity(), sm = new PoseSmoother({ keepUnsmoothed: true } as never);
const tr = new ExerciseTracker(def, { placement: true, resetCycleOnReacquisition: true, framing: head ? "head" : framingFor(def), startFootRoom: START_FOOT_ROOM, peakRefinement: true } as never);

/** Measurements of one frame. Angles in degrees; 2D ratios are unitless. */
export function feats(f: PoseFrame) {
  const lE = img(f, LM.leftEar), rE = img(f, LM.rightEar), n = img(f, LM.nose), lS = img(f, LM.leftShoulder), rS = img(f, LM.rightShoulder);
  const shW = Math.hypot(lS.x - rS.x, lS.y - rS.y), earW = Math.hypot(lE.x - rE.x, lE.y - rE.y);
  const shMid = { x: (lS.x + rS.x) / 2, y: (lS.y + rS.y) / 2 }, earMid = { x: (lE.x + rE.x) / 2, y: (lE.y + rE.y) / 2 };
  const v = (i: number) => f.image[i]?.visibility ?? 0;
  const earsYaw = yaw(wld(f, LM.leftEar), wld(f, LM.rightEar)), shYaw = yaw(wld(f, LM.leftShoulder), wld(f, LM.rightShoulder));
  return {
    earsYaw, // what neck rotation measures today (world ears)
    shYaw, // trunk turn (world shoulders)
    neckYaw: wrap(earsYaw - shYaw), // head turn relative to the trunk
    nose2d: (n.x - earMid.x) / (earW / 2 || NaN), // 2D: nose offset between the ears (about sin of the turn)
    earW: earW / shW, // 2D: ear spacing over shoulder width (shrinks as the head turns)
    tilt: tilt(lE, rE) - tilt(lS, rS), // what neck side bend measures today
    shTilt: tilt(lS, rS), // shoulder line against the image horizontal (lying down, leaning)
    upright: Math.atan2(n.x - shMid.x, shMid.y - n.y) * (180 / Math.PI), // shoulder-mid to nose against vertical
    pitch: (shMid.y - n.y) / shW, // nose height above the shoulders (drops when the head nods or rolls forward)
    visL: v(LM.leftEar), visR: v(LM.rightEar), visN: v(LM.nose),
    // nearest visible hand (wrist or index finger) to the nose, in shoulder widths (9 = no hand seen)
    hand: Math.min(9, ...[LM.leftWrist, LM.rightWrist, LM.leftIndex, LM.rightIndex].filter((i) => v(i) >= 0.5).map((i) => { const p = img(f, i); return Math.hypot(p.x - n.x, p.y - n.y) / shW; })),
    shW, // shoulder width in the image (falls as the trunk turns or moves away)
  };
}
type F = ReturnType<typeof feats>;
const rows: { t: number; f: F }[] = [];
let previous: Stamp | null = null;
for (const [fi, a] of j.frames.entries()) {
  if (a.length <= 1) { subject.select([]); tr.miss(); continue; }
  const chosen = subject.select([unpackDiagFrame(a), ...(j.extra?.[fi] ?? []).map((e) => unpackDiagFrame(e))]);
  if (!chosen) { tr.miss(); continue; }
  let raw = subject.needsReadiness ? { ...chosen, reacquired: true } : chosen;
  if (raw.reacquired) integrity.reset();
  if (resetDisplay(previous, raw, raw.reacquired)) sm.reset();
  previous = { t: raw.t, aspect: raw.aspect };
  raw = integrity.apply(raw);
  const fr = sm.apply(raw);
  tr.update(fr);
  rows.push({ t: fr.t, f: feats(fr) });
}
// FACE_DIR: Face Landmarker angles (<id>.face.json.gz from extract-batch.mjs TASK=face), matched by time.
const faceFile = process.env.FACE_DIR ? `${process.env.FACE_DIR}/${path.split(/[\\/]/).pop()!.replace(".pf.json.gz", ".face.json.gz")}` : null;
const face = faceFile ? (JSON.parse(gunzipSync(readFileSync(faceFile)).toString()) as { frames: number[][] }).frames : [];
const fin = tr.finish() as unknown as { reps: R[]; uncertain?: R[] };
type R = { startMs: number; endMs: number; peakMs?: number; full: boolean; peak: number; side?: string; uncertainReason?: string };
const res = { reps: [...fin.reps, ...(fin.uncertain ?? [])].sort((a, b) => a.startMs - b.startMs) };
const at = (t: number) => rows.reduce((b, r) => (Math.abs(r.t - t) < Math.abs(b.t - t) ? r : b), rows[0]!).f;
const r1 = (x: number) => (Number.isFinite(x) ? (Math.abs(x) < 10 ? x.toFixed(2) : x.toFixed(0)) : "-");
const keys = ["earsYaw", "shYaw", "neckYaw", "nose2d", "earW", "tilt", "shTilt", "upright", "pitch", "visL", "visR", "hand", "shW"] as const;
console.log(`# ${ex} ${path.split(/[\\/]/).pop()} ${HEAD ? "(head-and-shoulders)" : "(today)"}: ${res.reps.length} reps`);
console.log(["rep", "when", ...keys].join("\t"));
for (const [i, r] of res.reps.entries()) {
  const pk = r.peakMs ?? (r.startMs + r.endMs) / 2;
  const win = rows.filter((x) => x.t >= r.startMs && x.t <= r.endMs);
  const name = `${i + 1} ${r.uncertainReason ? "UNCONFIRMED" : r.full ? "full" : "part"} ${r.side ?? ""} peak ${Math.round(r.peak)}`;
  if (face.length) {
    const fw = face.filter((x) => x[0]! >= r.startMs && x[0]! <= r.endMs), got = fw.filter((x) => x.length > 1);
    const yawAbs = got.map((x) => Math.abs(x[1]!)), roll = got.map((x) => Math.abs(x[3]!));
    console.log([name, "face", `found ${Math.round((100 * got.length) / Math.max(1, fw.length))}%`, `max |yaw| ${yawAbs.length ? Math.max(...yawAbs).toFixed(0) : "-"}`, `max |roll| ${roll.length ? Math.max(...roll).toFixed(0) : "-"}`].join("\t"));
  }
  for (const [w, f] of [["start", at(r.startMs)], ["peak", at(pk)], ["end", at(r.endMs)]] as const) console.log([name, `${w} ${(pk / 1000).toFixed(1)}s`, ...keys.map((k) => r1(f[k]))].join("\t"));
  console.log([name, "range", ...keys.map((k) => { const v = win.map((x) => x.f[k]).filter(Number.isFinite); return v.length ? `${r1(Math.min(...v))}..${r1(Math.max(...v))}` : "-"; })].join("\t"));
}
