# Heavy visibility calibration: frozen criteria (23 Dec 2026, written before any calibrated result)

Context: Heavy's raw landmarks were 32 % steadier than Full's on the same frames, but its visibility scores run lower,
so the engine's gates (tuned on Full) withheld joints: required-joint coverage 84 % (Full) vs 49 % (Heavy), and a
squat rep lost (`../2026-12-22-landmarks`). Heavy already FAILED the phone timing criteria
(`../2026-12-22-heavy-phone`), so **no result here can put Heavy in the live app**. This decides whether Heavy is worth
using where time does not matter (offline re-analysis of recordings, reports, and as a reference in research), and
supplies the calibration an adaptive Full + Heavy study needs.

## Method (one attempt; a second only if the first fails for a reason that a different mapping could fix)

Per-joint quantile mapping of Heavy's visibility onto Full's distribution (image and world visibility), fitted on the
**dev** clips only, on frames where both models found the person at the same timestamp. Landmark positions are not
touched. Applied to every clip; nothing else changes (same engine, same thresholds).
Tool: `bench/camera/heavy-visibility-calibration.mjs`.

## Pass rules (decided on dev + val; held-out and test reported only)

1. required-joint coverage (median) >= Full's minus 5 points, on dev + val;
2. labelled exact clips >= Full and total |count error| <= Full, on dev + val;
3. zero false reps on the 13 negatives;
4. no labelled rep lost against Full on dev + val;
5. raw jitter (median) at least 10 % lower than Full's and limb-length CV not higher than Full's, on the same clips.

Model agreement is never used as accuracy: the counts compare with labels, the stability metrics with themselves.
