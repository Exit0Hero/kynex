# Adaptive identity verification: scheduled and event-triggered detection, frozen rules (29 Dec 2026, before any run)

Owner instruction (29 Dec): investigate an adaptive architecture instead of running the detector on every frame:
periodic asynchronous detection plus event-triggered detection during identity uncertainty, tracking loss, suspicious
landmark changes or reacquisition.

**What is tested:** only *when* the detector runs. The hold's decision rules and constants are unchanged (attempt 2,
`identity-hold.ts` at 69169e4); detector boxes are the recorded EfficientDet-Lite0 and NanoDet-Plus boxes; a result
for frame j reaches the hold at frame j + 3, as before. Bench-only scheduler (`bench/src/detector-schedule.ts`), not
in the app.

## Schedules (15 fps)
- **P3 / P6 / P15:** periodic, every 3 / 6 / 15 frames (0.2 / 0.4 / 1.0 s).
- **P6+T / P15+T:** periodic plus an extra run on the frame any trigger fires:
  - tracking loss ended (a person accepted after ≥ 1 frame with none);
  - reacquisition (today's guard or the hold asks for re-placement);
  - suspicious landmark change: torso centre moves > 0.06 picture widths, or torso height changes > 15 %, between
    consecutive accepted frames;
  - identity uncertain: while the hold is holding, the detector runs every frame.
- **Every frame** (reference, = the EfficientDet and NanoDet results already scored).

## Rules
- **AS-1 (report):** share of frames on which the detector runs, composites and real clips.
- **AS-2:** the same DH-2, DH-3 and DH-4 limits as CRITERIA.md (wrong-person frames ≤ 19 and 0 wrong reps outside
  swaps; real clips ≥ 28 exact, error ≤ 24, ≥ 97 % same count; alone/background/reflection lose no reps; median
  recovery ≤ 2 s).
- A schedule only passes if it meets AS-2 with either detector. Expectation stated before running: running less often
  cannot see more than every-frame detection, so a pass on wrong-person frames is unlikely; the test measures how much
  protection each schedule keeps for its cost.
