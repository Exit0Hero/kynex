// Body points of the prehabilitation dataset (Zenodo 19866202, CC BY 4.0), read with MediaPipe Pose Full by its authors. Only 3D points were published, so the picture
// is re-made here: seen straight on, feet on the floor line. No lens effect, no hidden joints, no cut-off feet: good for telling movements apart, not for camera quality.
import { readFileSync } from "node:fs";
import type { PoseFrame } from "../../../lib/motion-experimental/src/types.ts";
export function prehab(dir: string, from = 0, to = Infinity, turnDeg = 0): PoseFrame[] {
  const lines = (f: string) => readFileSync(`${dir}/${f}`, "utf8").trim().split("\n").slice(1), T = lines("camera_timestamps.csv").map((l) => +l.split(",")[1]!), out: PoseFrame[] = [];
  const r = (turnDeg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  for (const l of lines("world_landmarks.csv")) {
    const v = l.trim().split(",").map(Number), t = T[v[0]!]! - T[0]!; if (v.length !== 100 || !v.every(Number.isFinite) || !(t >= from && t <= to)) continue;
    const world = Array.from({ length: 33 }, (_, i) => { const x = v[1 + 3 * i]!, y = v[2 + 3 * i]!, z = v[3 + 3 * i]!; return { x: x * c + z * s, y, z: z * c - x * s, visibility: 0.99 }; });
    const floor = Math.max(...[27, 28, 29, 30, 31, 32].map((i) => world[i]!.y)), H = 2.4, aspect = 0.75;
    out.push({ t: (t - from) * 1000, aspect, world, image: world.map((p) => ({ x: 0.5 + p.x / H / aspect, y: 0.88 + (p.y - floor) / H, z: p.z / H / aspect, visibility: 0.99 })) });
  }
  return out;
}
/** Seconds of each movement, by eye from stick-figure strips before any counter was run. Same routine for everyone. */
export const ROUTINE: Record<string, Record<string, [number, number]>> = {
  subject_00: { "arms out to the side": [32, 47], punches: [88, 120], "side leg raise": [130, 164], marching: [168, 195.5], standing: [196, 229], "step and punch": [261, 290], "foot behind": [303, 327], "squat, arms up": [341, 364], "side step": [369, 401], "star arms and step": [408, 437] },
  subject_01: { "arms out to the side": [25, 43], punches: [72, 101], "side leg raise": [102, 130], marching: [136, 159], standing: [159, 184], "step and punch": [185, 209], "foot behind": [213, 250], "squat, arms up": [256, 278], "side step": [282, 310], "star arms and step": [317, 355] },
  subject_02: { "arms out to the side": [27, 46], punches: [67, 106], "side leg raise": [117, 149], marching: [150, 179.5], standing: [180, 212], "step and punch": [218, 253], "foot behind": [267, 310], "squat, arms up": [314, 346] },
  subject_03: { "arms out to the side": [23, 38], punches: [58, 84], "side leg raise": [85, 114], marching: [117, 137.5], standing: [138, 166], "step and punch": [167, 193], "foot behind": [202, 231], "squat, arms up": [242, 262], "side step": [269, 291], "star arms and step": [298, 329] },
  subject_04: { "arms out to the side": [22, 40], punches: [57, 83], "side leg raise": [83, 117], marching: [117, 144.5], standing: [145, 166], "step and punch": [167, 199], "foot behind": [205, 241], "squat, arms up": [244, 271], "side step": [272, 303], "star arms and step": [304, 349] },
  subject_05: { "arms out to the side": [27, 48], punches: [75, 105], "side leg raise": [105, 142], marching: [142, 168.5], standing: [170, 188], "step and punch": [189, 215], "foot behind": [215, 248], "squat, arms up": [250, 272], "side step": [277, 310], "star arms and step": [315, 351] },
  subject_06: { "arms out to the side": [27, 48], punches: [75, 110], "side leg raise": [113, 143], marching: [144, 164], standing: [166, 195], "step and punch": [196, 234], "foot behind": [242, 274], "squat, arms up": [275, 298], "side step": [303, 328], "star arms and step": [332, 366] },
  // Labelled and run once, after the rule was frozen in a28eefd6. No longer unseen.
  subject_07: { "arms out to the side": [19, 36], punches: [55, 78], "side leg raise": [78, 97.5], marching: [97, 117], standing: [117, 129], "step and punch": [130, 155], "foot behind": [155, 177], "squat, arms up": [178, 200], "side step": [203, 220], "star arms and step": [223, 257] },
  subject_08: { "arms out to the side": [28, 45], punches: [70, 99], "side leg raise": [103, 138], marching: [138.5, 165.5], standing: [167, 195], "step and punch": [211, 226], "squat, arms up": [269, 294], "side step": [311, 334], "star arms and step": [340, 370] },
  subject_09: { "arms out to the side": [22, 36], punches: [56, 86], "side leg raise": [92, 114], marching: [114.5, 140], standing: [140, 160], "step and punch": [164, 190], "foot behind": [193, 214], "squat, arms up": [223, 243], "side step": [248, 273], "star arms and step": [274, 311] },
  subject_10: { "arms out to the side": [25, 40], punches: [67, 106], "side leg raise": [110, 141], marching: [141, 168], standing: [170, 193], "step and punch": [195, 234], "squat, arms up": [298, 321], "side step": [324, 350], "star arms and step": [352, 388] },
  subject_11: { "arms out to the side": [32, 46], punches: [73, 105], "side leg raise": [106, 137], marching: [141, 167], standing: [168, 190], "step and punch": [192, 250], "squat, arms up": [310, 338] },
  subject_12: { "arms out to the side": [31, 46], punches: [73, 105], "side leg raise": [106, 137.5], marching: [138, 168], standing: [168, 190], "step and punch": [197, 231], "squat, arms up": [287, 314], "side step": [330, 358] },
};
