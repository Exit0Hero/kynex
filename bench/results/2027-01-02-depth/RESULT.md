# Depth and measurement: results, 2 January 2027

Limits in `CRITERIA.md`, candidate in `FREEZE.md`. Nothing here is connected to the app. Patient use stays NO-GO.

## 1. What does not fix depth (RECORDED VIDEO against laboratory, nine development people, average of elbow, knee, hip and arm)

| Method | Error, degrees |
|---|---|
| MediaPipe today | 16.4 |
| Each person's true limb lengths, MediaPipe's directions | 17.0 |
| RTMW3D-x (369 MB) | 15.6 |
| True depth with MediaPipe's picture positions (ceiling, not a method) | 6.0 |

Limb-length calibration alone is a dead end: the direction is wrong, not the length.
RTMW3D-x is 5% better, not the 30% asked for. It is better on deep elbow bends (20.7 against 52.4) and worse on knees from the front. Limb lengths are less steady (forearm 10.8% against 7.7%), the file is 12 times the size limit, and part of its training data has unclear terms. REJECTED as a replacement.

## 2. Learned correction behind MediaPipe (A, development)

Each person scored by a version that never saw them: **16.4 to 7.1**. Knee 15.4 to 8.3, hip 18.1 to 6.6, elbow 22.9 to 9.4, arm 9.1 to 4.0, better from all four cameras. Elbow bent over 90: 52.5 to 17.9.
Limb lengths come out less steady than MediaPipe's (forearm 10.0% against 7.6%): as it comes, P4 fails. Holding each limb at its running median length gives 3.1% and changes no angle.
In the app's language: same angles as the trained version, 3.8 MB, about 2.3 ms a picture on the laptop. Not timed on a phone.

**It does not carry over to a movement it never saw.** Squat and sit-to-stand left out of training: 19.4 against 18.0 for MediaPipe, while it still expected to be only 3 degrees wrong. It cannot tell that a movement is new to it. So a fixed list decides where it may be used.
Movement known only from marker recordings, no camera: 19.1 if MediaPipe's depth is shown to the network, **13.7 if it is hidden**. That is a way to add exercises without new filming. One run, not frozen, not verified.

## 3. Impossible measurements (D, development)

Where the correction and MediaPipe disagree most (limit set on other people), MediaPipe is 2.4 (elbow), 3.7 (arm), 2.9 (knee) and 3.3 (hip) times as wrong as elsewhere, with 12 to 13% of pictures marked on average. One person reached 32% (knee). Only on movements the network was trained on. The network's own "how sure am I" is too optimistic (says under 4, really 6.0) and is not good enough for knee and hip.

## 4. Camera position (C, MediaPipe, same moments seen from two sides)

| Exercise | Evidence | Recommendation |
|---|---|---|
| Squat, sit-to-stand | knee bent over 70: front 14, back 27; hip 26 against 37 (9 people) | face the camera, never the back |
| Elbow curl | front 19, back 27 (9 people); bent over 90: front 53, back 51 | face the camera; no position cures the deep bend |
| Elbow while lifting, bent over 70 | front 41, half-front 37, side 47 (6 people) | do not turn sideways for the elbow |
| Marching, side leg raise | knee: back 9, front 17 (6 people); hip the same | better from behind, but the patient cannot see the screen: not recommended |
| Arm raise | front 9, back 9 (9 people); over 70 from the side 11, from behind 14 | no change |
| Deep squat from the side | too few shared moments | NO VERDICT. Sit-to-stand is side-on today; its side view is still unmeasured |

## 5. Recognised is not the same as well done

UI-PRMD (public domain): the same ten people doing each movement properly and wrongly on purpose. Markers, no camera, so this tests the rules (SIMULATED picture from real movement).

| Movement | Properly: recognised, accepted without fault | Wrongly: recognised, accepted without fault | Wrong ones caught |
|---|---|---|---|
| Squat | 90, 90 | 88, 44 | 50% |
| Lunge | 80, 80 | 69, 59 | 14% |
| Sit-to-stand | 69, 69 | 57, 57 | 0% |
| Arm raise to the side | 91, 85 | 81, 9 | 89% |

No false fault in 330 recognised proper repetitions. About one repetition a person is missed, and 31 of 100 in sit-to-stand.
Lunge and sit-to-stand need quality rules; what counts as wrong is for a physiotherapist to say.

Camera against laboratory on the same repetitions: squats 232 of 232 matched. Sideways lean agrees to about 1 to 3 degrees; 173 of 232 squats were "not judged" by one of the two because the person stood turned, and of the other 59 the laboratory points showed 12 leans the camera did not. Elbow drifting: 27 false alarms against 4 right, caused by the same depth error.
Outside evidence: a study with two clinicians found lean near expert level from one camera (F1 0.92) and shoulder hiking not fit for use (0.50 to 0.55), doi 10.5281/zenodo.21747009.
