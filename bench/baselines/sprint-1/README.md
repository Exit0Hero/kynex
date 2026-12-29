# Sprint 1 baseline (frozen 30 Dec 2026)

**This is the reference for every Sprint 2 comparison. Do not edit, re-run into, or replace anything it points to.**

| | |
|---|---|
| Code | `main` after PR #60, commit `471ffd50153897a0ede848390cf0693ae310aad3` |
| Tag | `sprint-1-baseline-2026-12-30` (annotated; other backups: `camera-sprint-2026-12-29` = da03898, `main-before-pr64-2026-12-30` = 06a2b79) |
| Contents | accepted seven-day camera sprint (da03898) + upstream sync to b8f0624 + sign-up fix 7dca0e1 + 30 Dec decisions 10293902 + staging fixes b3eb9344, 471ffd50 |
| CI on main | passed (push run on 471ffd50) |
| Camera on main | identical to da03898 in all 12 frozen comparisons (`RESULT-main-471ffd50.txt`) |
| Reference outputs | `C:/Users/kanch/kynex-lab/baselines/sprint-1-471ffd50/` on the project laptop, read-only, outside Git because they derive from private pose files. `SHA256SUMS` here fingerprints every file; `sha256sum -c SHA256SUMS` inside that folder must report all OK |

## How to compare a Sprint 2 change
```sh
bash bench/baselines/sprint-1/regression.sh        # from the repository root
```
With every new switch **off**, each line must say `identical`. Any `DIFFERENT` line means the change alters patient
behaviour and must not be merged until explained. With a switch on, compare against the baseline numbers below and the
frozen acceptance criteria in `docs/sprint-2/SPRINT-2-PLAN.md`.

`composites.ts` replays the identity composites with the engine of the tree under test (the 29 Dec original loaded the
engine from another checkout; fixed here). Environment overrides: `KYNEX_BASELINE` (reference folder), `KYNEX_DATA`
(private data folder), `OUT` (where this run's outputs go; never inside the baseline folder).

## Baseline numbers (measured; tier in brackets)
| Measure | Value |
|---|---|
| 65 real clips, patient setting: exact / total count error [RECORDED VIDEO] | 28 of 36 / 24 |
| False reps on the 14 no-exercise clips [RECORDED VIDEO] | 0 |
| Locked held-out set, 8 clips: exact / error / false reps [RECORDED VIDEO] | 3 / 19 / 0 |
| Identity composites: wrong-person frames reaching measurement / wrong-person reps, check off / on [SIMULATED] | 196 / 1 / 0 |
| Tracking-gap sweep with whole-rep check: failing cells [SIMULATED] | 36 |
| Left/right swap set, switch off: false reps / side errors [SIMULATED] | 30 / 5.1 % |
| 2,160 synthetic: reps found / peak error median, 95th [SIMULATED] | 98.8 % / 1.7°, 7.5° |
| Phone: model time / camera-to-result [PHYSICAL, one phone, quoted from 28 Dec] | 27-29 ms / 40 ms |
| Goniometer agreement [CLINICAL] | not measured |

Sources: `bench/results/2026-12-28-day7/FINAL-ASSESSMENT.md`, `2026-12-29-whole-rep/`, `2026-12-28-limb-swap-restore/`,
`2026-12-29-upstream-sync/`.
