# Sprint 3 acceptance criteria (frozen 30 Dec 2026, before any Sprint 3 code; for approval with the plan)

Once the owner approves the plan, these rows are frozen: no row is changed to make a candidate pass. A failed row is
recorded as failed and kept, like D5-1, D6-2 and L-1. Seeds named here are reserved: development uses seeds 101-340, and
coverage checks use **seeds 501-540, never used for tuning**.

## Global rows (every Sprint 3 push)
| Row | Rule | Tier |
|---|---|---|
| G1 | Sprint 1 frozen regression: 12 of 12 identical with every new switch off | SIMULATED + RECORDED VIDEO |
| G2 | Sprint 2 suites (`bench/sprint-2/day7-suites.sh`): 25 of 25 identical with every new switch off | same |
| G3 | `pnpm check` exit 0 and GitHub CI success | UNIT |
| G4 | 2,160 synthetic sequences: peak error not worse than 1.7 / 7.5 deg, reps found not below 98.8 %, false reps 0 (benchmark kept, never widened) | SIMULATED |
| G5 | Nothing new is on for patients; every new switch defaults off (test) | UNIT |
| G6 | Added host time for new per-frame work at most 0.5 ms per frame on the bench machine; phone time pending (PHYSICAL) | SIMULATED |

## Item rows
| Row | Item | Rule | Tier |
|---|---|---|---|
| S3-1 | Measurement stream | A value (or the "not measured" marker) for every frame; never an interpolated value (flag always 0); with the switch on, the 65 clips' counts unchanged (28/36, error 24, 0 false reps) and G4 unchanged | UNIT, SIMULATED, RECORDED VIDEO |
| S3-2a | Episodes: detection | Restricted simulated people (squat 10, 15, 20, 30, 40 deg knee bend; arm raise 20, 30, 50, 70 deg; 15 and 30 fps; clean, noise, spikes, irregular; seeds 501-540): episodes found for at least 95 % of movements of 10 deg or more; smaller ones reported, not judged | SIMULATED |
| S3-2b | Episodes: no invented movement | Still people (60 s, every disturbance set, seeds 501-540): at most 1 episode per 10 minutes; under identity doubt or loss: 0 episodes with values | SIMULATED |
| S3-2c | Episodes: accuracy | Active range error on S3-2a's sets: median at most 1.7 deg, 95th percentile at most 7.5 deg | SIMULATED |
| S3-3 (L-2) | Limited range in the assessment | The Day 7 cases (40 deg squat, 80 deg arm raise) and 50 / 90 deg are measured by the assessment engine with "reached counting target: no"; no correctness or safety wording (L-1 test extended); L-1 stays recorded as failed | UNIT |
| S3-4 | Shoulder accuracy | Error breakdown of the arm raise (depth, hidden joints, shoulder-centre drift) whose shares add up to the total within 10 %; any fix: arm raise 95th percentile at 15 and 30 fps reduced from about 11 deg, squat not worse, counts unchanged; otherwise recorded as not improved | SIMULATED, RECORDED VIDEO |
| S3-5 | Camera perspective | Per exercise, the body-turn and camera-height range in which its band holds, from the extended view sweep; the weekly protocol rejects a view outside it (unit test) | SIMULATED, UNIT |
| S3-6 | Occlusion | Every episode classed fully seen / partly seen / hidden; on the occlusion and combined sets, included episodes whose error exceeds their own band: at most 5 %; hidden episodes never included | SIMULATED |
| S3-7 | Exercise-specific uncertainty | Each band (exercise x view x visibility class) covers at least 95 % of its trials on seeds 501-540; each band states its tier and number of trials; no band below its measured 95th percentile | SIMULATED |
| S3-8 | Repeatability and MDC | SEM and MDC95 for squat, arm raise and marching (full and limited people); false "change" at most 5 % per exercise; all five weekly verdicts covered by unit tests; every verdict labelled "engineering estimate" | SIMULATED, UNIT |
| S3-9 | Personal baseline controller | No "further / more / deeper" cue and no rep target in baseline mode (test); prescribed limits read-only to the engine (no write path, test); "no limit set" raises no limit event; a restricted movement makes a baseline; pain before stored; record chain verifies | UNIT |
| S3-10 | Timestamped data | Series round trip exact to 0.1 unit; the "not measured" marker survives (missing is not zero); every timeline kind produced in synthetic session tests; at most 30 KB per minute at 30 fps with 2 channels | UNIT |
| S3-11 | Recording rate (owner's addition, 30 Dec) | Benchmark 10 / 15 / 20 / 30 per second, grid and native timing, against every processed frame; measures, rules SR-1 to SR-7, SK-1, SK-2 and the decision rule frozen in `bench/results/2026-12-30-sprint3-sampling/CRITERIA.md`; battery pending physical | SIMULATED, RECORDED VIDEO, PHYSICAL (battery) |
| S3-12 | Clinical validation not deferred (owner's addition, 30 Dec) | Goniometer comparison (C1) and real-person repeatability (C2) start as soon as a physiotherapist, a goniometer and volunteers are available, during Sprint 3 if possible; until then every row depending on them is marked PENDING, never passed | PHYSICAL, CLINICAL |

## Pending, never marked passed by engineering
Physical tests P1-P11; goniometer study C1; test-retest C2; wording review C3; physiotherapist limits C4; fresh
validation and two-person recordings; calf raise clips.

## Outline gates for Sprints 4-7
In `docs/roadmap/SPRINT-4-7-ROADMAP.md`; each is re-frozen with numbers at the start of its sprint, before code.
