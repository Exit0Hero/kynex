# Hold timing: frozen acceptance criteria (27 Dec 2026, before any result of the change)

**Problem (measured before the change, `bench/camera/audit/fps-sim.ts`):**
- The hold at the top is measured from the first to the last frame past the full level, so it reads short by about one
  frame interval: −15 ms at 60 fps, −46 ms at 20 fps, −118 ms at 10 fps (27 Dec calf raises, clean).
- With 8 ms timestamp jitter and 10 % dropped frames it is −32 to −139 ms.
- The 27 Dec raise refused at 399 of 400 ms has a 488 ms hold on the same path sampled at 240 fps.

**Change (attempt 1 of 2):**
- **What:** tracker option `holdInterpolation`. The hold starts and ends where the movement crosses the full level,
  estimated by straight-line interpolation between the frames either side, instead of at the frames themselves.
- **Scope:** applies to both the live and the refined hold measurement.
- **Not changed:** the clinical hold requirement (`holdMs`).
- **Default:** off. Enabling it needs the owner's approval and a phone check.

**Pass needs all of:**
- **T1:** for the three conditions (27 Dec calf clean; 27 Dec calf with 8 ms jitter and 10 % dropped; 26 Dec calf
  clean), at every rate (10, 15, 20, 24, 30, 60 fps):
  - mean hold error within ±25 ms;
  - mean |error| lower than without the option.
- **T2:** total decision changes against the 240 fps reference, summed over rates and conditions, strictly fewer than
  without the option, and no single rate worse.
- **T3:** the five phone runs replayed (20, 15, 11, 5 and 9): counts identical. The only allowed change is a movement
  that reached the range with a measured hold within 100 ms below the requirement turning into a count; each one is
  listed.
- **T4:** owner recordings (own-ex 1–9, own-neck rotation and side bend): the same rule as T3.
- **T5:** `pnpm check` passes.
