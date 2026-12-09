# Adaptive joint-jump recovery (P3.1): evaluation, 10 Dec 2026

**Evidence: SYNTHETIC** (`bench/multimodel/sim.ts`, same 96 sequences, seeds and injected confident errors as Phase 2:
4 episodes/min, 300-900 ms, one measured joint displaced 0.29-0.67 torso lengths at visibility 0.99).

| Condition | Precision | Recall | False reps | Missed | Interruptions | Error frames accepted | Metric available |
|---|---|---|---|---|---|---|---|
| B no guard | 100.0% | 95.1% | 0 | 32 | 1 | 100% | 100% |
| G Phase 2 guard (`jointJumpGuard`) | 99.8% | 92.3% | 1 | 50 | 155 | 12.5% | 95.1% |
| G2 adaptive guard | 99.8% | 93.5% | 1 | 42 | 144 | **4.1%** | 96.0% |
| **G2T adaptive + bridging (`jointJumpAdaptive`)** | 99.8% | **93.5%** | 1 | 42 | **6** | **4.1%** | **96.0%** |

Without injected errors (`jump-sim-noerrors.md`) G2 and G2T are identical to B: 0 false flags, 94.9% recall.

Defects fixed (each found by measurement, see joint-jump.ts header): prediction drift while held (errors learnt, true
position then hidden); cascade re-initialisation (correct child flagged when the parent returns); occlusion wiping
history; fixed threshold. Bridging: the tracker skips (does not measure) frames whose only missing required joints
are guard-suspect, for up to 1 s, instead of interrupting.

Attempts (anti-loop rule, two allowed): attempt 1 REQUIRED a segment-length signature to flag and allowed early
acceptance at wrists/ankles: 16.9% accepted (worse), rejected. Attempt 2 (this) uses the signature only to sharpen the
test. One implementation bug in attempt 2's own cascade rule was fixed after a unit test exposed it.

Trade-offs and limits:
- Recall remains below no-guard B (93.5% vs 95.1%): hiding a misplaced knee across a rep's peak loses that rep; B
  "counts" partly on contaminated data. Precision 99.8% (1 false rep) vs B's 100%.
- Known limitation (test "v2 KNOWN LIMITATION"): a steady sideways elbow/knee error whose segment lengths stay within
  20% is accepted as movement after 200 ms, and its correct child joint is then hidden until 1 s. Proposed next step:
  accept early only when the joint was still moving at the start of the hold.
- Thresholds are engineering values tuned on synthetic data only.

## UPDATE (same day, real development video): does NOT transfer to real input
Live and offline runs on real MediaPipe output (bench/results/2026-12-10-live) show the adaptive guard flags far more
than the Phase 2 guard at the live loop's irregular ~17 fps: 33% of frames vs 0% offline on pose_1, 64-69% vs 22-25%
live on looping input. The synthetic result above does not hold on real input. **Do not enable jointJumpAdaptive for
real use**; see the live README for cause and the proposed fix.
