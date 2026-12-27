# Calf-raise standing reference: frozen acceptance criteria (27 Dec 2026, attempt 1 of 2, before implementation)

**Found (calf-gap.ts, fps-sim.ts):**
- **Gap:** the engine reads 7.5–15 % below the rise measured from the standing level just before each raise, on four
  phone sessions.
- **Main part (5–14 %):** the reference (resting ankle level) sits 0.3–1.4 cm above the real standing level.
  - `restFloor` lowers it only when standing is at least 1.5 cm lower and steady for 600 ms, so offsets under 1.5 cm stay.
  - At 10–15 fps the lowering did not happen at all in simulation. Every peak then read 5–10 points of target lower and
    every hold about 50 ms shorter.

**Change (attempt 1):**
- **What:** calf-raise `restFloor.below` goes from 1.5 cm to 0.3 cm, behind an off-by-default tracker option
  `restFloorBelowCm`.
- **Kept the same:** the lowering still needs a steady standing stretch (range ≤ 1.0 cm for 600 ms, median of that
  stretch), so a single low frame cannot move it. It still only ever lowers the reference (heels cannot go below the
  floor).
- **Not changed:** target, hold and every clinical figure.

**Pass needs all of:**
- **M1:** on the four phone calf sessions (`2026-12-26T18-01` run 1, `2026-12-26T19-54` run 1, `2026-12-27T08-04` run 1,
  `2026-12-24T17-07` run 0):
  - the mean gap between the engine reading and the standing-level reading is within ±5 % in at least three of the
    four;
  - no session is worse than now.
- **M2:** the owner-confirmed session (`2026-12-26T18-01` run 1, 15 raises confirmed) still counts 15. Lunge and squat
  phone runs are identical. Any other calf count change is listed with its reading.
- **M3:** false calf counts on the 76 library non-calf clips and 5 owner clips: no more than now (1). Simulated
  negatives (calf-negatives.ts, two poses): no more counted than now.
- **M4:** library calf-raise clips (Drive, labelled): absolute count error summed over labelled clips no worse than now.
- **M5:** frame rate (fps-sim, 27 Dec selection run):
  - the reference is lowered at 10, 15, 20, 24, 30 and 60 fps;
  - mean peak difference against the 240 fps reference within ±3 points of target at every rate.
- **M6:** `pnpm check` passes.

**Reference warning:** the standing-level reading is itself computed from the same landmarks. It is not an independent
height measurement, so M1 shows agreement with the person's own standing level, not real accuracy in cm.
