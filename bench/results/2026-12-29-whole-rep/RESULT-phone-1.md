# Whole-rep check, phone session 1 (PHYSICAL, owner's phone, 29 Dec 2026, solo)

Protocol: `PHONE-PROTOCOL.md` (pass marks fixed before this session). The owner had no helper, so parts 6-8 (another
person, same-spot swap, smooth swap) were **not tested**. No screen recording was received; truth is the protocol's
instructed count. Diagnostics files stay outside the repository (`data/phone-wr-2026-12-29/`); counts and times only.

**Setup recorded in the files:** Android 10, Chrome, front camera 960×1280, GPU, main-thread inference, one-person mode,
experimental engine, `wholeRepIdentity: true` (test account), build `ed20340-dirty` of 28 Dec 20:23 UTC (the attempt-2
code committed as 9f023ae a minute later).

| Part | Instructed | Counted live | Discarded | Pass mark | Result |
|---|---|---|---|---|---|
| 1 slow squats | 10 | 10 | 0 | all count, 0 discards | pass |
| 2 normal-pace squats | 10 | 10 | 0 | all count, 0 discards | pass |
| 3 hand wave on squats 2 and 4 | 5 (2 blocked) | 5 | 0 | blocked reps discarded | **not exercised**: no frame was lost and no leg joint dipped below 0.5 visibility inside any rep; the camera never lost you |
| 4 hand wave at the start of squat 3 | 5 (1 blocked) | 5 | 0 | blocked rep discarded | **not exercised** (same) |
| 5 step out 5 s and back | 6 | 6 (3 + 3) | 0 | all count, 0 discards | pass (tracking lost and regained between reps) |
| 6-8 helper, swaps | - | - | - | - | **not tested** |
| 9 shoulder abduction | 10 (owner confirmed; the plan was 1 set of 10) | 10 | 0 | all count, 0 discards | pass |

- **Rep accuracy (solo parts 1, 2, 5, 9):** 36 of 36 counted (26 squats + 10 raises).
- **False discards:** 0 in 36 squats and 10 raises (pass mark 0). The "tracking was interrupted" line never appeared.
- **Angles (ROM):** replaying all six sessions with the check off and on gives identical outcomes and depths for every
  movement (46 of 46).
- **Speed (like for like with 25 Dec):** model time median 27-29 ms (p95 37-38), about 20 results/s, camera-to-result
  median 40-41 ms (p95 66-71). 25 Dec: 32.8 ms, 19.1-19.4/s, 39-40 ms. Pass.
- **Still steadiness:** **not comparable**: this routine has no 20 s stand-still; the pauses between reps include
  getting into place. The cleanest stretch (part 4) gives 0.0029 torso lengths per frame against 0.0020-0.0023 on 25 Dec.
- **Patient experience:** nothing to judge yet, since no movement was discarded.

## What this session shows
- With the check on, normal solo exercise is unaffected on the phone: every rep counted, nothing discarded, same depths,
  same speed. That is the most important patient-facing condition, and it passes.
- It does **not** show that interrupted or wrong-person reps are removed on a phone: the hand waves did not interrupt
  tracking, and no second person took part. Those remain tested only on recordings and in simulation.

## Next phone session (needs a helper for 6-8)
- For a real interruption: cover the lens fully with your palm for about 1 s at the bottom of a squat, or lean
  half out of the picture.
- Parts 6-8 with a helper; a screen recording for truth.
