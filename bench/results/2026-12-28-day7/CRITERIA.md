# Day 7: independent validation and release readiness, frozen criteria (28 Dec 2026, before any run)

**Freeze:** no engine or switch change after this commit; Day 7 only measures. Experimental switches stay off for
patients: `sideModeUnassessed` (D-FORM-2), `reacquiredReference` (gap), `limbSwapRestore` (H13); the detector hold
and the identity lock are closed and unwired.

## Locked test set (RECORDED VIDEO, count labels by people; never used for tuning)
The 31 clips in the `heldout` (8), `test` (10) and `neg` (13, no exercise) splits of `map-all.tsv`, landmarks
`data/poses-gpu-full`. Three engines on identical landmarks:
- **Original:** the original Kynex engine (`lib/motion`, its own smoother, placement on), no identity guard;
- **Patient setting today:** `lib/motion-experimental` with today's patient chain (guard, integrity, peak refinement);
- **Candidate:** today's patient setting plus the three off-by-default fixes (SU, RR, LR).

Rules:
- **V1:** patient setting: 0 false reps on the 13 negative clips.
- **V2:** candidate: total count error and exact-count clips no worse than the patient setting; 0 false reps on
  negatives.
- **V3 (report):** original vs patient setting vs candidate: exact counts, total error, false reps on negatives, per
  exercise.

## Synthetic suite (SYNTHETIC)
- **V4 (report):** original engine vs patient setting on the full synthetic suite (2,160 sequences).

## Final assessment
Written from frozen results only; every figure carries its evidence tier; no clinical-readiness claim from synthetic
or recorded-video evidence alone; TrueMotion comparison only against publicly documented claims.
