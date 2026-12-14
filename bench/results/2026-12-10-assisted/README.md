# P5.1 secondary-assisted joint recovery: results (criteria in CRITERIA.md, frozen first)

Candidate E (`jointJumpSecondaryAssisted`, off by default): time-aware guard with the STRICT geometric release
(continuity only within 200 ms and explaining >= 65% of the onset step); real fast movement is instead released when
the live secondary model confirms the held position at a frame INSIDE the hold (`JointJumpGuard.confirmAt`, fed by
`StepResult.verdict`); the secondary model is preloaded at session start so the first trigger can verify.

Evidence: the REAL SecondaryVerifier / SecondaryClient / guard / integrity code, with only the worker replaced by a
replay (`bench/assisted/harness.ts`): real MoveNet Lightning output per frame (real video) or the Phase 2 simulated
secondary (synthetic), with latency.

| Criterion | B Phase 2 | D Phase 4 | D + verification | **E** | Target | Met |
|---|---|---|---|---|---|---|
| E1 real MediaPipe streams x 10 schedules, frames flagged | 11.38% | 5.26% | 4.97% | **9.86%** | <= B | yes vs B on the same streams; **no** vs the 8.30% written in CRITERIA.md (see note) |
| E2 synthetic error frames accepted | 12.5% | 11.2% | 10.8% | **3.7%** | <= 5% | yes |
| E2 recall (bridging) | 92.3% | 93.2% | 94.0% | **94.2%** | >= 93.5% | yes |
| E2 false reps | 1 | 2 | 2 | **1** | <= 1 | yes |
| E2 interruptions | 155 | 13 | 5 | **3** | <= 155 | yes |
| E2 availability | 95.1% | 95.8% | 96.0% | **96.0%** | >= 96.0% | yes |
| E3 no injected errors identical to no guard | yes | yes | yes | yes | | yes |

Note on E1: CRITERIA.md quoted B's 8.30%, which was measured over 8 streams including MoveNet streams. E needs MoveNet
as its secondary, so it can only be evaluated on the 4 MediaPipe streams, where B flags 11.38%. The criterion was
mis-specified; both readings are reported.

Attempts: 1 = confirmation via the existing freshness rule (joint must not have moved since the analysed frame):
12.60% real flags (fails): a held FAST joint has always moved. 2 = confirmation judged at the analysed frame + model
preload (the first dispatch was being spent on loading): above.

Limits: real-video flags are unlabelled (MediaPipe not ground truth); synthetic secondary is simulated; E depends on the
secondary actually running (relative budgets on slow devices allow few inferences, bench/results/2026-12-10-resources),
without it E holds suspect joints longer than D. D + verification remains the most conservative real-video option.
