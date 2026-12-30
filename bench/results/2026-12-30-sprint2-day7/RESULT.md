# Sprint 2 Day 7 result: regression, integration and safety assessment (30 Dec 2026)

Criteria frozen in `CRITERIA.md` (ea37b0d8) before any run; none changed. Full report, scorecard, GO/NO-GO and the
outstanding physical and clinical tests: **`docs/sprint-2/FINAL-ASSESSMENT.md`**. Sprint 3 proposal:
`docs/sprint-3/SPRINT-3-PLAN.md`.

| Run | Result | File |
|---|---|---|
| 1 Sprint 1 frozen regression | 12 of 12 identical | `regression-sprint1.txt` |
| 2 Sprint 2 suites on the final tree | 25 of 25 identical to Days 1-6 | `regression-sprint2.txt` (`bench/sprint-2/day7-suites.sh`) |
| 3 65 clips, 16 combinations + SU + CR | counts unchanged in all 18 (28/36, error 24, 0 false reps, 0 lost, 0 added); LR: 2 lunge side changes (unverified), 3 lunge boundaries moved | `clips/README.md` (`bench/sprint-2/clip-combos.ts`) |
| 4 Repeatability (R-1) | **pass**: false "change" 0.0-0.1 % (limit 5 %); MDC95 3.8-4.6 deg squat, 5.1-9.4 deg arm raise; comparison threshold about 10.6 deg, so 5-10 deg changes are missed | `repeatability.md` (`bench/sprint-2/repeatability.ts`) |
| 5 Limited range (L-1) | **fail** for the frozen 40 deg squat: the assessment measures nothing below about 47 deg (squat) or 89 deg (arm raise); the tracker's separate small-movement list keeps a peak only from about 37 / 72 deg (corrected 30 Dec); 50 deg / 90 deg measured; no correctness or safety label anywhere | `lib/motion-experimental/test/assessment.test.ts` |
| Physical / clinical | none run; all pending | FINAL-ASSESSMENT sections 7-8 |

Bench change: `bench/src/synthetic.ts` gained an optional `fixedPeak` (same random draws; every existing sequence
unchanged, shown by the 25 identical suites and the identical 2,160-sequence synthetic run). `pnpm check`: exit 0
(engine 1,320, web 888, server 487, original engine 41; 0 failures).
