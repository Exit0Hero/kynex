---
name: biomechanics-engineering
description: Joint angles, body-relative measurements, movement planes, calibration and measurement uncertainty for the Kynex engine. Use when adding or checking a metric or a range-of-motion number.
---

# Biomechanics engineering

## When to use
A new metric, a suspicious angle, cm vs body-relative units, camera-view suitability.

## Inputs
The metric definition (`ExerciseDefinition.metric` in `lib/motion-experimental/src/exercises/`), synthetic poses
(`lib/motion-experimental/test/synthetic.ts`), and any independent reference (angle marking: `bench/camera/angle-reference/`).

## Outputs
Synthetic geometry test results, error against an independent reference where it exists, and the views where the
measurement is valid.

## Workflow
1. Prove the maths on synthetic geometry first (`makeFrame(t, {kneeFlex, abdL, turn, ...})`).
2. State the unit honestly: image-space, body-relative, model world coordinates, or physically calibrated. Estimated cm
   are never clinical measurements.
3. Real accuracy needs independent annotation (human-marked frames); report MAE, RMSE, bias, p95, Bland-Altman when
   n allows.
4. Front-view world-landmark knee angles carry a 5-25 deg bias: prefer image-plane measures from a suitable view.

## Mandatory validation
Synthetic test + independent reference; per-view results.

## Failure conditions
A synthetic pass presented as accuracy; inferring loading, muscle activity, pain or diagnosis.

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
