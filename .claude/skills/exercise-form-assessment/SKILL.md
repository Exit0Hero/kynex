---
name: exercise-form-assessment
description: Exercise definitions, observable compensation rules, threshold provenance and supported views for every Kynex exercise. Use when adding or reviewing an exercise or a form cue.
---

# Exercise form assessment

## When to use
New exercise, new fault rule, a wrong correction, or a capability question ("can the camera judge X?").

## Inputs
`lib/motion-experimental/src/exercises/*.ts`; the generated matrix `docs/EXERCISE_CAPABILITY_MATRIX.md`.

## Outputs
Updated definition with view, required landmarks, metric, rule, faults, `calibration` status, and the regenerated matrix.

## Workflow
1. Regenerate the matrix: `node bench/camera/capability-matrix.ts > docs/EXERCISE_CAPABILITY_MATRIX.md`.
2. Every threshold is provisional (`calibration: "draft"`) until a physiotherapist reviews it; say so.
3. A fault cue fires only on reliably seen joints (`faultJoints`); counting never depends on form.
4. Do not enable the 11 inactive exercises without validation.

## Mandatory validation
Matrix regenerated and its test passes; deliberately incorrect movements recorded before claiming detection.

## Failure conditions
An unapproved clinical threshold; a cue fired from a hidden joint.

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
