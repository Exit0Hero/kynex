/**
 * Can the camera measure lunge geometry reliably? (26 Dec 2026, owner: "establish whether the camera can reliably measure
 * foot spacing, back-knee height, joint angles and relevant compensatory movements. Do not assign clinical thresholds.")
 *
 *   node bench/camera/lunge-geometry.ts <primary dir> <retest dir> [id ...]
 *
 * Measures each lunge at its bottom (the frame where the most-bent knee is smallest, found from the points, not from the
 * counting engine). Front and back leg are decided by position (the ankle further along the facing direction is the
 * front one), so a left/right label swap by the pose model does not change which leg is called front.
 *
 * Reliability, three ways, none of them an accuracy claim (accuracy needs an independent reference, see the doc):
 *   seen     share of bottoms where every point the measure needs is reliably seen (visibility >= 0.5)
 *   retest   |difference| between two independent runs of the pose model on the SAME frames (primary vs retest dir,
 *            e.g. one-person and two-person extraction: different input crop, same video)
 *   hold     spread (max - min) over the 5 frames (about 0.3 s) around the bottom, where the body is nearly still
 * Lengths are in torso lengths (shoulder centre to hip centre in the picture, clip median), so they do not depend on the
 * distance to the camera. Angles in degrees. Engineering values, never clinical findings; no thresholds.
 */
import { readFileSync, existsSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { unpackDiagFrame } from "../../lib/motion-experimental/src/replay.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";

type F = PoseFrame | null;
const VIS = 0.5;
const load = (f: string): { fps: number; frames: F[] } => {
  const d = JSON.parse(gunzipSync(readFileSync(f)).toString());
  return { fps: d.fps ?? 15, frames: d.frames.map((a: number[]) => (a.length > 1 ? unpackDiagFrame(a) : null)) };
};
const seen = (f: F, ...js: number[]) => !!f && js.every((j) => (f.image[j]?.visibility ?? 0) >= VIS);
const P = (f: PoseFrame, j: number) => ({ x: f.image[j]!.x * f.aspect, y: f.image[j]!.y });
const W = (f: PoseFrame, j: number) => f.world[j]!;
const ang2 = (a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }) => {
  const u = { x: a.x - b.x, y: a.y - b.y }, v = { x: c.x - b.x, y: c.y - b.y };
  return (Math.acos(Math.max(-1, Math.min(1, (u.x * v.x + u.y * v.y) / (Math.hypot(u.x, u.y) * Math.hypot(v.x, v.y))))) * 180) / Math.PI;
};
const ang3 = (a: { x: number; y: number; z: number }, b: typeof a, c: typeof a) => {
  const u = [a.x - b.x, a.y - b.y, a.z - b.z], v = [c.x - b.x, c.y - b.y, c.z - b.z];
  const d = u[0]! * v[0]! + u[1]! * v[1]! + u[2]! * v[2]!;
  return (Math.acos(Math.max(-1, Math.min(1, d / (Math.hypot(...u) * Math.hypot(...v))))) * 180) / Math.PI;
};
const med = (a: number[]) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)]! : NaN; };
const q = (a: number[], p: number) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))]! : NaN; };
const LH = 23, RH = 24, LK = 25, RK = 26, LA = 27, RA = 28, LHE = 29, RHE = 30, LT = 31, RT = 32, LS = 11, RS = 12, NOSE = 0;

/** Facing direction in the picture: +1 = towards larger x. From the nose against the shoulder centre (label-free). */
const facing = (f: PoseFrame) => Math.sign(P(f, NOSE).x - (P(f, LS).x + P(f, RS).x) / 2) || 1;
const torso = (f: F) => (seen(f, LS, RS, LH, RH) ? Math.hypot((P(f!, LS).x + P(f!, RS).x - P(f!, LH).x - P(f!, RH).x) / 2, (P(f!, LS).y + P(f!, RS).y - P(f!, LH).y - P(f!, RH).y) / 2) : NaN);
const bentKnee = (f: F) => {
  const v: number[] = [];
  if (seen(f, LH, LK, LA)) v.push(ang2(P(f!, LH), P(f!, LK), P(f!, LA)));
  if (seen(f, RH, RK, RA)) v.push(ang2(P(f!, RH), P(f!, RK), P(f!, RA)));
  return v.length ? Math.min(...v) : NaN;
};

type Meas = Record<string, number>;
const NEEDS: Record<string, number[]> = {
  spacing: [LA, RA], spacing3d: [LA, RA],
  backKneeHeight: [LK, RK, LA, RA, LHE, RHE, LT, RT], backKneeHeight3d: [LK, RK, LA, RA, LHE, RHE],
  frontKnee: [LH, RH, LK, RK, LA, RA], frontKnee3d: [LH, RH, LK, RK, LA, RA],
  backKnee: [LH, RH, LK, RK, LA, RA], backKnee3d: [LH, RH, LK, RK, LA, RA],
  trunkLean: [LS, RS, LH, RH], kneePastToes: [LK, RK, LA, RA, LT, RT],
};
const NAMES = Object.keys(NEEDS);

/** Every measure at one frame (NaN where its points are not reliably seen). T = clip torso length. */
function measure(f: F, T: number): Meas {
  const m: Meas = Object.fromEntries(NAMES.map((n) => [n, NaN]));
  if (!f || !seen(f, LA, RA, NOSE, LS, RS)) return m;
  const dir = facing(f);
  const lFront = P(f, LA).x * dir > P(f, RA).x * dir;
  const [FH, FK, FA, FHE, FT] = lFront ? [LH, LK, LA, LHE, LT] : [RH, RK, RA, RHE, RT];
  const [BH, BK, BA, BHE] = lFront ? [RH, RK, RA, RHE] : [LH, LK, LA, LHE];
  const ok = (n: string) => seen(f, ...NEEDS[n]!);
  if (ok("spacing")) m.spacing = Math.abs(P(f, FA).x - P(f, BA).x) / T;
  if (ok("spacing3d")) m.spacing3d = Math.hypot(W(f, FA).x - W(f, BA).x, W(f, FA).z - W(f, BA).z);
  if (ok("backKneeHeight")) {
    const floor = Math.max(P(f, FHE).y, P(f, FT).y, P(f, FA).y);
    m.backKneeHeight = (floor - P(f, BK).y) / T;
  }
  if (ok("backKneeHeight3d")) m.backKneeHeight3d = W(f, FHE).y - W(f, BK).y; // world y points down
  if (ok("frontKnee")) m.frontKnee = ang2(P(f, FH), P(f, FK), P(f, FA));
  if (ok("frontKnee3d")) m.frontKnee3d = ang3(W(f, FH), W(f, FK), W(f, FA));
  if (ok("backKnee")) m.backKnee = ang2(P(f, BH), P(f, BK), P(f, BA));
  if (ok("backKnee3d")) m.backKnee3d = ang3(W(f, BH), W(f, BK), W(f, BA));
  if (ok("trunkLean")) {
    const s = { x: (P(f, LS).x + P(f, RS).x) / 2, y: (P(f, LS).y + P(f, RS).y) / 2 }, h = { x: (P(f, LH).x + P(f, RH).x) / 2, y: (P(f, LH).y + P(f, RH).y) / 2 };
    m.trunkLean = (Math.atan2((s.x - h.x) * dir, h.y - s.y) * 180) / Math.PI; // + = leaning forward
  }
  if (ok("kneePastToes")) m.kneePastToes = ((P(f, FK).x - P(f, FT).x) * dir) / T;
  void BHE;
  return m;
}

/** Lunge bottoms: local minima of the most-bent knee below 120 degrees, at least 1.2 s apart. */
function bottoms(fr: F[], fps: number): number[] {
  const k = fr.map(bentKnee);
  const out: number[] = [];
  const gap = Math.round(1.2 * fps), w = Math.round(0.4 * fps);
  for (let i = w; i < k.length - w; i++) {
    if (!(k[i]! < 120)) continue;
    let isMin = true;
    for (let o = -w; o <= w && isMin; o++) if (o && k[i + o]! < k[i]!) isMin = false;
    if (!isMin) continue;
    if (out.length && i - out.at(-1)! < gap) { if (k[i]! < k[out.at(-1)!]!) out[out.length - 1] = i; continue; }
    out.push(i);
  }
  return out;
}

const [dA, dB, ...idArgs] = process.argv.slice(2);
const ids = idArgs.length ? idArgs : ["dr-lunges-1", "dr-lunges-2", "dr-lunges-3", "dr-lunges-4", "dr-lunges-5", "dr-lunges-6", "dr-lunges-7", "dr-lunges-8", "dr-lunges-9", "dr-lunges-10", "dr-lunges-11", "dr-lunges-12", "dr-lunges-13", "own-ex-9", "own-ex-1"];
const all: { id: string; m: Meas; retest: Meas; hold: Meas }[] = [];
for (const id of ids) {
  const fa = `${dA}/${id}.pf.json.gz`, fb = `${dB}/${id}.pf.json.gz`;
  if (!existsSync(fa) || !existsSync(fb)) continue;
  const A = load(fa), B = load(fb);
  const T = med(A.frames.map(torso));
  if (!Number.isFinite(T)) continue;
  for (const i of bottoms(A.frames, A.fps)) {
    const m = measure(A.frames[i] ?? null, T);
    const mb = measure(B.frames[i] ?? null, T);
    const win = [-2, -1, 0, 1, 2].map((o) => measure(A.frames[i + o] ?? null, T));
    const retest: Meas = {}, hold: Meas = {};
    for (const n of NAMES) {
      retest[n] = Math.abs(m[n]! - mb[n]!);
      const v = win.map((x) => x[n]!);
      hold[n] = v.every(Number.isFinite) ? Math.max(...v) - Math.min(...v) : NaN;
    }
    all.push({ id, m, retest, hold });
  }
}

const fmt = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : "–");
const UNIT: Record<string, string> = { spacing: "torso", spacing3d: "m", backKneeHeight: "torso", backKneeHeight3d: "m", frontKnee: "deg", frontKnee3d: "deg", backKnee: "deg", backKnee3d: "deg", trunkLean: "deg", kneePastToes: "torso" };
console.log(`Lunge bottoms: ${all.length} in ${new Set(all.map((r) => r.id)).size} clips (primary ${dA}, retest ${dB})`);
console.log("| measure | unit | seen | value median (10-90 %) | retest median / 90 % | hold median / 90 % |");
console.log("|---|---|---|---|---|---|");
for (const n of NAMES) {
  const v = all.map((r) => r.m[n]!), rt = all.map((r) => r.retest[n]!), h = all.map((r) => r.hold[n]!);
  const d = UNIT[n] === "deg" ? 0 : 2;
  console.log(`| ${n} | ${UNIT[n]} | ${Math.round((100 * v.filter(Number.isFinite).length) / all.length)} % | ${fmt(med(v), d)} (${fmt(q(v, 0.1), d)} to ${fmt(q(v, 0.9), d)}) | ${fmt(med(rt), d)} / ${fmt(q(rt, 0.9), d)} | ${fmt(med(h), d)} / ${fmt(q(h, 0.9), d)} |`);
}
if (process.argv.includes("--per") || true) {
  console.log("\nPer clip (medians at the bottoms):");
  for (const id of [...new Set(all.map((r) => r.id))]) {
    const rs = all.filter((r) => r.id === id);
    console.log(`${id.padEnd(13)} n=${rs.length} ` + NAMES.map((n) => `${n}=${fmt(med(rs.map((r) => r.m[n]!)), UNIT[n] === "deg" ? 0 : 2)}`).join(" "));
  }
}
