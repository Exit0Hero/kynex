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

## Stage 2/3 results: candidate NOT accepted (fails AR1, AR2, AR3 and AR5 as frozen)

### Implementation history (v1 described only, never committed; v2 is the code in this commit)

- **v1, reset-only.** Every world filter restarts on the frame of a flip. Rejected during development: jumps rose in squat side (+13 %), phone squat (+200 %) and phone lunge (+59 %). In squats and lunges the flip usually lasts one frame, and that frame is itself anatomically corrupt (thigh 0.08 m against about 0.37 m). The old smoothing damped it; the reset snapped to it, then reset again on the flip back.
- **v2, evaluated (this commit).**
  - A single flipped frame: its world landmarks are withheld (NaN, visibility 0; `worldFlip: "held"`). World filters are neither fed nor reset. Image landmarks are untouched.
  - A flip confirmed by the next frame: every world filter restarts from that frame (`worldFlip: "reset"`).
  - Option `worldFlipDeg` (default 90, 0 = off).

### Measurement correction (applied identically to baseline and candidate)

The world bone-length jump metric now compares each bone with its **last available** world length within 250 ms, so a withheld frame cannot hide a jump. Withheld coordinates are excluded from CV and angle metrics. The Stage 1 table above used the adjacent-frame version: same direction, different absolute values. The baseline below (flip-0 = `worldFlipDeg: 0`) was verified identical to 4ee1422 on all 45 sequences.

### Results, FLIP 90°, 45 sequences

| Affected group | Live jumps/min (base → v2) | Mean world leg+foot CV (base → v2) | Held / reset per min | World withheld |
|---|---|---|---|---|
| shoulder side (dataset) | 475.4 → 149.2 (−69 %) | .233 → .137 (−42 %) | 43.9 / 30.2 | 4.7 % |
| squat side (dataset) | 56.45 → 28.28 (**−49.9 %**) | .144 → .117 (**−19 %**) | 20.0 / 10.8 | 2.4 % |
| phone shoulder flexion | 248.0 → 33.9 (−86 %) | .253 → .081 (−68 %) | 23.8 / 18.5 | 3.2 % |
| phone squat | 20.1 → 1.0 (−95 %) | .064 → .053 (**−17 %**) | 7.7 / 0 | 1.0 % |
| phone lunge | 23.0 → 7.7 (−67 %) | .110 → .103 (**−6 %**) | 3.8 / 0 | 0.6 % |

| Criterion | Result |
|---|---|
| AR1 ≥ 50 % jumps, each affected group | **FAIL (marginal):** squat side −49.90 %; the other four pass. |
| AR2 ≥ 30 % CV, each affected group | **FAIL:** squat side −19 %, phone squat −17 %, lunge −6 %. Shoulder side −42 % and phone shoulder flexion −68 % pass. |
| AR3 no regression elsewhere | **FAIL (marginal):** shoulder front 0.990 → 1.491 jumps/min (+0.501, limit +0.5; one event). CV not worse anywhere. |
| AR4 image identical | PASS, 45/45 checksums. |
| AR5 peaks/lag | Affected groups: primary-angle range moves toward the model's in 7/9 (e.g. shoulder good side 120.3 → 129.4°, model 135.2°); lag equal or one frame less; phone squat range −0.85°. **FAIL (minor):** glute bridge (not in the affected list) changed through 1 withheld frame: low point 64.3 → 66.5°. |
| AR6 engine on 36 Multi-View videos | PASS: 0 changes in reps or tracking. |
| AR7 288 replays | PASS: 72 differ, all in run2 (the only replay with flips: 2 withheld frames). Rep changes: glute-bridge 7F → 6F, straight-leg-raise 9F → 8F, shoulder-abduction 2P → 3P. The removed reps had completed exactly on the upside-down frame at 79.1 s. These are cross-exercise replays; no accuracy claim. |
| AR8 tests | PASS: experimental 903 (6 new), original 41, web 313 + 3 existing todo; tsc clean. |
| AR9 original engine | PASS: `lib/motion` diff empty. |
| AR10 overhead | PASS: smoother +0.004 ms/frame median, +0.019 max. |
| AR11 false triggers | PASS: front/diagonal 0.08 resets/min. |

**Sensitivity:**
- 60°: same affected-group results; AR11 0.23/min.
- 120°: phone squat jumps only −71 % and squat side −48 %; no AR3 flag; AR11 0.
- 90° is the best balance, but no setting passes AR1 and AR2 as frozen.

### Interpretation

- **The flip mechanism is confirmed.** Handling it removes most of our layer's amplification in side-view shoulder movements (the largest measured problem).
- **Squat and lunge segment-length variation is mostly not caused by torso flips.** Remaining jumps there are single-leg depth errors without a torso reversal: a separate mechanism, not addressed.
- **Withheld world frames** make the 3D measurement unavailable for that frame. They are not fabricated. A rep whose completion fell on such a frame is not counted.

**Not integrated. Not enabled.** Evidence: `D:/dev/kynex-datasets/derived/anatomy/flip-{0,60,90,120}.json` (not committed).
