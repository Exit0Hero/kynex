# Independent measurement validation: Stage 1–3 results (criteria: 2026-12-14_independent-validation-criteria.md)

**No independent reference exists yet.** Everything below is disagreement between methods, not accuracy.

The following are not available until blinded annotations or goniometer data exist:
- R1 mean absolute error and bias;
- R2 peak error;
- R3 rep-count error, false-positive and missed reps;
- R5 reference uncertainty.

**Tools:**
- `bench/datasets/tools/benchmark/knee-methods.mts` (Stage 1).
- `bench/datasets/tools/benchmark/bilateral-audit.mts` (Stage 3).
- `bench/datasets/annotate/annotate.html` and `score-annotations.mts` (Stage 2).
- Raw output: `D:/dev/kynex-datasets/derived/validation/` (not committed).

## Stage 1: four knee-angle methods

- **Sources:** 12 Multi-View squats (dev subjects 1–2), phone squat (turn 12°, front) and phone lunge (turn 64°, side).
- **Methods:**
  - M1 = model 3D;
  - M2 = processed 3D (accepted engine);
  - M3 = flip candidate c883a1f;
  - M4 = aspect-corrected 2D.
- **Peaks:** bottoms are detected on M1; none was unmatched within ±0.5 s for any method.

| View, leg | Avail | M2 vs M1 \|d\| med/p90 | M2 bottom shallower by / later by | M4 vs M1 \|d\| med (signed) | M4 bottom dv / dt |
|---|---|---|---|---|---|
| squat front near | .98 | 9.8 / 17.7° | 6.1° / 100 ms | 39.6° (+39.4) | +42.2° / 133 ms |
| squat front far | .98 | 10.6 / 18.1° | 5.6° / 117 ms | 33.2° (+33.8) | +32.7° / 117 ms |
| squat diagonal near | 1.00 | 8.0 / 19.6° | 7.3° / 134 ms | 30.9° (+35.5) | +48.9° / 150 ms |
| squat diagonal far | .99 | 9.6 / 23.1° | 5.0° / 150 ms | 8.0° (+8.0) | +3.9° / 17 ms |
| squat side near | .96 | 8.2 / 20.9° | 11.9° / 100 ms | 5.2° (+3.0) | −0.3° / 0 ms |
| squat side far | **.24** | 5.9 / 19.0° | 8.4° / 0 ms | 4.3° (−1.2) | −4.8° / 33 ms |
| phone squat near (front) | .88 | 2.3 / 14.2° | 7.0° / 118 ms | 20.0° (+21.8) | +20.9° / 66 ms |
| phone squat far (front) | .89 | 2.6 / 16.6° | 5.3° / 119 ms | 10.7° (+10.0) | +0.7° / 52 ms |
| phone lunge near (side) | .99 | 3.2 / 15.0° | **17.3° / 81 ms** | 7.2° (+6.0) | +5.4° / 0 ms |
| phone lunge far (side) | .75 | 5.0 / 19.3° | 11.4° / 75 ms | 8.9° (−2.3) | −5.5° / 0 ms |

**Movement range (p95 − p5):** M2 is 4–10° smaller than M1 in every group.

**M3 (flip candidate)** differs from M2 by ≤ 0.6° in median disagreement and ≤ 0.5° in bottom depth: negligible for knee angles.

**Drift** (standing p90 per 10 s window):
- Most groups: −7 to +5°/min.
- Squat side: −20 to −56°/min, on the short (≈ 30 s) side videos with low far-leg availability. Not interpretable without a reference.

### Observations (not accuracy)

1. **Processing (M2) systematically flattens and delays movement bottoms against the model's own 3D:**
   - squats: 5–12° shallower, 100–150 ms later;
   - lunge: 11–17° shallower, about 80 ms later.
   - This comes from PoseSmoother (minCutoff 1.2 Hz). Whether it affects counting against the 100° squat target cannot be judged without references.
2. **2D and 3D agree only in side views** (median 4–7°, bottoms within 0–33 ms). In front and diagonal views 2D reads 20–40° straighter (projection). Agreement is not evidence that either is correct.
3. **The far leg in a side view is measurable in only 24 % of squat frames** (75 % in the phone lunge).

## Stage 3: bilateral-to-unilateral audit (squat)

- Only `squat` (lower.ts:96) computes `mean(left, right)` over both sides.
- **Silent one-sided measurement: 0 frames** in all 18 recordings: 12 Multi-View squats, phone squat and lunge, and the 4 recordings behind the 288 replays.
- With the accepted engine, world coordinates are never NaN, so `joint()` returns null for neither side and the switch cannot occur. It would only arise if world landmarks were withheld per leg. The rejected flip candidate withholds whole frames: both sides null, so the measurement is null, not one-sided.

**Related integrity finding (documented; tracker not modified):**
- The tracker's required-joint gate uses `hiddenLandmarks` at visibility **0.2**.
- So frames are measured with a required joint between 0.2 and 0.5, and that leg still enters the bilateral mean. Shares:
  - Multi-View side squats: 48–93 % of measured frames;
  - phone lunge: 23 %;
  - 288-replay recordings: 0.1–81 %;
  - front and diagonal views: ≤ 5 %.
- The same frames carry `ok = false` (`reliable()`, 0.5): they are excluded from the standing-reference estimate (`movement.ts:144`) and from observed-time coverage (`movement.ts:240`), but not from the rep signal.
- Effect on movement events: unmeasured. It needs an offline tracker experiment, which is excluded from this task.

## Stage 2: annotation (prepared, not yet performed)

- **`annotate.html`:**
  - Offline; no dependencies; loads only a local video, never algorithm output.
  - The annotator clicks the person's left and right hip, knee and ankle at sampled times (default every 0.4 s), with N for not visible and uncertainty 3/8/15 px.
  - About 20 % of times are re-presented, shuffled, for repeatability.
  - The annotator marks rep start, bottom and end while scrubbing.
  - Export is JSON.
- **`score-annotations.mts`** computes R1–R5 against M1–M4 and the engine (squat by default, run on M2). It was smoke-tested with a dummy file only; no real annotation exists.
- **Suggested first set** (blinded annotator, not anyone who has seen these results): 4 Multi-View squats (subject 1, good, front and side; subject 2, good, front and side), then the owner's phone lunge recording, with consent.
- The Multi-View videos have no rep labels, so R3 needs the annotator's boundaries.

## Answers to the report items (current state)

| Item | Status |
|---|---|
| Mean absolute angle error, signed bias | Not available: no independent reference yet (Stage 2 or 4 needed) |
| Peak movement error | Not available against a reference; method disagreement above |
| Rep-count error, false-positive and missed reps | Not available: no labelled reps |
| Measurement availability | Above (S1): far leg in side view 24–75 %; all others ≥ .88 |
| Reference uncertainty | Will be measured by R5 (repeat annotations) and the protocol's repeated goniometry |
| Best method per viewpoint | Cannot be determined without a reference. Side views: 2D and 3D agree, so 2D is a candidate there. Front and diagonal: 2D is geometrically unsuitable for knee flexion |
