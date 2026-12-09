/**
 * Measurement-side continuity, SYNTHETIC. Sit-to-stand (both-sided, measured on the near side), diagonal view.
 * Assumptions (stated): near (left) side visibility 0.88 and far (right) 0.82, each +-0.05 per frame (close, as in a
 * diagonal view); the partly hidden far leg's hip/knee/ankle are estimated with extra AR(1) error 0.02 image units
 * (near leg 0.004). Both legs truly move identically. Labels from the definition's own thresholds (rest 100, target 165).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { makeFrame } from "../../lib/motion-experimental/test/synthetic.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";
import { runPipeline } from "../src/pipeline.ts";
import { aggregate, scoreSequence, type SequenceScore } from "../src/score.ts";
import { gauss, rng } from "../src/stats.ts";
import type { RepLabel, SequenceLabels } from "../src/labels.ts";
import { AGG_HEADER, AGG_RULE, aggRow, metaBlock } from "../src/report.ts";
import { nodeMeta } from "../src/meta.ts";

const LEFT = [11, 23, 25, 27, 13], RIGHT = [12, 24, 26, 28, 14];
const FAR_LEG = [24, 26, 28];

export function sequence(seed: number, fps: number, repMs: number): { frames: PoseFrame[]; labels: SequenceLabels } {
  const r = rng(seed * 7717 + fps);
  const plan: { start: number; dur: number; standFlex: number }[] = [];
  let t0 = 1500;
  for (let i = 0; i < 8; i++) {
    const u = r();
    const standFlex = u < 0.6 ? 2 + 8 * r() : u < 0.85 ? 30 + 10 * r() : 62 + 6 * r(); // full / partial / none
    const dur = repMs * (0.85 + 0.3 * r());
    plan.push({ start: t0, dur, standFlex });
    t0 += dur + 1000 * (0.8 + 0.4 * r());
  }
  const ar = new Map<string, number>();
  const n = (k: string, sd: number) => { const v = 0.5 * (ar.get(k) ?? 0) + 0.866 * sd * gauss(r); ar.set(k, v); return v; };
  const frames: PoseFrame[] = [];
  for (let t = 0; t <= t0 + 1000; t += 1000 / fps) {
    const q = plan.find((p) => t >= p.start && t <= p.start + p.dur);
    const flex = q ? 80 - (80 - q.standFlex) * (0.5 - 0.5 * Math.cos((2 * Math.PI * (t - q.start)) / q.dur)) : 80;
    const f = makeFrame(t, { kneeFlex: flex, turn: 60 });
    for (let i = 0; i < 33; i++) {
      const far = FAR_LEG.includes(i), sd = far ? 0.02 : 0.004;
      const dx = n(`x${i}`, sd), dy = n(`y${i}`, sd);
      f.image[i] = { ...f.image[i]!, x: f.image[i]!.x + dx, y: f.image[i]!.y + dy };
      f.world[i] = { ...f.world[i]!, x: f.world[i]!.x + dx * 2.4, y: f.world[i]!.y - dy * 2.4, z: f.world[i]!.z + n(`z${i}`, sd * 2.4) };
    }
    const vl = 0.88 + 0.05 * gauss(r), vr = 0.82 + 0.05 * gauss(r);
    for (const i of LEFT) { f.image[i] = { ...f.image[i]!, visibility: Math.min(0.99, vl) }; f.world[i] = { ...f.world[i]!, visibility: Math.min(0.99, vl) }; }
    for (const i of RIGHT) { f.image[i] = { ...f.image[i]!, visibility: Math.min(0.99, vr) }; f.world[i] = { ...f.world[i]!, visibility: Math.min(0.99, vr) }; }
    frames.push(f);
  }
  const reps: RepLabel[] = plan.map((p) => {
    const peak = 180 - p.standFlex, prog = (peak - 100) / 65;
    return { kind: prog >= 0.85 ? "full" : prog >= 0.5 ? "partial" : "none", startMs: p.start, peakMs: p.start + p.dur / 2, endMs: p.start + p.dur, side: null, peakValue: peak };
  });
  return { frames, labels: { exercise: "sit-to-stand", reps, stationary: [{ startMs: 300, endMs: 1400 }], source: "synthetic-generator" } };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const rows: string[] = [], extra: string[] = [];
  for (const cont of [false, true]) {
    const scores: SequenceScore[] = [];
    let flips = 0, reps = 0;
    for (const fps of [15, 30]) for (const repMs of [2000, 3000, 4500]) for (let seed = 101; seed <= 108; seed++) {
      const s = sequence(seed, fps, repMs);
      const out = runPipeline("sit-to-stand", s.frames, { trackerOptions: cont ? { sideContinuity: true } : {} });
      scores.push(scoreSequence(out, s.labels));
      // Side changes of the measured side: compare which leg the near-side rule or the continuity rule would read.
      reps += out.reps.length;
      let prev: string | null = null;
      for (const f of out.frames) {
        const l = LEFT.reduce((a, i) => a + (f.image[i]!.visibility ?? 0), 0), rr = RIGHT.reduce((a, i) => a + (f.image[i]!.visibility ?? 0), 0);
        const side = l >= rr ? "L" : "R";
        if (!cont && prev && side !== prev) flips++;
        prev = side;
      }
    }
    rows.push(aggRow(cont ? "side continuity ON" : "side continuity OFF (near side per frame)", aggregate(scores)));
    if (!cont) extra.push(`- Without continuity the near-side rule changed the measured leg ${flips} times over ${reps} counted reps.`);
  }
  const md = ["# Measurement-side continuity (SYNTHETIC)", "", metaBlock(nodeMeta({ pipeline: "experimental tracker, sit-to-stand", dataset: "synthetic diagonal view, see sim.ts", switches: {} })), "", AGG_HEADER, AGG_RULE, ...rows, "", ...extra].join("\n");
  const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "out");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "side-continuity.md"), md + "\n");
  console.log(md);
}
