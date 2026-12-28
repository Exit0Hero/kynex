# Tracking-gap sweep: result (28 Dec 2026)

Rules `CRITERIA.md` (6c8133e, before the run). SYNTHETIC. `node bench/camera/gap-sweep.ts`; regression test
`bench/test/gap-sweep.test.ts`.

**Controls (6 full reps, no gap):** neck rotation 6, shoulder abduction 6, side bend 6, squat 6 -> judged.
Forward bend, back extension, sit-to-stand, forward lunge and calf raise counted 0 with the generator's approximate
movements -> reported, not judged (the generator cannot make those movements faithfully).

**192 cases** (4 exercises x 4 gap positions x 6 lengths x plain / re-acquired), default patient options:

| Rule | Failures |
|---|---|
| G1 no extra rep | **0** |
| G3 no rep joined across an identity break | **0** |
| G2 at most one rep lost beyond those hidden | **36**: all re-acquired, neck rotation 18 + side bend 18 (up to 4 reps lost) |

Plain gaps of 0.1-4 s at rest, rising, peak or lowering never lose a rep beyond those the gap hid, for all four.

**Cause of the 36:** a re-acquired frame clears the standing reference of the 8 active exercises that use one; retaking
it needs 1.5 s of stillness, so a person who carries on exercising is not counted for the rest of the set (12.2 s
"calibrating" with 6 retries in one traced case). Fix attempts: `RESULT-reacquired-reference-attempt1.md` (failed R1,
36 -> 2) and `RESULT-reacquired-reference-attempt2.md`.
