/**
 * Sprint 3 Day 6 (criteria bench/results/2026-12-31-sprint3-day6/CRITERIA.md), rule S3-9d. SIMULATED.
 * A restricted synthetic person (squat 30 deg knee bend, arm raise 50 deg: below the counting edges) runs through the
 * baseline-session controller and must make a baseline record with a usable summary. Judged: seed 501, clean set, 15 and
 * 30 fps. The other disturbance sets are reported, not judged. 2.5 s of standing still is put before each sequence so the
 * neutral capture and the pain question happen before the first movement.
 *   node bench/sprint-3/baseline-session.ts
 */
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { getExercise } from "../../lib/motion-experimental/src/exercises/index.ts";
import { BaselineSession, verifyChain } from "../../lib/motion-experimental/src/assessment/index.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";
import { generate, PERTURBATIONS, type ScenarioSpec } from "../src/synthetic.ts";

const PEOPLE: [ScenarioSpec["exercise"], number][] = [["squat", 30], ["shoulder-abduction", 50]];
const rows = ["| Exercise | Peak | Set | fps | Judged | Step reached | Sides usable | Trials per side | Active range median per side | Chain | Result |", "|---|---|---|---|---|---|---|---|---|---|---|"];
let judgedPass = 0, judgedN = 0;
for (const [ex, peak] of PEOPLE) for (const set of Object.keys(PERTURBATIONS)) for (const fps of [15, 30]) {
  const seq = generate({ exercise: ex, fps, speed: "normal", seed: 501, reps: ex === "squat" ? 4 : 8, fixedPeak: peak, perturb: PERTURBATIONS[set] });
  const lead = 2500, still = seq.frames[0]!;
  const frames: PoseFrame[] = [];
  for (let t = 0; t < lead; t += 1000 / fps) frames.push({ ...still, t });
  for (const f of seq.frames) frames.push({ ...f, t: f.t + lead });
  const s = new BaselineSession(getExercise(ex)!, { limits: null, engineVersion: "s3d6-bench" });
  const filter = new PoseSmoother({ keepUnsmoothed: true });
  s.cameraQuality(0, { ok: true });
  let asked = false;
  for (const f0 of frames) {
    s.frame(filter.apply(f0));
    if (s.step === "pain-before" && !asked) { s.painBefore(f0.t, 2); asked = true; }
  }
  let rec = null, chain = "-";
  if (s.step === "movements") {
    s.finishMovements(frames.at(-1)!.t);
    rec = await s.makeBaseline("2026-12-31T00:00:00Z");
    chain = (await verifyChain([rec])).ok ? "ok" : "broken";
  }
  const sm = rec?.summaries ?? [];
  const ok = !!rec && sm.length === (ex === "squat" ? 1 : 2) && sm.every((x) => x.usable && x.trials >= 3) && chain === "ok";
  const judged = set === "clean";
  if (judged) { judgedN++; if (ok) judgedPass++; }
  rows.push(`| ${ex} | ${peak} | ${set} | ${fps} | ${judged ? "yes" : "no"} | ${s.step} | ${sm.filter((x) => x.usable).length} of ${sm.length} | ${sm.map((x) => `${x.side ?? "both"} ${x.trials}`).join(", ") || "-"} | ${sm.map((x) => `${x.side ?? "both"} ${x.activeRange?.median.toFixed(1) ?? "-"}`).join(", ") || "-"} | ${chain} | ${ok ? "baseline made" : `no usable baseline${sm.length ? `: ${sm.flatMap((x) => x.reasons).join("; ") || "too few trials"}` : ""}`} |`);
}
console.log([`# S3-9d restricted person through the baseline controller (seed 501; SIMULATED)`, "", ...rows, "", `Judged (clean set, 15 and 30 fps): ${judgedPass} of ${judgedN} made a usable baseline -> S3-9d ${judgedPass === judgedN ? "PASS" : "FAIL"}`].join("\n"));
