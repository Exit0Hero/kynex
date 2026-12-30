# Sprint 2 daily progress report

Branch `feat/sprint-2-movement-intelligence`, draft PR #65. Baseline: `sprint-1-baseline-2026-12-30` (471ffd50).
Plan and frozen criteria: `SPRINT-2-PLAN.md`. Data splits: `bench/sprint-2/SPLITS.md`.
Evidence tiers: SOURCE, UNIT, SIMULATED, RECORDED VIDEO, PHYSICAL (phone), CLINICAL. "Pending" means not done; it
is never counted as passed.

## Day 1 (30 Dec 2026): baseline, data, measurement-level metric

| Item | Baseline | Target (frozen) | Achieved | Tier |
|---|---|---|---|---|
| Frozen Sprint 1 regression on the sprint branch | 12 of 12 identical | 12 of 12 identical | **12 of 12 identical**; bench tests 46 of 46 | SIMULATED, RECORDED VIDEO |
| Contaminated-measurements metric | did not exist | implemented, unit-tested, baseline frozen | done: `bench/sprint-2/contamination.ts`, 4 unit tests pass | UNIT |
| Contaminated measurements, identity composites, patients' setting | (new) | baseline recorded | **1** of 44 counted reps (the substitution scenario); 0 faults | SIMULATED |
| Same, whole-rep check on (test accounts) | (new) | baseline recorded | **0** of 43 counted reps | SIMULATED |
| Other-person frames reaching measurement, composites without substitution | 196 | Day 2-3: at most 98 | 196 (unchanged; nothing built yet) | SIMULATED |
| Data splits locked before tuning | none for Sprint 2 | written before any tuning | done: `bench/sprint-2/SPLITS.md` | - |
| Draft PR with CI | none | open | done: PR #65 | - |
| Palm-over-lens phone test | not done | owner, 5 min | **pending (owner)** | PHYSICAL |
| Two-person recordings, session 1 | none | protocol, take 1 = development, take 2 = validation | **pending (owner + helper)** | PHYSICAL |

**What the metric shows.** At the level of measurements, the composites contain only one contaminated rep (patients'
setting) and none with the whole-rep check on. So on development composites the Day 2-3 target of zero is already
met by the Sprint 1 check, and the composites cannot separate a better identity method from today's at the rep level.
The decisive evidence for H1 must come from real two-person recordings (locked take-2 set). The frame-level number
(196 other-person frames measured, outside counted reps) stays the secondary target. Full table:
`bench/results/2026-12-30-sprint2-day1/contamination-baseline.md`.

**Regression.** The replay used for the composites gained only bookkeeping for the metric (no change to what it
measures). Frozen regression after the change: all 12 comparisons identical to the baseline; bench tests 46 pass.

**Regressions found today:** none in the camera. GitHub CI's dependency audit failed on the Day 1 commit: two
high-severity advisories for `tar` (Android build tooling only, never served) were published after main passed.
Fixed in fe713928 (override raised to ^8.1.5; audit 0 high); CI passes again. **`main` still has the old `tar` and
will fail the same audit on its next CI run** until this fix reaches it.

**Unresolved risks:**
- H1 (second person in view) stays open: no real two-person recordings yet.
- Exposed database password not yet reset (owner action; staging still uses it).
- Faults: no contaminated fault exists in the composites, so the fault half of the metric is untested on data (unit
  tests only).

**Waiting on the owner:** palm-over-lens test; helper session 1; Day 2 decision on whether to study a second source of
observation (the Day 2 study compares options without a new model first, per requirement 4).
