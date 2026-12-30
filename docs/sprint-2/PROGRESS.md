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

## Days 2-3 (30 Dec 2026): identity protection without a new model

| Item | Baseline | Target (frozen) | Achieved | Tier |
|---|---|---|---|---|
| Scorecard for every candidate (11 rows incl. coverage) | none | frozen before any candidate | done: `bench/sprint-2/IDENTITY-SCORECARD.md` | - |
| Offline study of no-model signals | Sprint 1: frame-to-frame signals fail | measure longer-span signals | start distance partly separates; **sideways** start distance separates well; body size, sideways drift, model confidence do not | SIMULATED, RECORDED VIDEO |
| Candidate A attempt 1 (full start distance) | 196 other-person frames | at most 98 | 145: **fails**, stays off | SIMULATED |
| Candidate A attempt 2 (sideways start distance) | 196 | at most 98 | **66**; rows 2-9 and 11 pass; laptop cost 0.07 microseconds | SIMULATED, RECORDED VIDEO (development) |
| Locked validation of attempt 2 | - | Day 7, once | **pending** | - |
| Phone latency of attempt 2 | - | at most 5 ms per frame | **pending (phone)** | PHYSICAL |
| Security hotfix PR from main (tar only) | main fails audit | separate PR, CI green | PR #66: 2 files, CI passes, **awaiting your approval to merge** | - |

**Data-handling error found and corrected today.** The first study and scorecard run used the general clip list, which
has no held-out marks. Re-run on the Sprint 1 list: no held-out clip set any limit, so nothing changed, and both
scripts now refuse a list without held-out marks (details in `bench/sprint-2/IDENTITY-ATTEMPTS.md`). A second slip: one equality check compared outputs on all 65 clips,
held-out included, so it is known that the anchor never fires on the 8 held-out clips (counts unchanged there). The
scorecard now never processes held-out clips. The decisive locked test for this candidate is the take-2 two-person set.

**Regressions found:** none. Frozen regression with the switch off: 12 of 12 identical; `pnpm check` passes.

**Unresolved risks:**
- Attempt 2's zero interruptions on real clips is partly by construction; the held-out clips and real two-person
  recordings are the real test.
- No protection against a takeover without sideways movement; lunges and glute bridges have wide limits.
- H1 remains open until real two-person recordings exist. Exposed database password still not reset.

**Waiting on you:** approval to merge PR #66; palm-over-lens test; helper session for two-person recordings (take 1
development, take 2 locked); a phone check of `?camia=1` (test account) for latency.
