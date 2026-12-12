# Targeted physical retest: person re-acquisition (build 42807af) + viewpoint integrity

Build: dev/kynex-integrated 42807af (person re-acquisition + viewpoint integrity + prescription integrity).
Phone: https://192.168.31.75:3443, test patient, Account > Motion engine = experimental. USB connected (recorder ->
D:/dev/kynex-fixtures/phone-2026-12-13-reacq). Face-assisted counting stays OFF.
For every step: a second-phone video or an observer writes the REAL rep count and the times of each event.
App counts are never ground truth.

## Part A: person tracking (RQ17, RQ18)
| Step | Exercise | What to do | Record |
|---|---|---|---|
| A1 | Calf raise | 5 raises, then step back ~1 m (as if told to), wait, 5 more | Was the person picked up again (skeleton back)? How long? Did counting resume only after standing still in the start position? |
| A2 | Squat | 3 squats, step 1 m closer, 3 more | Same |
| A3 | Squat | 3 squats, step 1 m sideways, 3 more | Same |
| A4 | Squat | 3 squats, walk out of view ~5 s, return elsewhere, 3 more | Same; reps before leaving kept? |
| A5 | Glute bridge | Stand up, walk out and back, lie down again, 3 bridges | Re-acquired lying? |
| A6 | Any standing | Room as in the 12 Dec retest (the possible mirror/TV/poster in view) | Did tracking ever jump to the other source? Was the start blocked? |
| A7 | Any standing (optional, needs a helper) | Helper walks behind at a distance, then stands still in view | Counting continues? Any count from the helper? |
| A8 | Any | During a rep, turn and walk out mid-movement | That rep must NOT be counted |

## Part B: viewpoint integrity
Run V1–V7 from D:/dev/PHYSICAL-RETEST-VIEWPOINT-2026-12-12.md unchanged.

## After the retest
Tell Claude "done". Claude stops the recorder, server and relay and analyses the subject diagnostics (reason per
decision, candidate count/centre/size; no images). Batch 2 still waits.
