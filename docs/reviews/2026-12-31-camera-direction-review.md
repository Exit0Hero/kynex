# Camera direction review (31 Dec 2026)

> **Later the same day** ([result](../../bench/results/2026-12-31-simplification/RESULT.md)): 8 of the 12 refused squats were refused wrongly and 4 rightly.
> A light filter removes the delay but loses movements, so it was not adopted for counting. This review also left out the owner's own nine recordings.

## Verdict
**Keep the pose model and the counter. Stop adding layers. Remove the double smoothing, then prove the live camera on real
people against the other implementation.**

The programme made the live skeleton much steadier and faster on the phone. Since 22 December it has not improved counting on
real recordings, and Sprints 2 and 3 gave patients nothing in the live camera. The best-supported next fix is small.

## 1. Real recordings or simulation?
Each build on the same 36 labelled real clips (82 movements), `bench/camera/compare-builds.ts`:

| Build | Clips counted exactly | Total error |
|---|---|---|
| 18 Dec | 27 of 36 | 34 |
| 21 Dec | 28 of 36 | 25 |
| Sprint 1, 30 Dec | 28 of 36 | 24 |
| Today | 28 of 36 | 24 |

- **Sprint 2:** of 8 scorecard rows that passed with a real improvement, 2 rest on recorded video (both made by editing two
  clips together) and 6 on simulation. None on a live phone.
- **Sprints 3 and 3C:** every improvement is simulated. Real clips only showed that nothing changed.
- These 36 clips were also used during development, so they flatter us. **Claude counted them from still frames, not a person**, and
  changed one label after seeing the engine's result. We have no untouched, human-counted test set. That is the biggest gap.

## 2. What improved the live camera?
| Change | Evidence |
|---|---|
| One-person mode (26 Dec) | owner's phone: about 7 times steadier when still, 4 times when moving; 56 to 33 ms per frame |
| Drawing filter | trails by about 5 ms |
| Side-view squat and lunge start rules (21-22 Dec) | real clips: squat-1, squat-7, squat-8 and lunges-7 went from 0 counted to near or exact |
| Best movement depth recalculated after each rep | mostly simulated; it works around the lag in section 5 |

This work is in our copy of the app and its staging site. Our rules allow no production deploys, and I found no record of one.

## 3 and 4. What is on, and what is only a switch?
| Group | Count | Items |
|---|---|---|
| On for everyone | 7 | person lock, keep the patient when others are apart, reject bad frames, measurement smoothing, drawing smoothing, one run per camera frame, peak recalculation (plus one-person mode) |
| Test accounts only | 3 | left/right leg labels, background quality check, whole-rep identity check |
| Off | 24 | the other switches in `camera-switches.ts` on main (the background worker also needs a setting on a test device) |
| Not in the live camera at all | - | Sprint 3 and 3C measurement, baseline, weekly comparison; skeleton concepts A to D |

## 5. Why does the angle trail the skeleton?
The two come from different filters. The skeleton uses a fast one. The angle uses a slow one, set to about 1.2 Hz, that hardly
speeds up when the body moves. In one-person mode MediaPipe has **already smoothed** the points
([its source](https://github.com/google-ai-edge/mediapipe/blob/master/mediapipe/tasks/cc/vision/pose_landmarker/pose_landmarker_graph.cc),
"Apply smoothing filter only on the single pose landmarks"), so we smooth twice.

| Real recordings | Delay added to the angle | Angle error while moving, middle / 95th percentile | Delay added to the skeleton |
|---|---|---|---|
| 65 clips | 100 ms | 7.7 / 22.7 deg | 5 ms |
| Owner's phone, 11 captures | 100 ms | 11.1 / 24.7 deg | 5 ms |

The 29 degrees was seen in the skeleton prototype, which shows the engine's number. Today's patient exercise screen shows no
live angle, but the same late signal drives live counting, holds and coaching. The phone adds about 46 ms from camera to
screen before this.

## 6. Are we solving it or hiding it?
**Hiding it, so far.** Concept D shows the number only when the movement slows. Peak recalculation and Sprint 3C repair the
number afterwards. The failed hold-timing attempts were caused by the same filter.

Diagnostic run with the second filter off: real clips still count 28 of 36, error 24. The cost is more flicker when still:
0.09 to 0.18 deg per frame on the clips, 0.45 to 1.05 on the phone's one-person capture. One clip gains one extra partial
movement. So the likely fix is a faster setting, not no filter. Nothing was changed in the app.

## 7. Is the architecture too complicated?
**Yes.** 24 of 34 camera switches are off. The engine source grew from about 7,300 lines in the original repository to 12,600
on our main and 13,900 with Sprint 3C. The bench is another 13,400. Several layers repair damage from an earlier layer.

Where the 23 missed movements come from: 12 are three squat clips our start rules refuse (the 18 Dec build counted two of
them exactly), 6 are one calf raise clip, 3 one shoulder clip, 2 single misses. That is a start-up and
exercise-definition problem. None of the Sprint 2 or 3 work addresses it.

## 8. What could simplify it?
| Option | Use | Verdict |
|---|---|---|
| MediaPipe's own smoothing | replaces our second filter | **do first** |
| MediaPipe native in our existing Android wrapper (Capacitor) | control of exposure; the phone now delivers about 20 pictures a second because of its 50 ms exposure | **a small trial, after the head-to-head** |
| [QuickPose](https://quickpose.ai/sdk-pricing/) | ready counting and range of motion; itself built on MediaPipe; free up to 10 devices | useful as a benchmark; no accuracy evidence found |
| Sency, Kemtai | commercial motion coaching | ask for a trial only if we lose the head-to-head |
| [Google ML Kit](https://developers.google.com/ml-kit/vision/pose-detection) | 33 points, native only, beta | no clear gain over MediaPipe |
| RTMPose | faster model | blocked: no weights cleared for commercial use |
| Depth camera | [Technogym Checkup's spec sheet](https://www.technogym.com/marketing-support/download/5DD9F0A4-8897-4A72-BA38-4B8288B20AFA) lists an Intel RealSense depth camera | a clinic option, not a phone one |

## 9. Mywellness API
Full endpoint list read from the [public documentation](https://apidocs.mywellness.com/#f9db6248-81ce-478b-ad12-c12c34935260).
The linked section is "Update a facility user": names, contact details, groups.
- **It has no camera, pose, joint-angle or movement-tracking service.** It cannot improve or replace our camera.
- **Useful later:** training programmes, workout results, body measurements (read and save), activity upload (FIT or TCX files),
  and notifications when an exercise or measurement is done.
- **Limits:** a contract and key from Technogym; 30 calls a minute per endpoint and facility, or 60 per 15 minutes for the
  user-login route. The agreement needs a legal read, because it forbids using their materials to build a competing product or copy features.
- **Verdict:** a possible clinic integration. Not part of the camera path.

## 10. Fair comparison with the other implementation
I have not seen it, so I cannot say whether or why it is better. The original repository's current engine is probably not a
stand-in for it: on the same 36 clips it scores 14 of 36 with its live settings (its rule deliberately does not count the
first movement on each side) and 27 of 36 without that rule. It also normally runs in two-person mode, which this
test does not reproduce.

**Stage A, same videos.** Play identical files into both apps as the camera (Chrome accepts a video file as its camera; a native
app needs a build that reads a file). Use the 36 clips on our laptop, so no private video leaves it.
**Stage B, new real people.** 10 consenting adults, 5 exercises, one good and one ordinary home set-up: 100 clips neither
team has seen. Two people count each clip without seeing either app's result. Freeze both builds first.
**Stage C, live.** Both apps on the same model of phone, side by side, filmed in slow motion for delay.

| Measure | How |
|---|---|
| Starts without help | share of clips, and seconds to first count |
| Counting | exact clips, missed, invented |
| Delay | slow-motion film: body to skeleton, body to count |
| Steadiness | joint movement while standing still |
| Angle | against a physiotherapist's goniometer at held positions |
| Speed, heat, battery | 15-minute session |

**Decision rule, set before running:** the build that is better on starting and counting, and not worse on delay, becomes the
live camera. The other is archived. If the results are mixed, take the better capture layer and the better counter.

## Shortest path
1. **Freeze** Sprints 2, 3 and 3C as they are. No new layers, no simulated sprints, no skeleton concepts.
2. **Get the other implementation** (link, build or code) and run Stage A.
3. **Fix the double smoothing** once, judged on real clips and then one phone session. Proposed limits: angle delay at most
   30 ms, counting not worse than 28 of 36, no visible flicker.
4. **Fix start-up:** decide with the owner whether refusing usable clips is right. Start-foot-room 0.90 is a standing owner rule.
5. **Run Stages B and C** and pick one live camera.
6. **Simplify the winner:** remove the switches that lost.
7. **Only then** connect measurement and reports, after the goniometer study.

## Limits of this review
Lag is measured against the model's own output, not against true body position. Counts come from replayed landmarks, not live
video. The clips are few, and all development data.
