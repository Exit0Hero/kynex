---
name: clinical-software-safety
description: Hazards, confidence and abstention, clinical threshold separation and patient-facing feedback review for the Kynex camera. Use before anything reaches patients.
---

# Clinical software safety

## When to use
Release readiness, any patient-facing message, any change to what counts as a correct rep.

## Inputs
`docs/CAMERA_SAFETY_REGISTER.md`, the change, its evidence.

## Outputs
Hazard entries (cause, effect, control, verification), a release verdict.

## Workflow
1. Every assessment carries confidence; when evidence is insufficient the engine says "not assessable" (uncertain,
   coverage) instead of forcing a classification.
2. Clinical acceptance (targets, holds, doses) is the physiotherapist's; engineering never changes it to fit data.
3. Principles from ISO 14971 / IEC 62304 / IEC 62366-1 guide the register; no compliance is claimed.

## Mandatory validation
Each hazard control has a test or a recorded check.

## Failure conditions
Uncertain output shown to a patient as a definite measurement.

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
