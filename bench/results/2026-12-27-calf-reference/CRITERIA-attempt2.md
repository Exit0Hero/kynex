# Calf-raise standing reference, attempt 2 of 2: frozen acceptance criteria (27 Dec 2026, before implementation)

**Change:** tracker option `repLocalReference`, off by default.
- **Counting is untouched:** the reference that starts and ends a movement is the same as now.
- **For the range and hold decision of each movement only:**
  - the unsmoothed readings are measured from the standing level of the rest just before the movement: the median
    unsmoothed reading of rest frames in the last 1000 ms before it started;
  - used only if there are at least 5 such frames, their range is ≤ 1.0 cm, and the correction is ≤ 1.5 cm either way;
  - otherwise the reading is as now.
- **Scope:** only metrics with `restFloor` (calf raise).
- **Not changed:** target, hold and every clinical figure.

**Pass needs all of:**
- **M1:**
  - on the four phone calf sessions, the mean gap between engine and standing-level reading is within ±5 % in at least
    three;
  - no session worse than now by more than 1 point.
- **M2:** on all 14 replayable phone runs, the movements found (start times and count) are identical. Only full/partial
  outcomes may change, each listed. The owner-confirmed session still counts 15.
- **M3:** false calf counts on the 81 non-calf clips no more than now (1). Simulated negatives on two poses no more
  counted than now.
- **M4:** library calf-raise clips: absolute count error over labelled clips no worse than now.
- **M5:** fps-sim on the 27 Dec selection run: mean peak difference against the 240 fps reference within ±3 points of
  target at 10–60 fps.
- **M6:** `pnpm check` passes. Extra processing below 0.05 ms per frame.

**Reference warning (unchanged):** the standing-level reading comes from the same landmarks. It is not an independent
height measurement.
