# How accurate are our joint angles? (2 Jan 2027)

Patient use stays NO-GO. Nothing changed for patients. Limits: `CRITERIA.md`.
Reference: COMFI (Zenodo 18163808, CC BY 4.0), laboratory joint centres and joint angles beside video from two cameras in front and two behind. **No side view.** 9 development people; 9 kept for verification. RECORDED VIDEO, read on a laptop with the app's own model, not a phone. Knee, hip and trunk: 7 people so far; side leg raise on video: 2.

## 1. Camera error and formula error, kept apart (degrees)
Camera error = our formula on camera points minus our formula on laboratory joint centres. Formula error = our formula on laboratory centres minus the laboratory's own angle (development people).

| Angle | Camera: mean abs, rms, bias, 95 % | Range error | At the top of the movement | Spread of bias between recordings | Formula: mean abs, rms, bias, 95 % |
|---|---|---|---|---|---|
| Elbow bend | 23.0, 28.5, -19.9, 58 | -35 | **-56** | 5.2 | 7.4, 9.1, +5.4, 17 |
| Arm raise (size only) | 9.1, 13.1, -0.1, 28 | +22 | +9 | 4.7 | no single matching laboratory angle |
| Knee bend | 18.2, 22.8, -7.3, 47 | -29 | -21 | 11.9 | 2.4, 3.0, -1.2, 6 |
| Hip bend (counter) | 21.4, 26.7, -15.2, 52 | -35 | -33 | 9.9 | 6.2, 7.6, +5.8, 14 |
| Side leg raise, hip line (new) | 5.9, 6.9, -3.1, 13 | -2 | -6 | 2.6 | 1.8, 2.2, -0.8, 4 |
| Trunk lean | 11.8, 14.5, -9.0, 27 | -15 | -19 | 5.0 | no single matching laboratory angle |

| Mean abs camera error by camera | Front, about 17 turned | Front | Behind, about 165 turned | Behind |
|---|---|---|---|---|
| Elbow | 18.5 | 19.3 | 26.6 | 27.1 |
| Arm raise | 9.0 | 9.1 | 9.0 | 9.4 |
| Knee | 16.4 | 14.5 | 21.9 | 22.1 |
| Hip | 19.7 | 21.8 | 22.3 | 22.4 |

Elbow per person: 19.3 to 27.0. The video runs 25 to 125 ms behind the laboratory rows; the shift was found from picture heights, never from an angle. "Spread" is between recordings, not repeat to repeat.
**Meaning:** the knee and elbow formulas are sound; the pose model's depth is the weak part. Facing the camera, a deep knee or hip bend reads too shallow.

## 2. Elbow: where the error comes from
| Possible cause | Finding |
|---|---|
| Pose model, depth | **Main cause.** At a real 150 degree bend we read about 90. With the laboratory's depth and our own picture positions it reads 120 to 154; with the laboratory's picture positions and our depth, about 100 to 114 |
| Camera position | Present everywhere; worse from behind |
| Angle definition and joint centres | +5, the other way |
| Smoothing | None: bias -19.9 with and without |
| Choice of moment | Not the cause: the loss is there in every picture at full bend |
| Larger pose model (heavy), 4 videos | Same loss at full bend (59 against 62), worse at rest, 3 times slower |

My first explanation (only the forearm is foreshortened) was incomplete: at full bend the elbow is also placed behind the shoulder.

**Correction tried (`elbowDepth`): FAILED, off for everyone.** It learns the person's own arm lengths and puts the missing depth back. Two engine attempts; about 25 formula variants were compared on the development people before them. Second attempt, development people:

| | Limit | Result |
|---|---|---|
| E1 bent past 90 | 40 % lower | 35 %: **failed** |
| E2 all positions, rms | 20 % lower | 7 %: **failed** (95 % point 58 to 51) |
| E3 no camera worse by 2 | | Passed |
| E4 shallow gym curls become full | 80 % | Passed: full curls 2 to 73 of 79 (8 recordings) |
| E5 no curl lost, no extra wrong counts | | **Failed:** 3 lost, and other gym exercises counted as full curls rose from 5 to 36 |

The 36-exercise table was not run with it: E5 had already failed. The 9 verification people were **not** used for it, so they are still unseen on video. Three of the eight gym recordings had served as unseen data for other questions; they are now development data for curls.

## 3. Measuring the right joint
**Side leg raise: fixed and verified.** The reported angle used the trunk as zero and blew up when the knee came forward. It is now the thigh against the line of the hips. It is reported only, for test accounts; no repetition is counted or refused by it.

| 9 unseen people, markers | Before | Now | Limit |
|---|---|---|---|
| F1 leg raised sideways, mean abs | 8.5 | **4.2** (51 % lower) | 5, and half |
| F2 whole recording, rms | 19.9 | **3.5** | 5 |
| F3 video, total error, 2 development people | 11.3 and 12.5 | 7.2 and 5.7 | not higher |
| F4 counts | | unchanged | |

F1 passed by a small margin. One of the 9 has no single camera file and was placed in another person's view; marker angles do not depend on it.

**Hip bend, hip extension: a limit of the camera.** Our hip error follows the laboratory's lower-back angle (correlation about 0.9 in most people). Two hip points cannot show the pelvis rolling forward or back, so we measure hip and lower back together. This must be said wherever a hip number is shown. COMFI has no hip extension exercise.
**Knee (squat, sit-to-stand):** right joint, formula within 3. **Arm raises:** size right, direction of the raise still not stated.

## 4. Marching
115 real knee lifts, 10 people, normal, fast and slow (UL-RED markers, SIMULATED picture): 113 seen, 94 full, 19 shallow, 2 marked not sure. All 19 shallow ones peaked below the limit (about 65 degrees). Speed is not the problem, and there is nothing to correct without lowering the limit. So the earlier "78 % full" was not a counting fault. On camera the thigh reads about 10 degrees low (3D-HPE), which will make some good steps look shallow.

## 5. Missing recordings
Still no open recording of hamstring curl, shoulder shrug, band rows, wall band or the floor exercises. UCOPhyRehab++ (Zenodo 17935737, CC BY 4.0, 27 people) has no normal video and only three joints of one limb. TheraPose is not released in full. REHAB24-6 and REHAB26 do not allow commercial use.

Run again: `node bench/camera/reference/benchmark.ts <ref-comfi> <reads> <people> [fix] [smooth]`, `formula.ts <ref-comfi> <people>`.
