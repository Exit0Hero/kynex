---
name: pose-estimation-engineering
description: Analyse MediaPipe landmarks in Kynex: visibility/presence, anatomical plausibility, left/right switches, coordinate transforms and pose failures. Use when a pose or landmark looks wrong or a model change is proposed.
---

# Pose estimation engineering

## When to use
Landmark dropouts, limb swaps, implausible bones, model or delegate changes, coordinate/mirroring questions.

## Inputs
A diagnostic file (`kynex-camera-diag-*.json.gz`) or extracted clips (`data/poses-*`), and the exercise id.

## Outputs
Per-landmark visibility/presence statistics, bone-length CV, swap counts, and a root cause with file:line.

## Workflow
1. Replay: `RUN=<i> TRACE=1 node bench/camera/replay-diag.ts <diag> <exercise>`.
2. Landmark quality: `bench/camera/library-audit.ts`, `bench/camera/jitter-pair.ts`; swaps: `lib/motion-experimental/src/limb-swap.ts`.
3. Hidden joints are never measured: check `hiddenLandmarks` (`geometry.ts`) gates before trusting any value.
4. Model alternatives only with a licence check and a phone timing (Heavy, Lite, MoveNet, RTMW3D already rejected, see
   `docs/CAMERA-OPTIMISATION-REGISTER-2026-12-25.md`).

## Mandatory validation
Before/after numbers on the same clips and the same delegate (GPU Full landmarks are the benchmark default).

## Failure conditions
Inventing a landmark the model cannot see; comparing CPU and GPU landmarks as if equal.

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
