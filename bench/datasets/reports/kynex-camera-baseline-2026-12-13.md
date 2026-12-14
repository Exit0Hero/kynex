# Kynex actual camera baseline: Multi-View Fitness (2026-12-13)

**What was measured:**
- Kynex's own pose model (MediaPipe Pose full, the same model files the app ships, CPU, 2 poses) was run on the real RGB frames, at 15 fps for up to 60 s per video.
- Each frame then went through the **live experimental chain**, in the same order as `pose.ts`:
  SubjectContinuity (continuity) → PoseIntegrity → [LimbSwapGuard] → [JointJumpGuard] → PoseSmoother → ExerciseTracker, including the re-acquisition flag.
- No external landmarks were used, and the **camera code is unchanged**.
- **These are engineering metrics, not anatomical accuracy:** the dataset has no positions or rep counts.

**Sample:**
- Dev subjects 1–2. The split is frozen: dev 1–18, held-out 19–26.
- Exercises: squat (Kynex `squat`), bicep curl (Kynex `elbow-flexion`) and shoulder (a press, which matches no Kynex definition, so it is tracking metrics only).
- Good and bad form × front, side and diagonal views: 36 videos, 17,705 frames.
- **Side bend is not in this dataset.**

**Reproducibility:** two runs were identical except for the processing time per frame.

**Tooling:**
- `bench/camera/extract-live.mjs`: like `extract.mjs`, but with 2 poses and every pose kept.
- `tools/benchmark/extract-multiview.mjs`: the extraction driver.
- `tools/benchmark/live-chain.mts`: the live-chain replay.

## 1. Accepted configuration (A), by exercise and view

Columns:
- **Det:** pose-model detection (share of frames with at least one person detected).
- **Acc:** frames the tracking layer accepted.
- **Loss:** Det − Acc, in percentage points.
- **Gaps:** gaps of at least 1 s.
- **Rec:** mean recovery time.
- **Vis:** mean visibility of the 12 key joints.
- **Disc:** discontinuities per minute (a key joint moving more than 0.5 torso lengths in one frame).
- **Jit:** the median and p90 of the absolute second difference of the main joint angle, in degrees.
- **WV:** share of tracker frames in wrong-view.

| Exercise | View | Det | Acc | Loss | Gaps | Rec | Vis | Disc | Jit med / p90 | WV |
|---|---|---|---|---|---|---|---|---|---|---|
| squat | front | 1.00 | 0.99 | 0.8 | 0 | — | 0.99 | 3.8 | 1.6 / 4.0 | 0 |
| squat | side | 0.98 | 0.77 | 21.7 | 6 | 2.8 s | 0.77 | 48.4 | 2.3 / 11.5 | 0.62 |
| squat | diagonal | 1.00 | 1.00 | 0 | 0 | — | 0.96 | 1.9 | 1.7 / 4.4 | 0 |
| curl | front | 1.00 | 1.00 | 0 | 0 | — | 0.98 | 0 | 0.7 / 2.5 | 0 |
| curl | side | 0.99 | 0.99 | 0.7 | 0 | — | 0.77 | 17.9 | 1.2 / 9.6 | 0.25 |
| curl | diagonal | 1.00 | **0.60** | **39.6** | 2 | 15.8 s | 0.91 | 3.8 | 1.2 / 10.3 | 0 |
| shoulder | front | 1.00 | 0.99 | 1.1 | 1 | 1.2 s | 0.98 | 6.3 | 1.1 / 2.5 | — |
| shoulder | side | 0.98 | **0.64** | **33.4** | 15 | 2.0 s | 0.78 | **120.8** | 2.9 / 27.5 | — |
| shoulder | diagonal | 1.00 | 1.00 | 0 | 0 | — | 0.98 | 12.6 | 1.2 / 3.6 | — |

## 2. Findings (engineering, confirmed on this sample)

1. **The largest loss is in the tracking layer, not the pose model.**
   - Pose-model detection is ≥ 0.90 in every video.
   - Of all withheld frames, 1,287 are `reacq-only-distractors`.
   - Worst cases: curl good diagonal, detection 100 % but accepted 18 %; curl bad diagonal, 24 %; shoulder side, 26–36 %; squat side, 63 %.
   - **Mechanism:** a brief second detection (present in 3–71 % of frames in the affected videos) is remembered as a background figure. The patient's own pose then matches that remembered figure, so re-acquisition is refused for many seconds. A single gap lasted up to 15.8 s.
   - This is the identity-continuity limitation already disclosed for 42807af, now **measured on real video**. Not fixed: a fix needs a frozen-criteria task.
2. **The side view is the weakest for the pose model.**
   - Key-joint visibility is 0.77–0.78.
   - Discontinuities are 18–121/min (shoulder side is worst), against 0–13/min for front and diagonal.
   - Angle jitter at p90 is 10–28°.
3. **Viewpoint gate:** squat (defined front-on) is in wrong-view 62 % of the time when filmed side-on, and elbow flexion 25 %. Front and diagonal views were accepted. That is consistent with the definitions, and it is not an accuracy check.
4. **Bone-length variability** (median CV in world landmarks; no independent reference):
   - thigh and shank 2–7 %;
   - upper arm 4–9 %;
   - forearm 7–12 %, the worst, because of wrist occlusion during curls.
5. **Movement against the good/bad labels** (a compatible comparison only, not accuracy, and not rep-count accuracy):
   - Squat: 9.8 full reps per good video against 7.8 per bad, and no form faults raised in either group.
   - Curl: full 1.8 good / 0.5 bad, partial 3.8 good / 5.3 bad.
   - Most curls are counted as partial even in **good** videos. This matches the earlier suspected partial-rep issue for elbow flexion, but there are no rep labels to confirm it.
   - The engine's form rules don't separate squat good/bad here; the dataset's "bad" criteria are undocumented.

## 3. Existing disabled guards (offline only; live switches unchanged)

Same cached input. B is wired exactly as live: it is active only for non-bilateral exercises, so for the curl here and not for the squat.

| Config | Effect vs A |
|---|---|
| B: LimbSwapGuard only | **0 swaps** in 36 videos, identical output. No measurable benefit on this sample. |
| C: JointJumpGuard only | 4,602 joint holds. Median jitter −0.1°, p90 −1.8° on average. But **discontinuities +4.9/min** and **full reps lost in 6 of 12 squat videos**, from 13 to 0, 12 to 1, 9 to 1 and 9 to 1 (subject 2), and 15 to 10 and 14 to 12 (subject 1). The angle range is essentially unchanged, so it is suppressing genuine movement. |
| D: both | Identical to C, because B is a no-op. Not individually justified. |

**Verdict:** both guards rejected as candidates on this evidence.
- C suppresses genuine fast squat movement.
- B shows no effect.
- Neither is enabled.

## 4. UCOPhyRehab++

- `samples.zip` contains only optical flow (GMFlow, TV-L1), semantic segmentation and silhouettes, for subject 0 with 5 cameras. **There is no RGB.**
- Kynex was not run on it. It is kept as a **movement-reference dataset**: 3D joint angles (`dataset_3d_with_angles.json`) and per-rep quality scores with frame ranges (`ucophyrehab2_data.jsonl`).

## 5. Limitations

- 2 subjects; no independent landmarks or rep counts.
- 15 fps offline extraction on CPU. The phone runs at 13–15 fps, so the rate is comparable, but phone latency is not measured.
- The discontinuity threshold (0.5 torso lengths) and the jitter metric are benchmark definitions, not camera thresholds.
- "Shoulder" was not mapped to any Kynex exercise.
- Stability measures are not accuracy.
