# Hold timing, attempt 2: FAILED (H1). No switch was added. Both attempts are used.

**Reference:** the same landmarks interpolated to 240 fps. This is an estimate of the hold of that movement path, NOT
independently recorded ground truth.

**Candidates compared on the selection set only** (fps-sim.ts `CAND`, `CAND_MERGE`). Mean hold error at
10 / 15 / 20 / 24 / 30 / 60 fps:

| Candidate | 27 Dec clean | 27 Dec jitter + drops | 26 Dec clean |
|---|---|---|---|
| Unsmoothed crossings | −67 / −117 / −18 / −21 / −17 / −11 | −62 / −99 / −78 / −54 / −50 / −27 | +77 / +70 / +57 / +50 / +46 / +15 |
| Fixed-window smoothing (±60 ms) | −64 / −100 / −20 / −21 / −16 / −8 | −64 / −78 / −67 / −49 / −50 / −19 | +25 / +21 / +11 / +6 / +7 / +4 |
| **Unsmoothed crossings, dips under 150 ms joined (chosen)** | −48 / −53 / −18 / −21 / −17 / −8 | −46 / −68 / −66 / −41 / −37 / −20 | +34 / +29 / +17 / +13 / +8 / +4 |

**Held-out result of the chosen candidate:**
- **27 Dec morning:** clean −10 / −3 / −2 / −1 / 0 / +1; jitter and drops −6 / −7 / −4 / −7 / −3 / +1.
  - The current measure on the same run: −69 / −39 / −31 / −26 / −19 / −7.
- **24 Dec:** could not be judged. The 240 fps (and 120 fps) replay of that session finds no movements at all, while 90 fps
  and below do. Some step of the pipeline breaks at very high frame rates (not reached by phones; noted, not chased).

**H1 failed:** the selection set misses ±25 ms at 10–15 fps (all conditions) and at 20–30 fps with jitter.

**Why, found on the way:**
- **Split holds.** A hold that dips briefly under the full line splits into two. Low frame rates skip the dip, so the
  "longest hold" depends on the rate (26 Dec raise at 33 s: 1103 vs 1917 ms).
- **Resting level (the larger cause).** At 10–15 fps the calf raise's resting level was never lowered to the real
  standing level (`restFloor` never fired; 20 fps and above did). So every peak read 5–10 points of target lower and every
  hold about 50 ms shorter. This is a measurement-reference problem, taken up as the calf-reference item.
