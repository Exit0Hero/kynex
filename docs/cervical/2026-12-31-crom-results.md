# Neck range of motion engine: results (31 December 2026)

Research only. **Not clinically validated.** Never compared with an angle instrument or tried on a phone. Specification:
`2026-12-31-crom-spec.md`. Study plan: `2026-12-31-crom-clinical-validation.md`. Engine version `crom-1.0.0`.

## Decision

| Question | Answer |
|---|---|
| Real patients | **NO-GO** |
| Side bend with the face model, test accounts | GO for collecting data behind the switch, then the owner's phone check |
| Rotation, flexion, extension | **NO-GO** for comparison: measured and stored at low confidence only (no screen for them yet) |
| Ear line without the face model | **NO-GO** as a measurement: reads low on real tilted heads |

## Existing and proposed

| | Approved test today (protocol 3) | Research engine |
|---|---|---|
| What is measured | Neck lever: base of the neck to the middle of the head, against the person's own shoulder line | How far the head itself tilts or turns against the upper body |
| Clinical relative | Goniometer: axis C7, moving arm along the head's midline | Inclinometer or CROM device on the head |
| Movements | Side bend | Side bend, rotation, flexion, extension |
| Source | Body model, 2D picture | Face model for the head, body model for the torso |
| Compensation | Shoulders must be still | Trunk bend, lean and turn, shrug, head forward, off-plane neck movement, each on its own |
| Shown to the patient | Yes, unchanged | Never; stored beside the test |

The two numbers answer different questions and are **never compared**: `neckLeverDegrees` and `peakROMDegrees`. On the same
recorded person the lever reads about 22 degrees and the head tilt about 38. The head tilts further than the line from
the neck's base to the head's middle leans. Which one Kynex should show is a clinical decision, not an engineering one.

## Landmarks, axes and formulas

```
        front view                         side view (looking to picture right)
      5 R eye   2 L eye                          ear 7/8 -----> 0 nose   head line
  8 R ear --- 0 nose --- 7 L ear                    |
             |                                      | neck
 12 R shoulder ------- 11 L shoulder           shoulder 11/12
             |                                      | trunk line
 24 R hip ----------- 23 L hip                    hip 23/24
```

X = the patient's left, Y = up, Z = forward. Left bend, left turn and flexion are positive.

- 3D: `R_relative = transpose(R_torso) x R_head`, `R_movement = R_relative x transpose(R_neutral)`, read as yaw, pitch, roll
  (order Ry Rx Rz). Quaternions inside.
- 2D front: `angle(right ear to left ear) - angle(right shoulder to left shoulder) - neutral`, aspect-corrected, wrapped.
- 2D side: `angle(ear to nose) - trunk lean - neutral`.
- **Change from the brief:** it asked for `transpose(R_neutral) x R_relative`. With a neutral pitched 25 degrees, a pure 60
  degree head turn then reads as more than 15 degrees of side bend. The order above reads 0. Both are in a unit test.

## Frozen criteria

| | Criterion | Result | Evidence |
|---|---|---|---|
| C1 | Known angles: mean error at most 3, 95th percentile at most 5 | **Pass**, attempt 2 | Simulated. Mean / 95th: 3D side bend 0.19 / 0.50; 2D side bend 0.52 / 1.30; 3D rotation and flexion 0.00 / 0.00 (the simulator gives the engine a perfect head, so this proves the maths only); 2D side view 2.94 / 4.60 |
| C2 | Jitter at most 1 degree | **Pass**, small sample | Recorded video: steadiest second of 3 recordings, worst 0.11 (face model); 6 recordings, worst 0.75 (ear line) |
| C3 | Every row of the brief's test table | **Pass** | Simulated, `cervical.test.ts`, 43 tests |
| C4 | A pure head turn never gives over 10 degrees of side bend at high or moderate confidence | **Not shown** | No such result appeared, but no turning recording gave a usable neutral, so it was not really tried |
| C5 | At most 0.2 ms a picture | **Pass** | 0.004 to 0.006 ms, engine only |
| C6 | Face model on real faces tilted by a known angle | **Pass** | 104 readings, 9 people, 10 to 30 degrees, picture and mirror: mean 0.31, 95th 0.76, worst 1.18. Leak into turn and nod: 95th 1.44. The picture was turned, not the neck |
| C7 | Picture rate falls at most 10 % | Attempt 1 **failed** (28 to 35 %), attempt 2 **pass** on the laptop | Real app, balanced off/on runs: 26.2 against 24.5 pictures a second (7 %). Single runs vary from 22 to 29. **No phone measurement** |
| C8 | Everything else unchanged with the switch off | **Pass** | No failure in: engine 1380 of 1381, original engine 41, app 897 of 922 (13 marked to do, 12 skipped, none from this work), server 493 of 494 (1 skipped), bench 46; type checks and build clean. `lib/motion` untouched. In the app the approved test gave the same tries with the switch on and off |

C1 attempt 1 failed because the near side was chosen by visibility and a 10 degree movement fell under the 8 degree start.
The side now comes from the way the person faces. The accuracy test starts counting at 4 degrees; the engine still starts at 8.

## What the recordings taught us

1. **The ear line reads low.** Against the face model it is 4 degrees low at 10 to 20, 6 at 20 to 30, and 12 to 20 beyond 30.
   Lines drawn on five faces agree with the face model by eye. So the brief's main side bend formula cannot be the primary
   measurement with this body model; it stays as a fallback, always low confidence.
2. **The shoulders' turn follows the head.** In two recordings the body model turned the shoulders 0.6 degrees for each degree
   of head turn (correlation 0.83 and 0.91). It is not known if the people did that or the model did. Rotation stays low.
3. **A held stretch was taken as neutral** and gave an 85 degree side bend. A tilted neutral is now refused (over 12 degrees
   of side bend, 30 of nod, 20 of turn) unless the physio raises the limit for that person, and an impossible angle gives no number.
4. **The engine quietly settled for the ear line** on a slow picture rate. It now waits for the face model when a face is found.

## Cost (this laptop, real app)

| | Pictures a second | One face look |
|---|---|---|
| Switch off | 26.2 (4 runs) | none, and the face model is not downloaded |
| Graphics chip, full picture | 9.1 to 9.6, against 12.9 to 13.9 off at that time | 35 ms |
| Processor, 320 dot picture (chosen) | 24.5 (4 runs) | about 25 ms, at least 5 looks a second |

The face model is 3.8 MB, runs on the device and loads only for the neck step with the switch on. The camera picture never leaves the phone.

## Limits

- No reference instrument, no phone, no test-retest, no patients. All limits for compensation and confidence are engineering
  starting values, not clinical ones.
- Turn and nod accuracy of the face model was never checked against a known angle.
- With only head and shoulders in view, shrug and trunk lean are reported as unknown, not as absent.
- Light and blur can lower confidence in the engine, but the app does not pass them in yet.
- The MediaPipe documentation does not state the face matrix's axes; they were established from pictures.
- The brief's normal ranges were not verified, and none is used by the engine.
- Speed, hold, targets and per-side settings work in the engine; there is no screen to set them. New screens need approval.

## Repeat it

`node --test test/cervical.test.ts` in `lib/motion-experimental`. Recordings stay outside the repository:
`bench/cervical/face-run.mjs` (both models), then `analyse.ts`, `coupling.ts` and `trace.ts`. The face file comes from
`node scripts/secondary-assets.mjs --regional` in `artifacts/web`. Switch: `?camcv=1`, test accounts only.
