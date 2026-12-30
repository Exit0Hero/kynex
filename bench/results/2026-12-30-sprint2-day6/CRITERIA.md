# Sprint 2 Day 6: biomechanical measurement foundations, frozen criteria (30 Dec 2026, before code)

Plan acceptance (frozen in `docs/sprint-2/SPRINT-2-PLAN.md`) plus the owner's Day 6 direction (30 Dec): build the
technical foundations of a **Weekly Biomechanical Baseline and Progress Assessment Engine** and put it in the roadmap.
**No clinical-grade angle accuracy is claimed. No goniometer or physiotherapist session is available today, so clinical
validation stays pending.** Nothing is shown to patients; the module is not wired into the app.

## Today's baseline (measured before any change)
2,160 synthetic sequences (`run-synthetic --filter experimental-refined`): peak error median 1.7 deg, p95 7.5 deg;
recall 98.8 %; false reps 0; side errors 0.0 %.

## Design: `lib/motion-experimental/src/assessment/` (pure functions, no images, no landmarks stored)
- **Protocol** (`protocol.ts`): a versioned, repeatable weekly protocol per exercise: view, trials per side, start
  position, still-capture rules. Its content hash identifies it; records made under different protocols are never
  compared.
- **Calibration** (`calibration.ts`): an initial exercise-specific capture from a still window: the starting value of
  the exercise's metric per side, body-segment proportions (for comparability checks), body turn and view class.
  Accepted only if **every** sample in the window is within the engine's existing steadiness tolerance (8 deg / 3 cm)
  for at least 1.5 s (stricter than the tracker's 80 %, which is H11's cause); otherwise rejected with a reason.
- **Measurement** (`measure.ts`): from counted reps (RepRecord with its analysis): per trial the starting angle, peak
  angle and active range (peak minus start), per side; per side the median, spread and number of trials.
- **Confidence and uncertainty** (`measure.ts`): each summary carries the trial spread, the view reliability
  (`reliabilityOf`: plane, view, observability, supported), the evidence tier, `clinicallyValidated: false`, and an
  uncertainty band = the larger of the within-session spread and the simulated error envelope (1.7 deg median, 7.5 deg
  p95; SIMULATED). A measurement in a view that cannot support it is marked not usable.
- **Immutable records** (`record.ts`): a baseline record and weekly records, deep-frozen, each with a SHA-256 content
  hash and the previous record's hash (a chain). Verification detects any change to any record. Records hold numbers,
  protocol and engine versions and quality flags only.
- **Comparison** (`compare.ts`): each weekly record against the original baseline, per exercise and side: change in
  start, peak and active range, reported as "beyond measurement uncertainty", "within measurement uncertainty" or "not
  comparable" (different protocol, view class or failed calibration; reasons listed). Left/right difference with its
  uncertainty. **No clinical threshold, no "improved / worse" wording, no advice.**

## Pass rules
- **D6-1 (calibration, UNIT/SIMULATED):** a still capture is accepted; a capture with movement in it (H11 case: slow
  movement held at the top for 80 % of the window) is rejected; too short is rejected.
- **D6-2 (start, peak, range, SIMULATED):** on synthetic sessions with known truth (squat and shoulder abduction, 3
  speeds, 15 and 30 fps, seeds 101-108), per-trial peak error median at most 1.7 deg and p95 at most 7.5 deg (the frozen
  envelope); active range = peak minus start exactly as recorded.
- **D6-3 (left/right):** on one-sided and alternating synthetic sessions every summary is on the right side (0 side
  errors without swaps).
- **D6-4 (uncertainty):** every summary has an uncertainty band, reliability, tier and `clinicallyValidated: false`; an
  image-plane metric in a side view is marked not usable.
- **D6-5 (immutability):** records are frozen; the hash is deterministic; changing any field of any record, or
  reordering the chain, fails verification; a record contains no landmark or image data.
- **D6-6 (comparison):** two sessions of the same synthetic person give "within measurement uncertainty"; a session
  with 20 deg more range gives "beyond"; a different protocol version or view class gives "not comparable".
- **D6-7 (plan rules, preserved):** synthetic peak error not worse than 1.7 / 7.5 deg; recall not below 98.8 %; the
  65 clips' counts unchanged; frozen regression 12 of 12 identical (the module changes no existing path).
- **D6-8 (H11, offline):** count the standing references captured while the synthetic person is moving on the gap
  sweep. Target 0. If not 0 today, a stricter capture rule is a candidate with its own frozen criteria (at most two
  attempts), off by default.
- **Pending, not passed:** goniometer study (CLINICAL tier, physiotherapist); calf raise stays unusable unless at least
  5 new labelled real clips exist (none today).
