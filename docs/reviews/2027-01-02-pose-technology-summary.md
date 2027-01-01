# Other body-tracking technologies: summary (2 Jan 2027)

Desk research only; nothing installed, signed up for, or sent. Supplier comparison, prices and draft questions are kept outside
this public repository. Public sources read 2 Jan 2027. Not legal advice. Production unchanged; patient use NO-GO.

## Answer
1. **No drop-in replacement was found.** Nothing combines heels, toes, neck, 3-D, browser use, clear rights and independent accuracy evidence.
2. **No independent evidence was found that any exercise SDK counts repetitions correctly.**
3. A faster model alone would not help: ours takes about 33 ms, and the test phone delivers a new picture about every 50 ms.
4. The newer MediaPipe web releases (1.4.0, 1.5.0; we use 1.2.3) bring no new pose model in the notes read.

## Models
| Technology | Phone browser | Heels and toes | Rights | Verdict |
|---|---|---|---|---|
| MediaPipe Full (today) | yes | yes | Apache 2.0, clearest found | keep |
| Same model, camera run by the Android app | Android app only | yes | same | possible trial, **owner's decision first** (below) |
| PoseTrackerNet (1 Dec 2026) | yes | yes, plus neck; 2-D only | paid plan; training data not published; may not be used in a competing product | possible trial after written answers |
| RF-DETR Keypoint, YOLO26-pose, Apple Vision 2-D | varies | no feet | varies | reject |
| ML Kit | no | yes, same 33 points | beta | reject: no gain shown |
| RTMPose, RTMO, DWPose | own port | varies | weights still unclear | licence block unchanged |
| Sapiens2, SAM 3D Body | no, large graphics card | yes | Sapiens2 bars biometric processing | reject: video would leave the phone |

## The camera trial needs a decision, because it touches a closed item
"Camera exposure and 30 FPS" was **closed on 24 Dec** ([plan](../CAMERA-ARCHITECTURE-PLAN-2026-12-24.md)): the browser still delivered
20 pictures a second, the owner's rule is no forced manual exposure, and the model could not use more pictures.
What is different: the Android app can ask for a picture-rate range while exposure stays automatic, and one-person mode (33 ms) could
use about 30 pictures a second. Not known: whether our phone offers a fixed 30, and how much darker the picture becomes.
This is an argument, **not a measurement**. It stays closed unless the owner reopens it.

## Conditions for any trial
Rule written before the first run; development set only, never the independent labels; movement clips and no-movement clips
reported separately; volunteers, never patients; clips whose consent allows use in an outside product.
