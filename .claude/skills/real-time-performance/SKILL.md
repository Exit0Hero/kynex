---
name: real-time-performance
description: Frame processing time, GPU/CPU behaviour, jitter and end-to-end latency in the Kynex camera. Use for speed, smoothness or device questions.
---

# Real time performance

## When to use
Slow frames, low fps, jitter complaints, delegate failures, a proposed optimisation.

## Inputs
Phone diagnostics (`?camdiag=1` test link), `bench/camera/bottleneck/`, `bench/results/2026-12-25-jitter/`.

## Outputs
Input fps, processed fps, detect ms median/p95, static and dynamic jitter, measured on the same device before/after.

## Workflow
1. Measure on the owner's phone; a laptop or sandbox number is not a phone number.
2. Closed (do not repeat): worker inference, eager scheduling, 30 fps request, input downscaling, Heavy live.
3. Display smoothing never feeds measurement.

## Mandatory validation
Same device, same browser, same exercise, both builds; report medians and p95.

## Failure conditions
A smoother skeleton bought with lost rep peaks or added delay.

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
