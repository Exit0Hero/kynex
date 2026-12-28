---
name: camera-benchmarking
description: Reproducible Kynex camera benchmarks: dataset inventory, replay, baselines, ground-truth comparison, statistics and regression detection. Use before and after any engine change.
---

# Camera benchmarking

## When to use
Establishing a baseline, checking a change for regressions, writing a results file.

## Inputs
Extracted clips `../data (next to the repo)/poses-gpu-full`, map and labels in
`bench/results/2026-12-20-drive-dataset/`, synthetic generator `bench/run-synthetic.ts`.

## Outputs
A row in `bench/results/history.jsonl` (commit, dataset, switches, device, results, targets, pass/fail) and a markdown
results file.

## Workflow
1. `node bench/camera/baseline.ts` runs the labelled clips and the synthetic set and appends to the history.
2. Splits: dev / val / heldout / test / neg in the map file. Tune on dev only; report heldout separately.
3. Labels are count annotations made before engine output; they are not time-stamped human reps, so event-level
   precision/recall is not yet measurable on real video. Say so.

## Mandatory validation
Commit, dataset version and switches recorded with every number.

## Failure conditions
Dropping inconvenient clips; changing criteria after seeing results.

## Safety restrictions (all Kynex camera skills)
- `lib/motion/` is frozen; engine changes go in `lib/motion-experimental/`. One unified engine; no parallel live camera path.
- New behaviour ships behind a switch in `artifacts/web/src/lib/camera-switches.ts`, off by default; failed candidates stay off.
- Freeze acceptance criteria in `bench/results/<date>-<topic>/CRITERIA.md`, commit and push them BEFORE results. At most
  two attempts per item (a third only with the owner's written approval). Never tune on held-out data.
- Never use the engine's own output or a model prediction as ground truth. Label every claim with its evidence tier:
  SOURCE / UNIT / INTEGRATION / RECORDED VIDEO / PHYSICAL / CLINICAL.
- No clinical threshold changes without physiotherapist approval. Never claim TrueMotion equivalence.
- Private recordings, diagnostics and landmarks stay outside git (`../data (next to the repo)/`). No secrets in commits.
- Never merge PR #60 or deploy to patients without the owner's explicit approval. `pnpm check` must pass before a push.
