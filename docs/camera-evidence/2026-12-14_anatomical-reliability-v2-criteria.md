# Phase 8: anatomical reliability v2 (branch feat/anatomical-reliability-v2 from 4ee1422)

Status: Stage 1 baseline recorded; Stage 2 criteria FROZEN in this commit, before any code change.
Engineering metrics only. No independent anatomical ground truth exists for these sequences.

## Stage 1 baseline (4ee1422)

Inputs:
- 36 Multi-View RGB videos: dev subjects 1–2, the cached MediaPipe Full 2-pose output, the same model as the app.
- 9 phone retest runs (2026-12-12, iQOO Neo 9; exercise known from the plan order).
- No held-out data.

Chain: SubjectContinuity → PoseIntegrity → PoseSmoother (experimental). "Model" = the selected pose before our layers; "live" = after them.

Tools (`bench/datasets/tools/benchmark/`):
- `anatomy-baseline.mts`, with env `CHAIN=both|integ|smooth`.
- `anatomy-summary.cjs`.
- `world-flips.mts`.

Raw results: `D:/dev/kynex-datasets/derived/anatomy/` (not committed).

| Problem | Measured (selected rows) | Where it comes from |
|---|---|---|
| 1 Foot/ankle | Availability (vis ≥ 0.5) ankle/heel/toe: phone calf raise .64/.44/.56 (model), .44/.42/.38 (live); squat side .69/.74/.82; front and diagonal ≥ .95. | Pose model (visibility); smoother gate lowers calf further. |
| 2 Side view | Image jitter of the feet, p90 (torso lengths/frame): shoulder side .87 (model); front .04. | Pose model. |
| 3 Segment-length jumps | World bone-length jumps (ratio outside 0.70–1.43 frame to frame), legs + feet per min, model → live: shoulder side 296 → 326; phone shoulder flexion 22 → 164; squat side 37 → 7.5; glute bridge 245 → 3. World thigh CV, phone shoulder flexion, .06 → .21; heel CV .06 → .48. | Pose model flips; **our smoother amplifies them in side views** (see below). |
| 4 Left/right | Image L/R swap events/min (model): lunge ankles 5.5, shoulder side ankles 3.9, squat side 1.2; front and diagonal 0. Live 0 only because smoothing blends across the swap. | Pose model. |
| 5 2D vs 3D angle | Knee \|2D−3D\| p50: squat front 36°, side 4–5°; elbow front 19–22°. | Expected projection (foreshortening) in front views; not a defect by itself. |
| 6 Cervical | Nose-offset second-difference p90 (shoulder widths): chin tuck .91 (model) → .31 (live). | Pose model jitter; smoother already helps. |

### Mechanism of the largest reproducible problem (3)

The model's estimated-3D (world) skeleton turns **upside down** between consecutive frames: torso up-vector reversal. Example: phone shoulder flexion, right knee y +0.397 → −0.388 m, while raw thigh length stays 0.40 m.

PoseSmoother filters each world coordinate independently, so it interpolates through the flip. Example: the smoothed thigh measures 0.02–0.27 m for several frames. Integrity does not contribute: CHAIN=integ equals model.

Torso up-vector reversals per minute (model): shoulder side 56.6, phone shoulder flexion 29.5, squat side 27.1, phone squat 16.4, phone lunge 10.0, glute bridge 0.7; all front, diagonal and other phone runs ≤ 0.5.

## Stage 2 candidate (selected)

On a frame whose raw world torso up-vector reverses relative to the previous frame (angle > 90°, frames ≤ 250 ms apart), PoseSmoother re-initialises **all world-coordinate filters** from that frame's raw values, and marks the frame `worldReset` (metadata).

- Image-plane smoothing is untouched.
- Nothing is invented: the reset uses only the model's own coordinates. Hidden joints stay hidden, and the visibility gating is unchanged.
- Experimental engine only; the original engine's smoother is not touched.

Parameter: FLIP_ANGLE = 90° (dot product < 0). Rationale: a 90° torso rotation in one frame at 14–15 fps is > 1,300°/s, which is physically implausible. Sensitivity sweep 60°/90°/120°.

## Acceptance criteria (frozen)

- **AR1:** Affected groups (shoulder side, squat side, phone shoulder flexion, phone squat, phone lunge): live world bone-length jumps/min (12 bones) fall by ≥ 50 % against the 4ee1422 live baseline.
- **AR2:** Same groups: mean live world thigh/shank/heel/foot CV falls by ≥ 30 %.
- **AR3:** No material regression elsewhere. In every other group, live length jumps/min and world CV are not worse than baseline by more than 10 % (or +0.5/min).
- **AR4:** Image-plane landmarks after smoothing are identical to baseline on all 45 sequences.
- **AR5:** Peak attenuation and lag of the primary world angle (squat knee, curl elbow; phone: the exercise's angle where defined) against the model series. In unaffected groups: no change. In affected groups: reported, and the median peak change must not exceed baseline attenuation.
- **AR6:** Engine results (full/partial/uncertain reps) on the 36 Multi-View videos: any change only in sequences with ≥ 1 reset, each listed. No label-based accuracy claim.
- **AR7:** The 288 cross-exercise replays (ident2): differences only in replays with ≥ 1 reset, each listed and explained. No unexplained difference.
- **AR8:** tsc, experimental (897), original (41) and web test suites pass, including the frozen BG, RQ and viewpoint tests. New unit tests: a flip resets world filters; no reset under normal motion; image untouched; hidden joints stay hidden.
- **AR9:** Original engine (`lib/motion`) byte-identical. Change confined to `lib/motion-experimental` (test accounts only).
- **AR10:** Added processing ≤ 0.05 ms/frame on the PC replay.
- **AR11:** Resets in front and diagonal groups ≤ 1/min (false-trigger bound).

Not claimed: anatomical or clinical accuracy. The raw flips themselves remain a pose-model limitation; this only stops our layer from amplifying them.
