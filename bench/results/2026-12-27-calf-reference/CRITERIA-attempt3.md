# Calf-raise standing reference, attempt 3: frozen acceptance criteria (27 Dec 2026, before implementation)

**Approval:** a third attempt was approved by the owner on 27 Dec 2026 ("Yes, third attempt"), after attempts 1 and 2
failed.

**Change:** tracker option `repLocalReference: "steadiest"`, off by default. Attempt 2's `true` stays as it was, for
reproducibility.
- **Counting is untouched:** the reference that starts and ends a movement is the same as now.
- **Range and hold decision of each movement only:**
  - Search the rest frames of the 1500 ms before the movement started (unsmoothed readings).
  - Find the steadiest stretch of at least 300 ms and at least 3 frames: the one with the smallest range.
  - If its range is ≤ 1.0 cm, use its median as the standing level; the movement's readings are measured from it.
  - The correction is limited to ≤ 1.5 cm either way; otherwise the reading is as now.
- **Scope:** metrics with `restFloor` (calf raise) only.
- **Not changed:** target, hold and every clinical figure.

**Pass needs all of** (same as attempt 2):
- **M1:**
  - on the four phone calf sessions, the mean gap between the engine reading and the standing-level reading
    (calf-gap.ts) is within ±5 % in at least three;
  - no session worse than now by more than 1 point.
- **M2:** on all 14 replayable phone runs, the movements found (start times and count) are identical. Only full/partial
  outcomes may change, each listed. The owner-confirmed session still counts 15.
- **M3:** false calf counts on the 81 non-calf clips no more than now (1). Simulated negatives on two poses no more
  counted than now.
- **M4:** library calf-raise clips: absolute count error over labelled clips no worse than now.
- **M5:** fps-sim on the 27 Dec selection run: mean peak difference against the 240 fps reference within ±3 points of
  target at 10–60 fps.
- **M6:** `pnpm check` passes; extra processing below 0.05 ms per frame.

**Reference warning:** the standing-level reading comes from the same landmarks. It is not an independent height
measurement.
