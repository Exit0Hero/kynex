# Lunge geometry measurement — frozen engineering criteria, 23 Dec 2026

Base: 4cba61a. The owner’s recorded-lunge review found one squat-like movement and a
left/right mix-up in an analysis script. Those clips are outside this checkout.
Build reusable offline measurements on existing extracted poses, without inventing
acceptable exercise form, modifying counting, or exposing an unvalidated measurement to patients.

Pass criteria:
1. Known synthetic 2D geometry: aspect-corrected horizontal ankle separation and
   rear knee-to-toe vertical separation, divided by a separately selected standing
   projected leg length. Exact within floating-point tolerance; never call this
   physical floor clearance or centimetres.
2. Reflect image + annotated facing direction, or exchange complete left/right
   landmark labels: geometric values unchanged, lead/rear label attribution obeys
   the observed side. No guessed direction. Indistinguishable projected ankle positions
   within 1% of reference suppress role-specific values, not stance measurement.
3. Off-image, missing, weak-confidence (existing 0.5 observation convention), suspect,
   non-finite, multiple-person or reacquisition frames cannot supply affected values.
   A visible other metric may remain available; no imputation or zero substitution.
4. Require fixed upright side-on camera confirmed by the annotator and a separate
   standing reference frame; invalid reference or aspect mismatch refuses values.
   Projected geometry is not a calibrated 3D or clinical measurement.
5. Accept the existing packed landmark format and independently chosen frame indices,
   reject malformed annotations and input, report per-frame availability explicitly.
6. No changes to patient UI, primary engine, model activation, form feedback, thresholds,
   data schema or API. All existing gates and public replay identity must be unchanged.

No held-out clips used for tuning. No live claim until the existing private lunge
recordings have been run locally, viewpoint/visibility inspected and independent
reference measurements obtained.

## Implementation checkpoint

- SIMULATED: seven new tests pass (known geometry, mirror/label/scale invariance,
  ambiguous stance, suspect/hidden landmarks, invalid reference, packed input and
  malformed annotations); CLI smoke on a synthetic packed file passes.
- All bench tests 28/28, bench typecheck and historical phase tests 144/144 pass.
- RECORDED VIDEO, no reference: 288/288 historical public landmark replays identical
  to base 4cba61a. This is regression identity, not detection accuracy.
- Activation: command-line benchmark only; neither patient route nor Movement Lab
  imports this module. No thresholds or clinical warnings were enabled.
- Upstream checked through 3f3a4a0; four new changes since the prior comparison
  are onboarding/questionnaire changes, none within the camera scope.
- Next: run the same two owner lunge recordings with independent frame annotations,
  compare projected distances against manually marked image landmarks, and evaluate
  stance separation in new non-lunge recordings before any classification candidate.
- Full local gate: workspace typecheck, 41 original motion, 1241 experimental motion
  (1 skipped), 544 web (12 skipped), 221 API tests, production build and generated API
  identity passed. API tests used the equivalent Node tsx import launcher. High-severity
  dependency audit passed (3 existing moderate reports).
