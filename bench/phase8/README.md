# Phase 8 movement recognition

Experimental diagnostics now include forward and side bends, and elapsed time from the last observed rest to the sampled peak and back. These estimates use camera time and estimated 3D geometry. They are sensitive to tilt and sampling rate. There is no new coaching, dosing or rep credit.

A single loss of visibility at the active elbow, wrist or squat ankles may retain a confirmed pattern when consistent evidence returns within 600 ms of the last matching sample. No hidden coordinates are interpolated. The output records the interval between matching samples in visibilityGapMs. Degrees and phase durations are null for such events. Missing frames, reacquisition, suspect landmarks, lost torso visibility and low presence cancel the cycle. The experimental path still requires a fully visible neutral pose.

## Reproduce with Node 24 from repository root

- Run `node --test bench/phase8/recovery.test.mjs` for rejection cases, timing and 45 generated trunk cycles.
- Run `node bench/phase7/stress.mjs` to reproduce results.jsonl. Compare with bench/phase7/results.jsonl at 9126365.
- Export the earlier module with `git show 9126365:artifacts/web/src/lib/movement-pattern.ts > /tmp/kynex-phase7.ts`. Run `node bench/phase8/paired.mjs /tmp/kynex-phase7.ts` for paired.json.

The original 216 generated sequences yielded 868/930 matched full cycles versus 819/930. Occlusion alone improved from 116 to 147 of 155 and combined perturbations from 99 to 117 of 155. Clean remained 155/155. Events matching non-full movements rose from 398 to 413. A pattern can describe a partial movement.

The paired run used two additional seeds and 108 sequences with mixed perturbations. Matches improved from 110 to 140 of 174 at 300 ms and 110 to 131 at 500 ms. Both matched 110 at 750 ms with no gap recoveries. Neither run recorded a wrong pattern or side or an unmatched event. Both stress runs cover only squats and lateral raises. Their repeated generated trajectories cannot establish real-world specificity, device performance or TrueMotion coverage.

Next validate torso and limb visibility on authorised subject-separated exercise and unrelated activity recordings. Measure false assignments, withholding and phone latency before using any diagnostic for guidance.
