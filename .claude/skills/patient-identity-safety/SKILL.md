---
name: patient-identity-safety
description: Wrong-person counting prevention: identity continuity, multi-person scenes, occlusion, re-acquisition and safe interruption. Use for any change touching SubjectContinuity or re-acquisition.
---

# Patient identity safety

## When to use
Someone else in view, the patient leaving and returning, occlusion, identity-lock ideas.

## Inputs
Two-person recordings (protocol `docs/TWO-PERSON-RECORDING-PROTOCOL-2026-12-25.md`), `bench/camera/identity.ts`.

## Outputs
Wrong-person reps, identity switches, refusal time and recovery time per scenario.

## Workflow
1. Already closed (do not repeat): SSD/EfficientDet detector + pose, scene sentinel, clothing colour, identity lock,
   stricter re-acquisition, world-build check. See `docs/CAMERA-OPTIMISATION-REGISTER-2026-12-25.md`.
2. When identity is uncertain the tracker must pause counting and scoring (`reacquired` frames force re-placement).
3. One-person mode is not proof of identity safety.
4. No face recognition or stored biometrics.

## Mandatory validation
Zero wrong-person reps in every defined challenge clip; no duplicate count after recovery.

## Failure conditions
Counting resumes after re-acquisition without a fresh placement.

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
