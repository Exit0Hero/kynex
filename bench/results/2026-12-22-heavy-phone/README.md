# Heavy on a phone: result (22 Dec 2026)

Evidence tier: **PHYSICAL**, timing only, one phone, one run. Criteria: `CRITERIA.md`, frozen before the run.

Phone: Android, Chrome 159, GPU **Adreno 740** (Snapdragon 8 Gen 2 class, high-end; the owner's phone, believed to be
the iQOO Neo 9 used on 14 Dec). Front camera delivered 960 x 1280 portrait at 30 fps requested; frames came at
about 17 fps or less (the processing rate, below). Page `bench/camera/bottleneck/heavy-phone.html` at `74792d2`,
numPoses 2, GPU delegate, VIDEO mode. Owner squatting in view. Files: `phone-run-summary.json` (per-frame
times removed, camera identifiers removed), `phone-progress-log.txt` (3 s status lines).

| # | model | delegate | load s | detect ms median / p95 / max | processed fps | person % | valid |
|---|---|---|---|---|---|---|---|
| 1 | Full | GPU | 3.6 | 54.0 / 62.4 / 70 | 16.9 | 100 | yes |
| 2 | Heavy | GPU | 16.6 | 86.5 / 94.1 / 106 | 11.2 | 100 | yes |
| 3 | Full | **CPU** (GPU set-up hung > 20 s) | 32.9 | 107.8 / 138.3 / 192 | 9.7 | 75 | no (person < 90 %, not GPU) |
| 4 | Heavy | GPU | 2.5 | 85.1 / 92.4 / 153 | 11.4 | 100 | yes |

## Verdict: Heavy FAILS; it stays offline

| criterion | result | |
|---|---|---|
| 1. Heavy processed fps >= 24 | 11.3 | FAIL |
| 2. Heavy fps >= 80 % of Full's (GPU) | 11.3 / 16.9 = 67 % | FAIL |
| 3. Heavy p95 <= 50 ms | 92-94 ms | FAIL |
| 4. second Heavy segment median <= 1.25x first | 85.1 vs 86.5 ms | pass |
| 5. GPU used for both models | Full's second GPU set-up hung | FAIL |

Heavy costs about 1.6x Full per frame on a high-end phone. Patients' phones are mostly slower, so a pass on a
cheaper phone is not plausible. The visibility-recalibration experiment for Heavy is therefore **not started**: its
steadier landmarks (`../2026-12-22-landmarks`) cannot be afforded live. Heavy remains usable offline only (e.g.
re-analysing recordings).

## Two findings about the shipped model (Full), more important than the Heavy verdict

1. **Full itself runs below the app's target on this phone.** 54 ms per frame, 16.9 frames per second, with two
   people allowed (the patient setting), against a 27-30 fps target. This agrees with the 14 Dec measurement on the
   same phone (`docs/camera-evidence/2026-12-14_adaptive-person-inference-criteria.md`: two-person 54-55 ms, about
   19 fps). It is an existing limit, not new; it is now confirmed twice.
2. **GPU set-up of the pose model can hang on this phone, without any error.** Twice today: the owner's first run
   stopped at "Loading full" for minutes (before the page had a time limit), and in this run Full's second GPU set-up
   did not finish in 20 s (Heavy's set-up just before it took 16.6 s and succeeded). The app's `loadLandmarker`
   (`artifacts/web/src/lib/pose.ts:46-57`) waits for GPU set-up with no time limit and falls back to CPU only on an
   error, so a hang like this would leave the camera screen waiting indefinitely. Not yet reproduced inside the app
   itself; the bench page and the app use the same runtime version (tasks-vision 1.2.3) and the same call.
   A ~40 s freeze of the whole page also appears in the progress log (14:33:39-14:34:21) while the hung set-up was
   in progress.

Not changed here: the app, the engine and the 0.90 foot-room default.
