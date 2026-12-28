# "Good form" needs an unbroken look, attempt 1: FAILED R1 (28 Dec 2026)

Criteria `CRITERIA-form-needs-sight.md` (56e6978, before code). Switch `formNeedsSight`, off by default. SYNTHETIC.

- Squat, trunk-side-lean, 55 deg, 2x and 3x the limit: still 1 rep reads "ok" -> **R1 fails**; R2-R4 not run.
- Side effect seen: forward lunge at 35 deg, 1.5x and 3x: some "ok" readings became "not-assessed" (that pair is not
  judged: its control fails at 90 deg).

**Why it failed (traced):** the injected lean grows with the movement, so the check *was* seen unbroken for 400 ms,
early in the descent while the lean was still under the limit. Near the bottom, where the lean is over the limit,
the view flicker still reset the fault's confirmation on every not-seen frame. Requiring one unbroken look anywhere in
the rep does not address the reset itself.
