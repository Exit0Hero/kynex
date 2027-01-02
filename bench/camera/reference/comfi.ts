// COMFI (Zenodo 18163808, CC BY 4.0): laboratory joint centres and joint angles beside video from 4 cameras, 40 pictures a second, one row per picture.
// Turns the laboratory centres into the same body-point frame the app's pose model gives (camera axes: right, down, away), so one formula can be run on both.
import { existsSync, readFileSync } from "node:fs";
import type { PoseFrame } from "../../../lib/motion-experimental/src/types.ts";
type V = { x: number; y: number; z: number };
const csv = (f: string) => { const L = readFileSync(f, "utf8").trim().split(/\r?\n/).map((l) => l.split(",")), h = L[0]!.map((s) => s.replace(/\[.*/, "")); return L.slice(1).map((r) => Object.fromEntries(h.map((k, i) => [k, r[i] === "" ? NaN : +r[i]!]))); };
const yamlRows = (s: string) => [...s.matchAll(/- \[([^\]]+)\]/g)].map((m) => m[1]!.split(",").map(Number));
export function camera(dir: string, person: string, cam: number) {
  const e = readFileSync(`${dir}/cam_params/${person}/extrinsics/cam_to_world/camera_${cam}/camera_${cam}_extrinsics.yaml`, "utf8"), i = readFileSync(`${dir}/cam_params/${person}/intrinsics/camera_${cam}_intrinsics.yaml`, "utf8");
  const K = i.match(/K:[\s\S]*?data: \[([\s\S]*?)\]/)![1]!.split(",").map(Number);
  return { R: yamlRows(e), t: e.match(/translation_vector: \[([^\]]+)\]/)![1]!.split(",").map(Number), fx: K[0]!, cx: K[2]!, fy: K[4]!, cy: K[5]! };
}
export type Lab = { frames: PoseFrame[]; angles: Record<string, number>[]; facing: number[] };
/** view: whose camera to place the person in (marker-only use; person 4162 has no single camera file). */
/** facing: degrees between the person's front and the camera (0 = facing it, 90 = side-on, + = the person's left side nearer). */
export function lab(dir: string, person: string, task: string, cam: number, view = person): Lab | null {
  const d = `${dir}/mocap/aligned/${person}/${task}`; if (!existsSync(`${d}/joint_center_positions.csv`) || !existsSync(`${d}/joint_angles.csv`)) return null;
  const C = camera(dir, view, cam), facing: number[] = [];
  const toCam = (r: Record<string, number>, n: string): V => { const p = ["X", "Y", "Z"].map((a, k) => r[`${n}_${a}`]! / 1000 - C.t[k]!), q = [0, 1, 2].map((k) => C.R[0]![k]! * p[0]! + C.R[1]![k]! * p[1]! + C.R[2]![k]! * p[2]!); return { x: q[0]!, y: q[1]!, z: q[2]! }; };
  const frames = csv(`${d}/joint_center_positions.csv`).map((r, k) => {
    const g = (n: string) => toCam(r, n), nk = g("Neck"), lh = g("Left_Hip"), rh = g("Right_Hip"), w: V[] = Array.from({ length: 33 }, () => ({ x: nk.x, y: nk.y - 0.15, z: nk.z }));
    (["Left", "Right"] as const).forEach((S, o) => { for (const [i, n] of [[11, "Shoulder"], [13, "Elbow"], [15, "Wrist"], [17, "Wrist"], [19, "Wrist"], [21, "Wrist"], [23, "Hip"], [25, "Knee"], [27, "Ankle"], [29, "Heel"], [31, "Big_Toe"]] as const) w[i + o] = g(`${S}_${n}`); });
    const m = { x: (lh.x + rh.x) / 2, y: (lh.y + rh.y) / 2, z: (lh.z + rh.z) / 2 };
    // front = down x left, in the level plane of the camera; the camera sits towards -m
    const fx = lh.z - rh.z, fz = -(lh.x - rh.x), a = (Math.atan2(fx, fz) - Math.atan2(-m.x, -m.z)) * (180 / Math.PI); facing.push(((a + 540) % 360) - 180);
    return { t: k * 25, aspect: 1280 / 720, world: w.map((v) => ({ x: v.x - m.x, y: v.y - m.y, z: v.z - m.z, visibility: 0.99 })), image: w.map((v) => ({ x: (C.fx * v.x / v.z + C.cx) / 1280, y: (C.fy * v.y / v.z + C.cy) / 720, z: (v.z - m.z) * C.fx / m.z / 1280, visibility: 0.99, presence: 0.99 })) } as unknown as PoseFrame;
  });
  return { frames, angles: csv(`${d}/joint_angles.csv`), facing };
}
