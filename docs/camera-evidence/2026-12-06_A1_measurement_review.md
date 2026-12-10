# Review of the A1 lag measurement (6 Dec 2026)

Owner-approved review of the measurement, not the algorithm. Saved runs only (baseline and attempt 2, 48 runs); no new
tests, no filter changes. Script: `experiments/phase2/lag_validity.mjs` (research repo). Criteria v1 and all verdicts are
unchanged.

## Findings
1. **Signal is not the problem.** F4's knees move 13.4% of body height (p5-p95) during M, with the highest
   range-to-noise ratio of any joint and case (about 120-130). The earlier guess that a front-view knee gives too little
   signal was wrong.
2. **Resolution is the problem.** The frozen estimator takes the best whole 5 ms step. Near the true lag the correlation
   is almost flat: within 0.001 of its peak over about 39 ms for F4. Small differences in grid alignment therefore move the
   picked step. Refined estimate (1 ms grid, parabolic peak): F4 knee **39.3-39.9 ms** in the 3 repeats.
   Leave-one-block-out (5 x 2.8 s) standard error: about 2 ms. 95% interval: about **36-44 ms**.
3. **40 vs 45 ms cannot be told apart reliably.** The frozen 45 ms is grid quantisation. The better estimate is about
   40 ms, exactly at the limit. Its 95% interval spans the limit, so neither a pass nor a fail is demonstrated.
4. **All joints and cases (attempt 2, Experimental):** every other joint's upper 95% bound is 31 ms or less, so they are
   clearly under 40. Baseline uncertainty is larger in places (F2 hip SE 18-19 ms, side view 4-19 ms), but every baseline
   value is far above 40. The input is 15 fps (66.7 ms per source frame); sub-frame values rely on interpolation between
   processed frames (40-60 distinct model outputs per second).

## Verdict
A1 under criteria v1 stays **not met** for attempt 2 (F4 knee at the limit, 95% interval 36-44 ms). The failed results
stand. The limitation can be accepted explicitly for controlled experimental phone testing; that is not a pass of A1.

## Proposed measurement protocol v2 (for future tests only; needs owner approval; not applied retroactively)
- Lag: 1 ms grid with parabolic peak refinement, plus a leave-one-block-out 95% interval for each joint and run.
- Validity: report a joint only if its range is at least 10% of body height and its range-to-noise ratio is at least 20
  (all joints here qualify). Otherwise report it as "insufficient signal".
- Verdict per joint: **pass** if the upper 95% bound is at or under the limit; **fail** if the lower bound is over it;
  **inconclusive** otherwise. A criterion passes only if no joint fails or is inconclusive.
- The 40 ms limit itself is unchanged.
