# Sprint 3 Day 4: occlusion-aware measurement and exercise-specific uncertainty (criteria frozen before any Day 4 code)

Rows S3-6 and S3-7 of `docs/sprint-3/ACCEPTANCE-CRITERIA.md`, made exact here, plus the owner's additions of
31 Dec 2026. Nothing is switched on for anyone: every new output exists only with switch `measurementEpisodes` on.

## Owner's additions (31 Dec), as design rules (test or review)
- O-1 One pipeline: camera orientation (body turn), joint visibility and measurement confidence are computed inside
  the existing tracker (`ExerciseTracker`, the one main camera pipeline) and carried on each movement episode. No
  second camera, model or angle calculation.
- O-2 Stored in the post-session report data: each exercise result saved by the app may carry a `measurement` block
  (episodes with orientation, visibility class, confidence, reliability and exclusion reasons; evidence tier;
  `clinicallyValidated: false`). Only sent when the switch is on; optional in the API, so older builds and reports are
  unchanged; stored as its own column. What the report screen shows is not changed (a screen change needs mobile and PC
  mockups and approval first, D-055).
- O-3 Excluded from recovery comparisons: an unreliable episode (not fully seen, outside the exercise's view limit,
  or not measured) never becomes an assessment trial; the weekly comparison therefore never uses it. Unit tested.
- O-4 Live screen unchanged: no new live text, cue, voice line or overlay (positioning guidance stays as it is).
- O-5 Labels: every view limit and band carries its tier (SIMULATED) and `clinicallyValidated: false`; none is
  described as a clinical threshold.
- O-6 S3-4a stays recorded as failed; the occlusion-related arm error is investigated here under S3-6 / S3-7 without
  widening any benchmark (7.5 deg stays).

## Visibility classes (no new threshold)
A required joint is "clearly seen" on a frame when its visibility is at least 0.5: the tracker's existing
`minVisibility`, applied per joint instead of to the mean. Per episode, over its frames from start to end:
- **fully seen**: every frame measured and every required joint of that side clearly seen;
- **hidden**: the peak frame has a required joint not clearly seen or is not measured, or fewer than half the frames
  are fully seen;
- **partly seen**: otherwise.
Partly seen and hidden episodes are **excluded** (no wider band is used). Orientation: body turn at the episode peak
(the tracker's own turn); outside `VIEW_LIMITS` = excluded. Confidence: mean of the per-frame minimum required-joint
visibility over the episode (reported only).

## Rules
| Rule | Data | Pass when |
|---|---|---|
| S3-6 | squat, arm raise (alternating), marching; "occlusion" and "combined" sets; normal speed; 15 and 30 fps; seeds 501-540; episodes matched to generator truth as in Day 1 | every episode classed; hidden episodes never included (0); of included episodes, those whose active-range error exceeds their own band: at most 5 % per exercise |
| S3-7 | bands set on development seeds 101-140 (all six sets), one per exercise x view (front) x class (fully seen): the 95th percentile of active-range error, rounded up to 0.5 deg | on seeds 501-540 (all six sets) each band covers at least 95 % of its included episodes; each band states tier, trials and seeds; no band below its measured 95th percentile on 501-540 (if it is, recorded as failed, not widened) |
| O-2/O-3 | unit | switch off: no `measurement` in the saved result and API/DB unchanged for old payloads; switch on: the block round-trips through the API; unreliable episodes give no trial |
| O-4 | review + test | live text and voice catalogues unchanged (existing coverage tests pass unchanged) |

Plus G1, G2 identical with every switch off; G3; G5. At most two attempts per rule; failed rules recorded and kept.
Real occlusion and real visibility: PENDING (physical, recorded-video tier where hand marks exist).
