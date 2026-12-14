# P4.3 secondary arbitration: robust (leave-one-out) identity, 10 Dec 2026

Defect (Phase 3): judge() required BOTH primary shoulders (and seen hips) to match the secondary before judging any
joint, and scaled distances by the primary's torso. A misplaced primary shoulder or hip therefore made the whole check
"no-subject": shoulder/hip errors of 0.5 torso were detected only 9-16% of the time.

Change (switch `secondaryRobustIdentity`, off): same person = at least 3 of the 4 torso anchors match (shoulders 0.3,
hips 0.45 torso) incl. a shoulder and a hip, exactly one such candidate; scale = the candidate's own torso (independent
of a misplaced primary anchor); the single outlier anchor is judged like any joint. Coordinates never moved, no depth.

Evidence: real development video (Google tfjs-models test clips), real MediaPipe Full primary vs real MoveNet output,
injected primary errors per frame and joint (`bench/models/veto.ts`, `veto.md`). Model agreement, not ground truth.

| | Standard identity | Robust identity |
|---|---|---|
| Clean joints disputed (false disputes) | 0-0.23% | 0-0.23% (identical) |
| Shoulder/hip error detected at 0.25 / 0.35 / 0.50 torso (Lightning crop) | 8-13% / 36-42% / 9-16% | 26-34% / 68-70% / **100%** |
| Limb error detected at 0.35 torso (Lightning crop) | 75-98% | 75-97% |
| Wrong-person candidates judged (beside by 0.6 / 1.0 torso, two anchors off) | 0 / 1110 trials | **0 / 1110** |

Limits: two short clips, single person; "camera perspectives" covered only by these two views (front-ish pose_1,
side-ish squats); MoveNet score calibration was not changed (MIN_SCORE 0.5 for both models).
