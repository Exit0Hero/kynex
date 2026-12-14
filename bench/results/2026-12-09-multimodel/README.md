# Adaptive secondary verification and the joint jump guard (9 Dec 2026)

**Evidence: SYNTHETIC simulation.** No secondary model was run: MoveNet/RTMPose assets cannot be downloaded in this
sandbox and no browser or phone was available. The secondary model is simulated from stated assumptions
(`bench/multimodel/sim.ts`): it sees the true pose with noise 0.006, misses 10% of joints, places 5% grossly wrong,
2D only, 80-250 ms latency. Primary "confident errors": 4 per minute, 300-900 ms, one measured joint displaced
0.06-0.14 image units with visibility 0.99. 96 sequences per condition (squat and arm raise; slow/normal/fast;
15 and 30 fps; seeds 101-108). Identical input for every condition.

| Condition | Precision | Recall | False reps | Full correct | Error frames reaching the tracker | Metric available | Secondary inferences / min |
|---|---|---|---|---|---|---|---|
| B consolidated (PoseIntegrity on) | 100.0% | 95.1% | 0 | 90.4% | 100.0% (2,443 / 2,443) | 100.0% | 0 |
| D + adaptive secondary (need-triggered) | 100.0% | 95.1% | 0 | 90.4% | 100.0% | 100.0% | 0 |
| Da + audit switch | 100.0% | 95.1% | 0 | 90.4% | 99.8% | 99.9% | 6.8 |
| G B + joint jump guard (no second model) | 99.8% | 92.3% | 1 | 90.6% | **12.5%** (306) | 95.1% | 0 |
| GD G + secondary triggered by the guard | 99.8% | 92.3% | 1 | 90.6% | 12.5% | 95.1% | 7.2 |

Without injected errors, B and G are identical (no false flags; 0 per 1,000 frames at every speed and frame rate).

Findings:
1. **No secondary model produced a measurable improvement in any configuration.** Confident primary errors do not
   lower confidence and PoseIntegrity flagged none, so need-triggered verification never ran; a 10 s audit ran 6.8
   inferences a minute and caught 5 of 2,443 error frames; with the jump guard, the secondary added nothing the guard
   had not already done. Secondary models stay off; their runtime integration is deferred until recordings show errors
   the primary-only checks cannot catch.
2. The primary-only joint jump guard keeps 87.5% of error frames away from the tracker, with no false flags on clean
   movement, at the cost of recall (95.1% -> 92.3%: hidden joints mid-rep look like tracking gaps), one false rep and
   155 tracker interruptions. In this simulation the errors themselves did not change counting, so the guard only
   pays; on real video the trade-off depends on how often and how badly the model errs. Switch `jointJumpGuard`, off.
