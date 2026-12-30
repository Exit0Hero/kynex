/**
 * A 3D body with KNOWN neck angles, filmed by a perspective camera. Own matrix maths on purpose (none of the engine's),
 * so a sign or order mistake in the engine shows. Anatomical frame: x left, y up, z forward; patient faces the camera.
 */
import { LM, type Point3, type PoseFrame } from "../src/index.ts";

export type V = [number, number, number];
type M = [V, V, V];
const D = Math.PI / 180;
const mv = (m: M, v: V): V => m.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]) as V;
const mm = (a: M, b: M): M => a.map((r) => [0, 1, 2].map((c) => r[0] * b[0]![c]! + r[1] * b[1]![c]! + r[2] * b[2]![c]!)) as M;
const rx = (d: number): M => [[1, 0, 0], [0, Math.cos(d * D), -Math.sin(d * D)], [0, Math.sin(d * D), Math.cos(d * D)]];
const ry = (d: number): M => [[Math.cos(d * D), 0, Math.sin(d * D)], [0, 1, 0], [-Math.sin(d * D), 0, Math.cos(d * D)]];
const rz = (d: number): M => [[Math.cos(d * D), -Math.sin(d * D), 0], [Math.sin(d * D), Math.cos(d * D), 0], [0, 0, 1]];
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
/** left bend +, flexion +, left turn +. */
export interface Turn { roll?: number; pitch?: number; yaw?: number }
const turn = (t: Turn): M => mm(mm(ry(t.yaw ?? 0), rx(t.pitch ?? 0)), rz(-(t.roll ?? 0)));

export interface Shot {
  neck?: Turn; torso?: Turn;
  /** Both, left or right shoulder raised, metres. */
  shrug?: { left?: number; right?: number };
  /** Head pushed forward without tilting, metres. */
  forward?: number;
  /** The person's own resting head posture. */
  posture?: Turn;
  /** Body turned to picture left: at 90 the patient's left side is toward the camera. */
  facing?: number;
  distance?: number; cameraRoll?: number; hide?: number[]; noise?: () => number; visibility?: number; mirrored?: boolean;
}
const NECK: V = [0, 0, 0];
const HEAD: Record<number, V> = { [LM.nose]: [0, -0.02, 0.11], [LM.leftEye]: [0.032, 0.03, 0.085], [LM.rightEye]: [-0.032, 0.03, 0.085], [LM.leftEar]: [0.075, 0, 0], [LM.rightEar]: [-0.075, 0, 0] };

export function shoot(t: number, s: Shot = {}): { frame: PoseFrame; face: number[] } {
  const body = ry(-(s.facing ?? 0)), torso = mm(body, turn(s.torso ?? {}));
  const head = mm(mm(torso, turn(s.neck ?? {})), turn(s.posture ?? {}));
  const hips: V = [0, -0.48, 0];
  const onTorso = (p: V) => add(hips, mv(torso, add(p, [0, 0.48, 0])));
  const pts = new Map<number, V>();
  pts.set(LM.leftShoulder, onTorso([0.19, s.shrug?.left ?? 0, 0]));
  pts.set(LM.rightShoulder, onTorso([-0.19, s.shrug?.right ?? 0, 0]));
  pts.set(LM.leftHip, add(hips, mv(body, [0.11, 0, 0])));
  pts.set(LM.rightHip, add(hips, mv(body, [-0.11, 0, 0])));
  const top = add(onTorso(add(NECK, [0, 0, s.forward ?? 0])), mv(mm(torso, turn(s.neck ?? {})), [0, 0.17, 0.02]));
  for (const [i, p] of Object.entries(HEAD)) pts.set(Number(i), add(top, mv(head, p)));
  const aspect = 3 / 4, dist = s.distance ?? 1.4, f = 1.1, cam = rz(s.cameraRoll ?? 0);
  const image: Point3[] = [], world: Point3[] = [];
  const n = s.noise ?? (() => 0);
  for (let i = 0; i < 33; i++) {
    const p = pts.get(i);
    if (!p) { image.push({ x: 0, y: 0, z: 0, visibility: 0 }); world.push({ x: 0, y: 0, z: 0, visibility: 0 }); continue; }
    const c = mv(cam, [p[0], p[1] + 0.1, p[2]]), z = dist - c[2];
    const vis = s.hide?.includes(i) ? 0.05 : (s.visibility ?? 0.97);
    image.push({ x: 0.5 + ((f * c[0]) / z + n()) / aspect, y: 0.5 - (f * c[1]) / z + n(), z: 0, visibility: vis });
    const w = mv(cam, [p[0], p[1] + 0.48, p[2]]);
    world.push({ x: w[0], y: -w[1], z: -w[2], visibility: vis });
  }
  const h = mm(cam, head);
  let face = [h[0][0], h[1][0], h[2][0], 0, h[0][1], h[1][1], h[2][1], 0, h[0][2], h[1][2], h[2][2], 0, 0, 0, -dist * 100, 1];
  let frame: PoseFrame = { t, image, world, aspect };
  if (s.mirrored) {
    const pairs = [[2, 5], [7, 8], [11, 12], [23, 24]] as const;
    const flip = (v: Point3[], x: (n: number) => number) => { const o = v.map((q) => ({ ...q, x: x(q.x) })); for (const [a, b] of pairs) [o[a], o[b]] = [o[b]!, o[a]!]; return o; };
    frame = { ...frame, image: flip(image, (x) => 1 - x), world: flip(world, (x) => -x) };
    // Mirror the head: M R M with M = diag(-1, 1, 1).
    face = face.map((v, i) => ([1, 2, 4, 8].includes(i) ? -v : v));
  }
  return { frame, face };
}
export function noiseOf(seed: number, size: number): () => number {
  let a = seed;
  const u = () => ((a = (a * 1664525 + 1013904223) % 4294967296), (a + 0.5) / 4294967296);
  return () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u()) * size;
}
