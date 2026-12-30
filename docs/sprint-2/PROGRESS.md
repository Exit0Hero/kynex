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

## Day 4 (30 Dec 2026): left/right accuracy

| Item | Baseline | Target (frozen) | Achieved | Tier |
|---|---|---|---|---|
| Hotfix PR #66 merged to main (owner-approved) | main failed audit | main CI green, staging updated | merged 341683d2; main CI passes; staging redeploy started | - |
| Hotfix synced into Sprint 2 | - | nothing lost | merged main into the branch; files identical to before | - |
| Held-out clips | locked | owner: mark exposed | marked previously evaluated in `bench/sprint-2/SPLITS.md`; fresh recordings needed | - |
| Leg exercises in simulation | never tested | add march, one-sided and alternating | added; existing output identical | SIMULATED |
| Left/right restore, attempt 1 (28 Dec version) on legs | side errors 2.3-2.6 % off | no cell worse than off | **fails**: one cell 0 -> 27.1 % (wrong first reference inverts the session) | SIMULATED |
| Left/right restore, attempt 2 (hip/shoulder check) | as above | as above | **passes every rule**: leg side errors -> 0.0 %, false reps 43 -> 0, recall up, fast rows kept | SIMULATED |
| Real clips, attempt 2 | 25 of 28 exact, error 5 | no worse | same; 2 lunge reps change side, unverified | RECORDED VIDEO |
| Phone check, leading leg known | - | before test accounts | **pending (phone)** | PHYSICAL |

**Regressions found:** none. Frozen regression 12 of 12 identical; `pnpm check` passes.

**Unresolved risks:**
- Side-on exercises (lunges): the check cannot tell left from right there, so it marks frames unsure instead of
  correcting them. Side errors in side-on leg exercises remain unsolved.
- No real recording has left/right truth; the 2 changed lunge reps are unverified.
- Same-position identity takeover remains open (H1).

## Day 5 (30 Dec 2026): tracking interruption and recovery

| Item | Baseline | Target (frozen) | Achieved | Tier |
|---|---|---|---|---|
| Clean reps lost after short losses (whole-rep check on) | 6 | at most 3, none invented | **not met**: 6 after two attempts; candidate closed | RECORDED VIDEO (inserted losses) |
| Gap sweep failures | 36 | at most 18 | **0** with the existing switch RR (Sprint 1), alone or with the whole-rep check | SIMULATED |
| Interruptions: 5 phases x 4 kinds x 16 feature combinations | not measured | invented 0, nothing counted across a leave-and-return | met in every combination | SIMULATED |
| Uncertain left/right labels giving coaching | not measured | 0 | 0; left/right restore removes 11 false warnings on the arm set | SIMULATED |
| Palm over lens on the phone | - | 0 reps from covered time, resume within 3 s | **pending (phone)** | PHYSICAL |

**Regressions found:** none. Frozen regression 12 of 12 identical. The closed candidate's code was removed.

**Unresolved risks:** reps right after a loss that hides a rep's end are still discarded with the whole-rep check (6 on
the inserted-loss set); a fix needs a new approach and your approval. Obstruction during setup loses reps because
placement restarts. Side-on left/right and same-position takeover remain open.

## Day 5 follow-up (30 Dec 2026): post-interruption segmentation (one bounded attempt, owner-approved)
Frozen design: end the pre-loss movement (discard unless its return was seen), count a new rep only from a frame seen
below the start level with identity confirmed. Result: invented 0, interrupted discarded 322 of 324, but clean reps
lost **7** (target 3): **fails, closed, code removed.** Cause: identity is re-confirmed 130-200 ms after the loss, when
the patient is already past the start level. D5-1 stays recorded as failed. (`bench/results/2026-12-30-sprint2-day5b/`)

## Day 6 (30 Dec 2026): weekly biomechanical assessment foundations (engineering only)
Built in `lib/motion-experimental/src/assessment/`, not in the app: repeatable weekly protocol, still-window
calibration, start / peak / active range per side (partial reps included), uncertainty and view reliability, permanent
chained records, comparison with the original baseline ("beyond / within measurement uncertainty / not comparable").
Architecture: `docs/sprint-2/ASSESSMENT-ENGINE.md`; added to `CAMERA_ROADMAP.md`. Passed: D6-1, D6-3 to D6-7 (side
errors 0 of 3,844; regression 12/12; synthetic unchanged). **Failed: D6-2 p95** (8.75 deg against 7.5; the arm raise
with partial hiding reaches about 17 deg), so the single uncertainty band is too narrow for the arm raise; recorded, not
tuned. **H11:** 29 of 146 standing references taken while moving today, 3 badly; 0 with the built switch
`reacquiredReference` (off). **Clinical validation pending:** no goniometer or physiotherapist session.
(`bench/results/2026-12-30-sprint2-day6/`)

## Day 7 (30 Dec 2026): regression, integration and safety assessment; Sprint 2 closed pending decisions
Sprint 1 regression 12/12 and Sprint 2 suites 25/25 identical; 65 clips unchanged in all 16 combinations plus SU and CR;
repeatability R-1 passes (false "change" at most 0.1 %); limited range L-1 fails (the assessment measures nothing below about 47 deg
squat / 89 deg arm raise). Every feature NO-GO for patients (no physical test run); IA, WR, LR, RR, SU, DL recommended
for test accounts only; CR and the assessment engine NO-GO. Report: `docs/sprint-2/FINAL-ASSESSMENT.md`; Sprint 3
proposal: `docs/sprint-3/SPRINT-3-PLAN.md`. (`bench/results/2026-12-30-sprint2-day7/`)
