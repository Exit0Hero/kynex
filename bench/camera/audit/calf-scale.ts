// Calf-raise measurement audit (27 Dec 2026): for each movement the engine recorded, how the ankle-rise reading in cm
// splits into (a) the ankle's rise in the picture and (b) the picture-to-cm scale (image torso length vs model torso
// length). Shows whether knee bend or trunk lean inflates the cm reading through the scale. Development only.
//   node bench/camera/audit/calf-scale.ts <poses.pf.json.gz> <moves.jsonl> <clip id> [rest from-to s | auto]
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { unpackDiagFrame } from "../../../lib/motion-experimental/src/replay.ts";
import { img, torso2, torso3, nearSide } from "../../../lib/motion-experimental/src/geometry.ts";
import { LM } from "../../../lib/motion-experimental/src/landmarks.ts";

const [file, movesFile, clip, restSpan = "2-4"] = process.argv.slice(2) as [string, string, string, string?];
const j = JSON.parse(gunzipSync(readFileSync(file)).toString()) as { fps: number; frames: number[][] };
const [r0, r1] = (restSpan === "auto" ? "0-0" : restSpan!).split("-").map(Number) as [number, number];
const frames = j.frames.map((a, i) => ({ t: i / j.fps, f: unpackDiagFrame(a) }));
const ang = (a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }) => {
  const v = [a.x - b.x, a.y - b.y], w = [c.x - b.x, c.y - b.y];
  return (Math.acos((v[0]! * w[0]! + v[1]! * w[1]!) / Math.hypot(v[0]!, v[1]!) / Math.hypot(w[0]!, w[1]!)) * 180) / Math.PI;
};
const med = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s[s.length >> 1] ?? NaN; };
// "auto": standing = frames whose ankle is within 0.4 % of picture height of its lowest steady level (95th percentile),
// because a person may already be raised when a clip starts (own-ex-2).
const near0 = nearSide(frames[Math.floor(frames.length / 2)]!.f);
const ys = frames.map((x) => img(x.f, LM[`${near0}Ankle`]).y).sort((a, b) => a - b);
const floorY = ys[Math.floor(ys.length * 0.95)]!;
const rest = restSpan === "auto" ? frames.filter((x) => Math.abs(img(x.f, LM[`${near0}Ankle`]).y - floorY) < 0.004) : frames.filter((x) => x.t >= r0 && x.t <= r1);
const side = near0;
const A = LM[`${side}Ankle`], H = LM[`${side}Heel`], K = LM[`${side}Knee`], Hp = LM[`${side}Hip`];
const ankle0 = med(rest.map((x) => img(x.f, A).y)), heel0 = med(rest.map((x) => img(x.f, H).y)), knee0 = med(rest.map((x) => img(x.f, K).y));
const scale0 = med(rest.map((x) => (torso3(x.f) / torso2(x.f)) * 100));
console.log(`${clip}: near side ${side}; standing scale ${scale0.toFixed(0)} cm per picture unit (torso)`);
console.log("movement            outcome              engine cm | ankle rise: scale now / standing scale = cm at standing scale | heel rise (cm, standing scale) | knee rise | knee angle | trunk in picture vs standing");
const moves = readFileSync(movesFile, "utf8").trim().split("\n").map((l) => JSON.parse(l)).filter((m) => m.clip === clip);
for (const m of moves) {
  const inMove = frames.filter((x) => x.t >= m.start - 0.05 && x.t <= m.end + 0.05);
  if (!inMove.length) continue;
  const peak = inMove.reduce((a, b) => (img(b.f, A).y < img(a.f, A).y ? b : a));
  const rise = ankle0 - img(peak.f, A).y, scale = (torso3(peak.f) / torso2(peak.f)) * 100;
  const tr = torso2(peak.f) / med(rest.map((x) => torso2(x.f)));
  console.log(`${String(m.start).padStart(5)}-${String(m.end).padEnd(5)}s ${m.outcome.padEnd(20)} ${String(m.peak).padStart(5)} | ${(rise * scale).toFixed(1)} cm: ${scale.toFixed(0)} / ${scale0.toFixed(0)} = ${(rise * scale0).toFixed(1)} cm | ${((heel0 - img(peak.f, H).y) * scale0).toFixed(1)} | ${((knee0 - img(peak.f, K).y) * scale0).toFixed(1)} | ${ang(img(peak.f, Hp), img(peak.f, K), img(peak.f, A)).toFixed(0)}° | ${(tr * 100).toFixed(0)} % (t ${peak.t.toFixed(2)} s)`);
}
