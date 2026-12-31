/**
 * Sprint 3 Day 4 follow-up (owner, 31 Dec): why S3-6 fails on the noisiest ("combined") set. Investigation only: no rule,
 * no threshold and no band is changed; S3-6 stays FAILED. SIMULATED, validation seeds 501-540.
 * For the "combined" set, each disturbance is removed in turn (leave one out, same random numbers via the components
 * mask) and applied alone; for each variant: share of reliable (kept) episodes beyond the frozen Day 4 band, and coverage
 * (kept of matched). Bands are the frozen Day 4 values (squat 6.5, arm raise 6.5, marching 15.0 deg).
 *   node bench/sprint-3/noisy-investigation.ts
 */
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
import { ExerciseTracker } from "../../lib/motion-experimental/src/tracker.ts";
import { getExercise } from "../../lib/motion-experimental/src/exercises/index.ts";
import { generate, PERTURBATIONS, type Perturbations, type ScenarioSpec } from "../src/synthetic.ts";

const BANDS: Record<string, number> = { squat: 6.5, "shoulder-abduction": 6.5, marching: 15.0 };
type C = NonNullable<Perturbations["components"]>;
const ALL: C = { depth: true, torso: true, hidden: true, other: true }, NONE: C = { depth: false, torso: false, hidden: false, other: false };
const variants: Record<string, C> = {
  "all (combined set)": ALL,
  "without depth noise and spikes": { ...ALL, depth: false },
  "without shoulder/hip wobble": { ...ALL, torso: false },
  "without hidden joints": { ...ALL, hidden: false },
  "without limb wobble, image noise and timing": { ...ALL, other: false },
  "depth only": { ...NONE, depth: true }, "shoulder/hip wobble only": { ...NONE, torso: true },
  "hidden joints only": { ...NONE, hidden: true }, "limb wobble, image noise and timing only": { ...NONE, other: true },
};
const truthExcursion = (truth: { t: number; v: number }[], a: number, b: number) => {
  const w = truth.filter((x) => x.t >= a && x.t <= b).map((x) => x.v);
  return w.length < 2 ? NaN : Math.max(...w.map((v) => Math.abs(v - w[0]!)));
};
const q = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))]! : NaN; };
const out = ["# Noisiest-set investigation (SIMULATED, combined set, seeds 501-540; S3-6 stays FAILED)", "",
  "| Exercise | Variant | matched | kept | coverage | kept beyond band | % | kept p95 deg |", "|---|---|---|---|---|---|---|---|"];
for (const ex of ["squat", "shoulder-abduction", "marching"] as ScenarioSpec["exercise"][])
  for (const [name, comp] of Object.entries(variants)) {
    let matched = 0; const kept: number[] = [];
    for (const fps of [15, 30]) for (let seed = 501; seed <= 540; seed++) {
      const seq = generate({ exercise: ex, fps, speed: "normal", seed, perturb: { ...PERTURBATIONS.combined, components: comp } });
      const tr = new ExerciseTracker(getExercise(ex)!, { peakRefinement: true, measurementEpisodes: true });
      const filter = new PoseSmoother({ keepUnsmoothed: true });
      for (const f of seq.frames) tr.update(filter.apply(f));
      const eps = tr.finish().measurement!.episodes;
      for (const lab of seq.labels.reps) {
        const hit = eps.find((e) => e.startMs <= lab.endMs && e.endMs >= lab.startMs && (!lab.side || e.side === lab.side) && e.status === "measured");
        if (!hit) continue;
        const tx = truthExcursion(seq.labels.truth ?? [], lab.startMs - 300, lab.endMs + 300);
        if (!Number.isFinite(tx)) continue;
        matched++;
        if (hit.reliable) kept.push(Math.abs(hit.activeRange! - tx));
      }
    }
    const beyond = kept.filter((e) => e > BANDS[ex]!).length;
    out.push(`| ${ex} | ${name} | ${matched} | ${kept.length} | ${((100 * kept.length) / matched).toFixed(1)} % | ${beyond} | ${((100 * beyond) / kept.length).toFixed(1)} | ${q(kept, 0.95).toFixed(2)} |`);
    console.error(out.at(-1));
  }
console.log(out.join("\n"));
