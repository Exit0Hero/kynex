/**
 * P3.5: can a REAL MoveNet observation catch a confident MediaPipe error? Monte Carlo on real development video
 * (Google's tfjs-models test videos): primary = real MediaPipe Full output; secondary = real MoveNet output on the same
 * frame (person crop from the clean primary). For every frame and body joint, the primary joint is displaced by m torso
 * lengths in a random direction (visibility kept) and the app's judge() (lib/motion-experimental arbitration.ts) is
 * asked for a verdict. Detection = that joint disputed. False dispute = a clean primary joint disputed.
 * Limitations: the crop came from the clean primary (a displaced joint can enlarge the live crop slightly); MediaPipe
 * Full is not ground truth: a "false" dispute may be a real primary error.
 */
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { judge, DISPUTE, DISPUTE_DEFAULT } from "../../lib/motion-experimental/src/secondary/arbitration.ts";
import { COCO_TO_MEDIAPIPE } from "../../lib/motion-experimental/src/secondary/adapters.ts";
import { rng } from "../src/stats.ts";
import type { Point3, PoseFrame } from "../../lib/motion-experimental/src/types.ts";

const out = join(dirname(fileURLToPath(import.meta.url)), "..", "out", "models");
const BODY = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
const sets: [string, number, number][] = [["pose1", 576, 576], ["squats", 720, 1280]];
const secs = (process.env.SECONDARY ?? "movenet-lightning-%s-wasm-roi,movenet-thunder-%s-wasm-roi,movenet-lightning-%s-wasm").split(",");
const rows: string[] = [], jointRows: string[] = [];
for (const robust of [false, true]) for (const sec of secs) {
  for (const [set, W, H] of sets) {
    const pf = join(out, `mp-full-${set}-CPU.json`), sf = join(out, sec.replace("%s", set) + ".json");
    if (!existsSync(pf) || !existsSync(sf)) continue;
    const P = JSON.parse(readFileSync(pf, "utf8")).frames as { pts: number[][] | null }[];
    const S = JSON.parse(readFileSync(sf, "utf8")).frames as { pts: number[][] | null }[];
    const r = rng(7);
    const statuses: Record<string, number> = {};
    const impostor: Record<string, [number, number]> = {};
    let cmp = 0, fd = 0;
    const perJointFd = new Map<number, [number, number]>();
    const det: Record<string, [number, number]> = {};
    for (let k = 0; k < P.length; k++) {
      const p = P[k]!.pts, s = S[k]!.pts;
      if (!p || !s) continue;
      const image: Point3[] = p.map(([x, y, v]) => ({ x: x! / W, y: y! / H, z: 0, visibility: v! }));
      const frame: PoseFrame = { t: k, aspect: W / H, image, world: image.map(() => ({ x: 0, y: 0, z: 0, visibility: 1 })) };
      const cand: Point3[] = Array.from({ length: 33 }, () => ({ x: NaN, y: NaN, z: NaN, visibility: 0 }));
      s.forEach(([x, y, v], c) => { if (Number.isFinite(x)) cand[COCO_TO_MEDIAPIPE[c]!] = { x: x! / W, y: y! / H, z: NaN, visibility: v! }; });
      const clean = judge({ kind: "movenet-lightning", source: frame, candidates: [cand] }, { robust });
      statuses[clean.status] = (statuses[clean.status] ?? 0) + 1;
      if (clean.status === "applied") {
        cmp += clean.compared; fd += clean.disputed;
        for (const [i, v] of clean.verdicts) { const e = perJointFd.get(i) ?? [0, 0]; e[0]++; if (v === "disputed") e[1]++; perJointFd.set(i, e); }
      }
      // Identity protection: a different person standing beside the subject (the secondary's pose shifted sideways by
      // 0.6 / 1.0 torso) and a candidate with BOTH shoulders displaced 0.5 torso must never be judged.
      {
        const tq = Math.hypot(((image[11]!.x + image[12]!.x - image[23]!.x - image[24]!.x) / 2) * frame.aspect, (image[11]!.y + image[12]!.y - image[23]!.y - image[24]!.y) / 2);
        for (const [label, mk] of [["impostor 0.6", (p: Point3, _i: number) => ({ ...p, x: p.x + (0.6 * tq) / frame.aspect })], ["impostor 1.0", (p: Point3, _i: number) => ({ ...p, x: p.x + (1.0 * tq) / frame.aspect })], ["two anchors off", (p: Point3, i: number) => (i === 11 || i === 12 ? { ...p, y: p.y - 0.5 * tq } : p)]] as const) {
          const imp = cand.map((p, i) => (Number.isFinite(p.x) ? mk(p, i) : p));
          const st = judge({ kind: "movenet-lightning", source: frame, candidates: [imp] }, { robust }).status;
          const e = (impostor[label] ??= [0, 0]); e[0]++; if (st === "applied") e[1]++;
        }
      }
      const torso = Math.hypot(((image[11]!.x + image[12]!.x - image[23]!.x - image[24]!.x) / 2) * frame.aspect, (image[11]!.y + image[12]!.y - image[23]!.y - image[24]!.y) / 2);
      for (const m of [0.15, 0.25, 0.35, 0.5]) for (const j of BODY) {
        const a = r() * 2 * Math.PI;
        const img = [...image]; img[j] = { ...img[j]!, x: img[j]!.x + (m * torso * Math.cos(a)) / frame.aspect, y: img[j]!.y + m * torso * Math.sin(a) };
        const res = judge({ kind: "movenet-lightning", source: { ...frame, image: img }, candidates: [cand] }, { robust });
        const key = `${m}${[11, 12, 23, 24].includes(j) ? "a" : "l"}`; const e = (det[key] ??= [0, 0]); e[0]++;
        if (res.verdicts.get(j) === "disputed") e[1]++;
      }
    }
    const pct = (e?: [number, number]) => (e && e[0] ? `${(100 * e[1] / e[0]).toFixed(1)}%` : "–");
    const label = sec.replace("-%s", "").replace("-wasm-roi", " (crop)").replace("-wasm", " (full frame)") + (robust ? ", ROBUST identity" : "");
    rows.push(`| ${set} | ${label} | ${Object.entries(statuses).map(([k, v]) => `${k} ${v}`).join(", ")} | ${cmp ? (100 * fd / cmp).toFixed(2) : "–"}% (${fd}/${cmp}) | ${pct(det["0.15l"])} | ${pct(det["0.25l"])} | ${pct(det["0.35l"])} | ${pct(det["0.5l"])} | ${pct(det["0.25a"])} / ${pct(det["0.35a"])} / ${pct(det["0.5a"])} | ${Object.entries(impostor).map(([k, v]) => `${k}: ${v[1]}/${v[0]}`).join(", ")} |`);
    if (!robust && sec.includes("lightning") && sec.endsWith("roi")) for (const [i, [n, d]] of [...perJointFd].sort((a, b) => a[0] - b[0])) jointRows.push(`| ${set} | ${i} | ${DISPUTE[i] ?? DISPUTE_DEFAULT} | ${n} | ${d} |`);
  }
}
const md = ["# Real MoveNet veto: detection of injected MediaPipe errors (development video)", "",
  "| Set | Secondary | judge() status per frame | Clean joints disputed | Limb joint error detected at 0.15 torso | 0.25 | 0.35 | 0.50 | Shoulder/hip error detected at 0.25 / 0.35 / 0.50 | Wrong-person candidates judged (must be 0) |", "|---|---|---|---|---|---|---|---|---|---|", ...rows, "",
  "Clean disputes per joint (Lightning with crop):", "", "| Set | MediaPipe joint | Tolerance (torso) | Compared | Disputed |", "|---|---|---|---|---|", ...jointRows].join("\n");
mkdirSync(out, { recursive: true });
writeFileSync(join(out, "veto.md"), md + "\n");
console.log(md);
