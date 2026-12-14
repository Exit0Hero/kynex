# Neck tracking with the existing face model — stage 1 (shadow) acceptance criteria

Frozen 12 Dec 2026, before implementation. Owner approved option B (bring the Movement Lab face tracking into neck sessions).
Cause (physical baseline 12 Dec): sessions use only the full-body pose model; head-and-shoulders framing drops the person
(neck side bend 19 %, chin tuck 32 % of frames with a pose).

Stage 1 only records; it never changes counting, feedback or saved results. The full-body pipeline stays the fallback.
No new model: the existing MediaPipe face landmarker in the existing regional worker (Phase 6/7).

| ID | Criterion | Check |
|---|---|---|
| NS1 | Runs only in neck-rotation, neck-side-bend and chin-tuck sessions, experimental engine (test accounts) | unit |
| NS2 | Never changes reps, holds, feedback or the saved result; output goes to camera diagnostics only | code review + unit |
| NS3 | At most one face request in flight; at most 5 per second; frames are dropped, never queued | unit |
| NS4 | Head yaw / pitch / roll in degrees from the face model's transformation matrix (known matrices give known angles) | unit |
| NS5 | Each sample records: face found, yaw/pitch/roll, and whether the body pose had both shoulders at the same moment (for later torso-compensation analysis) | unit |
| NS6 | A face-model load or inference failure is recorded once and stops only the shadow; the session carries on | unit |
| NS7 | Stopped and the worker terminated when the camera stops | unit |
| NS8 | 288 replays identical; original engine untouched | regression |

Physical evaluation (retest, owner-observed counts; not automated): face availability with close head-and-shoulders framing vs
the body pose; roll follows side bends, yaw follows rotations, pitch/position follows chin tucks. Facial tracking is NOT
assumed to measure clinical cervical range of motion. Stage 2 (using the face for counting) needs its own frozen criteria.
