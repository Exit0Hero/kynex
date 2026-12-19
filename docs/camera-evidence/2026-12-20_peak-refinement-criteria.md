# Rep peak refinement for every patient: frozen acceptance criteria (20 Dec 2026)

Frozen before any code change. At most two attempts (AGENTS.md).

## Problem (reproduced on `570835c`)

`node bench/run-synthetic.ts` (2,160 sequences, seeds 101-110): **9.3% of full reps are scored partial** (full ok 90.7%).
The causal measurement smoother flattens each rep's peak (bias -1.6 deg, p95 abs error 11.6 deg), so a patient who
reached the range can be told the rep was not complete. That is a false correction, which the 20 Dec brief makes a
priority. Worst rows: fast reps and 10 fps (full ok 56-75% on fast shoulder abduction).

The fix already exists and was evaluated on 9 Dec (`bench/results/2026-12-09-peak-refinement/`, SYNTHETIC: full ok
90.6 -> 98.8%, counting unchanged). It stayed off because only test accounts ran this engine; since the 19 Dec owner
decision every patient runs it with the reviewed defaults, so the default is what patients get.

## Change

`EXPERIMENTAL_SWITCHES.repPeakRefinement` false -> true. Nothing else: the tracker code, smoother, thresholds and
`REFINE_HALF_WIDTH_MS = 100` are unchanged (no tuning).

## Criteria

- **PR-1 (SYNTHETIC, full set seeds 101-110):** full ok >= 97%; precision 100%; false reps 0; recall >= 95.4%;
  partial ok 100%; lag median/p95 unchanged (115/130 ms).
- **PR-2 (real MediaPipe landmarks, 4 public clips x 25 exercises, app mode):** the number of recorded reps
  (full + partial + uncertain) is identical with refinement off and on in every combination; squat on `squats`
  stays 5 full; any full/partial change is listed. (Evidence that real landmark noise does not create or lose reps.
  These clips have no ground truth, so no accuracy claim.)
- **PR-3 (UNIT):** a real (non-test) patient's switches have `repPeakRefinement: true`; test-account overrides can
  still turn it off.
- **PR-4:** typecheck, all tests, web build + check-dist pass. Replay identity changes only where refinement acts.

Not claimed: real-world accuracy. Needs reference-labelled recordings (owner's dataset, not available here).

Known, not addressed here: fast **partial** reps of small depth are missed ("movement too quick to be a rep": less
than `minRepMs` between the start and return thresholds); 17 of 71 partial reps at fast/30 fps. They are recorded
attempts, not counted reps, so no count changes.
