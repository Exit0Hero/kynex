# Sprint 2 Day 6: biomechanical measurement foundations, result (30 Dec 2026)

Criteria frozen in `CRITERIA.md` (commit 701e0fc0) before code; none changed. Module:
`lib/motion-experimental/src/assessment/` (protocol, calibration, measure, record, compare). **Not wired into the app.
Nothing switched on. No clinical-grade accuracy claimed: no goniometer or physiotherapist session took place, so
clinical validation stays pending.**

| Rule | Evidence | Result |
|---|---|---|
| D6-1 calibration | UNIT, `test/assessment.test.ts` | **pass**: still capture accepted (start 180 deg knee, view front); slow movement held at the top for 80 % of the window rejected ("moved"); 0.9 s capture rejected |
| D6-2 start, peak, range | SIMULATED, `assessment-study.txt` (864 sequences, 5,778 trials, squat + arm raise alternating + arm raise left only, 6 disturbance sets, 3 speeds, 15 and 30 fps, seeds 101-108) | **fails on p95**: median peak error 1.63 deg (limit 1.7, pass), p95 **8.75 deg** (limit 7.5). Active range = peak minus start exactly in all 5,778 trials; every trial had a start value |
| D6-3 left/right | SIMULATED + UNIT | **pass**: trial side errors 0 of 3,844; summaries on the wrong or a missing side 0 of 1,152 |
| D6-4 uncertainty | UNIT | **pass**: every summary has a band (at least 7.5 deg), reliability, tier and `clinicallyValidated: false`; side bend (image-plane metric) seen side-on is not usable |
| D6-5 immutability | UNIT | **pass**: records frozen; same content gives the same hash; a changed number, a reordered chain, a re-linked record and a weekly record without a chain are all refused; no landmark or image fields |
| D6-6 comparison | UNIT | **pass**: same synthetic person twice "within uncertainty"; 20 deg more range "beyond"; other protocol and side-on view "not comparable" with reasons; left/right difference reported with its uncertainty |
| D6-7 plan rules | SIMULATED + RECORDED VIDEO, `synthetic.md`, `regression.txt` | **pass**: 2,160 synthetic sequences 1.7 / 7.5 deg, recall 98.8 %, false reps 0 (unchanged); frozen regression 12 of 12 identical, 65 clips unchanged |
| D6-8 H11 (standing reference) | SIMULATED, `h11-off.txt`, `h11-rr.txt` (4 exercises with a standing reference x 49 gap scenarios) | **not 0 today**: 29 of 146 references taken while the person was moving, 3 of them more than the steadiness limit off (side bend, 26.6 deg, all after a re-acquisition). With the built switch `reacquiredReference` on: **0 and 0** (48 earlier references re-adopted, 98 fresh) |
| Goniometer study | CLINICAL | **pending, not passed** |

## What failed, and why
**D6-2 p95.** By run: squat 6.6 deg (15 fps) and 7.2 deg (30 fps), inside the band; arm raise 10.6 to 11.9 deg. By
disturbance the arm raise's tail comes from partial hiding ("occlusion" 17.3 deg, "combined" 17.4 deg); clean, noise,
spikes and irregular frames are all under 5.7 deg. The plan-wide 7.5 deg figure is an average over squats and arm raises
at 6 frame rates, so it understates the arm raise at 15 and 30 fps. This is a property of the existing engine, not of the
new module (the module reads the engine's rep peaks as they are). **Consequence:** the module's single 7.5 deg
uncertainty band is too narrow for the arm raise. Not changed today: picking a new number after seeing the results would
be tuning to them. A per-exercise band needs its own frozen criteria (roadmap step 2).

**D6-8.** As the criteria say, a stricter capture rule is the candidate. It already exists, built and off:
`reacquiredReference` (attempt 2, 28-29 Dec) requires the whole capture window to be still while an earlier reference
is held, and re-adopts the earlier reference when the person reads it again. It reached 0 here, so no new rule was
written. It stays off until the owner's phone check and decision (H11 stays open in the safety register).

## Design change made while testing (before results were scored)
`trialsFrom` first measured only reps that reached the full target. A unit test showed that an arm raised to 120 deg
(target 150) gave no measurement at all: a patient with limited movement, the person a baseline is for, would have no
baseline. Every recorded rep is now measured and flagged `reachedTarget`. This was fixed during the unit tests, before
the D6-2/D6-3 study was run.

## Checks
- `node --test lib/motion-experimental/test/assessment.test.ts`: 14 of 14 pass.
- `node bench/sprint-2/assessment-study.ts`, `node bench/sprint-2/h11-reference.ts` (and with
  `SWEEP_OPTS='{"reacquiredReference":true}'`), `node bench/run-synthetic.ts --filter experimental-refined`.
- `bash bench/baselines/sprint-1/regression.sh`: 12 of 12 identical.
- `pnpm check`: exit 0 (engine 1,318 pass, web 888, server 487, original engine 41; 0 failures).
