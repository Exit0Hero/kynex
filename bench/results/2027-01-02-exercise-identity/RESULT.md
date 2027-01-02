# All 36 exercises: what is measured, and is it the right exercise? (2 Jan 2027)

No phone test, no patients. `exerciseIdentity` is **off for everyone**. Limits: `CRITERIA.md`, frozen in `efb46014` before any unseen person was opened.
Data, all CC BY 4.0: UL-RED (Liverpool, doi 10.17638/datacat.liverpool.ac.uk/2729, 10 people, laboratory markers), 3D-HPE (Zenodo 10408307, 8 people, pose model beside Qualisys), prehabilitation set (Zenodo 19866202), MM-Fit (Zenodo 7672767). In UL-RED the body points are re-made from markers, so it tests the movement logic, not the camera (SIMULATED from real movement). The rest is RECORDED VIDEO or its body points.

## 1. Wrong exercise (today's test-account settings, then with the new checks)
| | Before | After | |
|---|---|---|---|
| Genuine repetitions, development | 204 + 799 + 328 | the same | none lost |
| Genuine repetitions, unseen gym people | 242 | 242 | none lost |
| Wrong counts, development (UL-RED) | 458 | 149 | 67 % fewer |
| **Wrong counts, unseen (UL-RED, 5 people)** | 443 | **148** | 67 % fewer |
| **Wrong counts, unseen (gym, 3 people)** | 204 | **79** | 61 % fewer |
| Unseen, shallow ones included | 1,510 | 703 | 53 % fewer |
| Unseen: knee raises or lunges as sit-to-stand, curl, hip extension | 99 | 9 | 91 % fewer |
| Unseen: marching, of about 60 steps | 23 full, 4 shallow | 47 full, 8 shallow | |

| Limit | Result |
|---|---|
| I1 none lost | Passed |
| I2 half the wrong counts | Passed. With shallow ones, UL-RED unseen alone is 48 % |
| I3 90 % fewer | Development 87 %: **missed narrowly**. Unseen 91 % |
| I4 | Sit-to-stand: every rise followed by sitting down again counted (10 development, 6 unseen; 8 and 6 before). Rises at the end of a recording are not, because nobody sits down. Marching 78 % full in both groups: **missed** |
| I5 unseen | I1 and I2 passed |

Both attempts are used. The first refused 19 genuine side leg raises and was corrected.

**Still wrong, unseen:** chin tuck 57 (the heads in UL-RED are drawn, so this cannot be judged there), elbow curl 25, side bend 11, side leg raise 11, calf raise 9, sit-to-stand 9 (one person's lunges).
**No genuine recording of a person yet:** hamstring curl, shoulder shrug, band rows, wall band, and the floor exercises. Their checks were only tried on the app's own AI-made demonstration videos, which is weak evidence. A search found no openly licensed set that has them.

## 2. Does the counter measure the named joint? (same markers for both numbers, 10 people)
| Exercise | At the top: counter, true joint angle | Verdict |
|---|---|---|
| Squat, sit-to-stand, knee extension, arm raises | no difference | Right joint. Arm raises do not say in which direction the arm went |
| Marching | +3 (-5 to +7) | Right. Standing still already reads 28 |
| **Hip extension** | **43, 24: +17 (-3 to +43)** | Forward lean is counted as leg movement |
| **Side leg raise** | 63, 52: +9 (-1 to +25) | Body lean is counted as leg movement |
| Lunge | | The back knee was used in 32 of 70; `frontKnee` reports the front one |

`observations.jointAngle` now carries the true joint angle beside the counter's number when the option is on. Counting and limits do not use it.
Read from the code, not measured: forward bend mixes hip and back; neck rotation counts turning the whole body; corner stretch accepted any lean (now forward only); belt stretch accepted sitting (now lying only); rows do not check that the elbow passes the body; side walking does not check that the person travels; single leg stance can take a staggered stance for a lift.

## 3. Is the pose model right? (independent laboratory angle, 8 people)
| Movement | True range | Model range | Error at the top | At rest |
|---|---|---|---|---|
| Arm forward | 86 | 98 | +12 | +5 |
| Arm to the side | 126 | 133 | +15 | +8 |
| **Elbow bend** | **94** | **75** | **-26** | -7 |
| Overhead press | 129 | 141 | +14 | +3 |
| Side leg raise | 38 | 35 | +6 | +12 |
| Squat knee (6 of 8 files matched) | 94 | 87 | +3 | +9 |
| March, thigh | 77 | 71 | -10 | -3 |
| Seated knee extension (7 of 8) | 77 | 66 | -9 | -1 |

Medians in degrees. The two clocks were lined up by best match, so delay is not measured. This set's own pose model version, not our phone.

**This explains a real miss.** In five gym recordings of curls the counter saw 49 curls and called every one shallow: the model reads about 85 degrees where a full curl needs 70. The limit was not touched. Correcting the model's elbow angle is a new item and needs its own limits.

Consistency is not accuracy: earlier repeat-to-repeat figures say nothing about the errors above.

## Not usable
The smartphone and OptiTrack set (Zenodo 19720803) holds no video, only another model's points, so it cannot test our camera.

## Decision
Keep `exerciseIdentity` off until the owner approves it for test accounts. Patients unchanged.
