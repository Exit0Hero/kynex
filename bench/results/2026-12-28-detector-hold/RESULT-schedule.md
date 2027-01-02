# Scheduled and event-triggered detection: FAILED candidates (29 Dec 2026)

Rules frozen before running: `CRITERIA-schedule.md` (186a337). Only *when* the detector runs changed; the hold rules
and constants were not touched. Evidence: RECORDED composites (real MediaPipe, real detector boxes on pasted
two-person scenes). Bench-only code: `bench/src/detector-schedule.ts`; `DH_SCHED=` in `adaptive-replay.ts` and
`eval-videos.ts`.

| Schedule | Detector runs (share of frames) | NanoDet wrong-person frames | EfficientDet wrong-person frames | Mirror/background reps lost |
|---|---|---|---|---|
| Every frame (reference) | 100 % | 21 | 22 | yes (both) |
| P3 (every 0.2 s) | 33 % | 36 | 28 | yes |
| P6 (every 0.4 s) | 17 % | 50 | 35 | yes |
| P15 (every 1 s) | 7 % | 119 | 122 | yes |
| P6 + triggers | 38-39 % | 45 | 38 | yes |
| P15 + triggers | 26 % | 81 | 86 | yes |
| (limit, AS-2 = DH-2) | - | ≤ 19 | ≤ 19 | none |

No wrong reps in any row; median recovery 0.6 s in every row.

**Verdict: every schedule fails AS-2 with both detectors.**
- Running less often lets more wrong-person frames through, roughly in proportion to the gap between runs.
- The triggers (end of tracking loss, reacquisition, torso jump or resize, while holding) fired on about a fifth of
  frames, but too late: the torso jump fires *after* the pose model has already moved onto the other person, and the
  hold then needs a fresh detector result 3 frames later. They protect less than the plain 3-frame schedule.
- The mirror and background false pauses come from the hold's rules, not from the schedule, so no schedule removes
  them.

These are **failed candidates under the tested configurations** (two detectors, 6 schedules, the attempt-2 hold
rules). They stay bench-only; nothing is in the app.

## Real single-person clips (DH-3 part of AS-2; limit ≥ 28 / 36 exact and total error ≤ 24)
| Schedule | NanoDet exact / error (detector runs) | EfficientDet exact / error (detector runs) |
|---|---|---|
| Every frame | 27 / 35 (100 %) | 23 / 47 (100 %) |
| P6 | 27 / 34 (17 %) | 24 / 43 (17 %) |
| P6 + triggers | 27 / 34 (25 %) | 24 / 44 (28 %) |
| P15 + triggers | 28 / 32 (15 %) | 24 / 42 (18 %) |
Fewer runs mean slightly fewer false pauses, but no schedule meets the error limit, and the composite safety limit
fails for all of them.

> **Correction, 2 Jan 2027** (`bench/results/2027-01-01-extraction-integrity/AUDIT.md`): the EfficientDet column used boxes from the wrong video on 23 clips. Corrected: every frame 26 / 38, P6 27 / 35, P6 + triggers 27 / 35, P15 + triggers 27 / 34. No schedule reaches 28 exact or error 24, and the composite limit is unaffected: still FAIL.

