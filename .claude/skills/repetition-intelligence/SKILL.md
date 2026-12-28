---
name: repetition-intelligence
description: Rep state machines, segmentation, hold timing, false-count and missed-rep analysis in the Kynex tracker. Use for any counting or hold question.
---

# Repetition intelligence

## When to use
Miscounts, missed reps, holds, partial reps, duplicate counts after a tracking gap.

## Inputs
Diagnostic files or extracted clips with independent count labels (`bench/results/2026-12-20-drive-dataset/labels.tsv`).

## Outputs
Per-movement table (`MOVES=out.tsv` with `replay-diag.ts` or `eval-videos.ts`): outcome completed / completed-deviation /
partial / uncertain / small, with the reason; the session's assessment coverage.

## Workflow
1. Reproduce: `node bench/camera/eval-videos.ts ../data/poses-gpu-full <map> out.md <labels>`.
2. Separate detection from acceptance: a small movement, a partial and an uncertain attempt are different outcomes.
3. Look at `coverage` (time placing / not-visible / wrong-view) before blaming the rep rule.
4. Fixes go behind a switch; compare against the baseline row in `bench/results/history.jsonl`.

## Mandatory validation
Counts on all labelled clips + 0 false reps on negatives; synthetic precision/recall unchanged or better.

## Failure conditions
Changing the target or hold to fit a recording; counting on the engine's own labels.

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
