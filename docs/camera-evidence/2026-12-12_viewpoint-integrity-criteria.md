# Viewpoint integrity: frozen acceptance criteria (12 Dec 2026)

Frozen before any engine change on `feat/viewpoint-integrity` (base 249d466). Experimental engine only; the original
engine (lib/motion) is not touched. Evidence: D:/dev/reviews/viewpoint-audit-2026-12-12.md.

## Meaning of the existing thresholds (B: documented, unchanged)
| Threshold | Where | Meaning |
|---|---|---|
| SIDE_MIN_TURN 35 deg | tracker.ts gate | Acceptance: below it a side-on exercise's movement plane is mostly along the camera axis, so counting pauses ("wrong-view"). |
| FRONT_MAX_TURN 55 deg | tracker.ts gate | Acceptance: above it a front-on exercise's movement plane is mostly along the camera axis. |
| VIEW_FRONT_MAX 30 / VIEW_SIDE_MIN 60 deg | reliability.ts | Measurement confidence label per rep: front (<30), diagonal (30-60, "partly in depth"), side (>60). Descriptive; never gates counting. |
| VIEW_DEBOUNCE_MS 700 / 350 ms | tracker.ts gate | Hysteresis: wrong view must persist 700 ms to pause, right view 350 ms to resume (anti-flicker). |

The three bands are consistent by construction, not contradictory: the gate only rejects views in which the
movement would be "blind" (in depth); the 30-60 band is accepted but labelled partly in depth (lower measurement
confidence). Criterion VP10 freezes that invariant for all 25 exercises. No threshold is changed or replaced by 60.

## A. Movement integrity across a wrong-view period
Unobserved time is measured per side as the time between the last frame the rep machine saw and the first frame
after the view returns. The limit reuses TRACKING_GAP_MS (1000 ms), the engine's existing rule that "a rep whose cycle
went unseen for 1 s has no evidence it happened" (Defect A/E); same meaning, no new number.

| ID | Case | Required behaviour |
|---|---|---|
| VP1 | Brief interruption: view lost < 1 s unobserved during a rep | Rep continues and counts as before (no cancellation). |
| VP2 | View lost >= 1 s during the rep; the peak and return happen unseen; view returns at rest | Not counted (no full, no partial). Recorded once as an unverified attempt whose reason names the lost camera angle. |
| VP3 | Reappearance at the end of a rep: rise seen, top and lowering unseen (>= 1 s) | As VP2: unverified, not counted. |
| VP4 | Whole movement made while the view is rejected (rest seen before and after) | Nothing counted; no attempt fabricated. |
| VP5 | Whole cycle seen, then the view is lost >= 1 s before the next rep | The completed rep counts exactly once; no duplicate. |
| VP6 | Genuine new reps after recovery | Count normally once rest has been seen again. |
| VP7 | Stationary repositioning: turn away and back without moving | No rep, no partial, no unverified attempt. |
| VP8 | Rapid orientation flicker (< 700 ms wrong each time) during reps | Reps count as before (hysteresis unchanged). |
| VP9 | Invalid angle throughout | Zero reps. |
| VP10 | Any turn accepted by the gate | reliabilityOf(...).supported is true for every exercise (B invariant). |
| VP11 | 288 replays | Identical except records where a wrong-view period >= 1 s interrupted a rep under way; each difference listed. |
| VP12 | Original engine | lib/motion byte-identical to 249d466. |

## C. Stable viewpoint (investigated, not implemented)
Offline study (D:/dev/tmp/turn-study.mts): hip and shoulder turns agree (median disagreement 2-10 deg); a 1 s
median changes the p10-p90 spread little (only one lunge video 50 -> 35 deg). The spread is mostly genuine turning
during runs, so neither smoothing nor locking the starting orientation is supported by evidence; locking would count
movement at genuinely wrong angles. The existing debounce remains the hysteresis.

## Results of the candidate (filled after implementation; criteria above unchanged)
- VP1-VP10: 9 of 9 tests pass (base 249d466 failed VP2 and VP3). Experimental suite 895/895.
- Implementation detail: an unverified attempt is recorded only if the movement seen had reached partial range (0.5,
  the engine's existing partial threshold); smaller starts are dropped as the gap rule always did.
- VP11 (corrected after independent QA): 63 of 288 replays differ in events/result (68 including per-frame snapshots).
  194 base records (116 full, 78 partial) disappear: 189 become "camera angle lost" unverified attempts and 5 partials
  are dropped because the movement seen before the loss was below partial range (the rule records an attempt only from
  partial range). 34 further unverified attempts were previously dropped silently. Total 223 unverified. No counted record
  added; no other reason changed.
- Classification of the 194 (QA): all are cross-exercise replay artefacts (the 288 replays apply every definition to
  the 11 Dec runs, which were squat, calf raise, forward lunge and single-leg stance); 0 on a run's own exercise, so 0
  correctly rejected, 0 wrongly rejected, 0 insufficient evidence in this set. Same-exercise evidence exists only for the
  internet lunge video 63765016: 4 records correctly rejected (peak seen, return unseen 1.9-5.1 s), 1 borderline
  (exactly 1.0 s unseen); the video has no labels.
- Real 12 Dec phone runs (each against its own exercise): 0 of 15 differ. Internet lunge video 63765016:
  full/partial/unverified 4/4/0 -> 0/3/5.
- VP12: lib/motion diff vs 249d466 empty.

## Known limitation: unseen periods under 1 s (documented, no new threshold)
- A wrong-view period shorter than 1 s can hide part of a rep that is still counted. Synthetic: about 0.67 s unseen
  centred on the top still counts a full rep, with the peak under-measured (142 vs true 160 deg) and the hold shortened.
- A counted rep is always built from observed samples: the top cannot be invented, but the hold and return can be
  partly unseen.
- Frequency: 11 Dec replays, 12 of 640 counted reps contain a 0.35-1.0 s unseen interval, all cross-exercise; 0 of 68
  own-exercise reps. Real own-exercise sources (15 phone runs of 12 Dec + 13 internet videos, 178 reps): 0.
- Adversarial QA: 520 loss start/duration cases, exactly one record each, no duplicates; reps completed before a loss
  always count once. VP8 tests the debounce only (its flicker never reaches a view event).
