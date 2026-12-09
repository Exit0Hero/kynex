# P4.1 time-aware joint-jump guard (D): results against the frozen criteria (CRITERIA.md)

Switch `jointJumpAdaptive` now selects D (`JointJumpGuard({ adaptive: true })`); the Phase 3 guard is kept only as
`{ adaptive: "v2" }` to reproduce its numbers. Off by default.

| | B Phase 2 | C Phase 3 | **D attempt 2 (shipped)** | D attempt 1 (rejected) | Criterion | Met |
|---|---|---|---|---|---|---|
| Real streams, frames flagged, all 10 schedules | 8.30% | 29.84% | **4.41%** | 0.00% | <= 8.30% | yes |
| Worst schedule vs B | | | duplicate timestamps 4.99% vs 2.49% | none | <= +1 pp | **no** (see note) |
| Real MediaPipe streams (used in selection) | 11.38% | 23.48% | 5.26% | | | |
| Real MoveNet streams (held out of selection) | 5.21% | 36.21% | 3.57% | | | |
| Synthetic error frames accepted | 12.5% | 4.1% | **10.6%** | 29.0% | <= 5% | **no** (better than B) |
| Recall (with bridging) | 92.3% | 93.5% | 93.2% | 94.2% | >= 93.5% | **no** |
| False reps | 1 | 1 | 2 | 1 | <= 1 | **no** |
| Interruptions | 155 | 6 | 13 | 7 | <= 155 | yes |
| Metric available | 95.1% | 96.0% | 95.8% | 96.8% | >= 96.0% | **no** |
| No injected errors: identical to no guard | yes | yes | yes | yes | | yes |

Note on duplicates: D repeats its previous decision on a frame with an already-seen timestamp (the joint stays hidden
on the identical duplicate); B clears all state instead. The extra "flags" are the same decision repeated, not new
false alarms; the criterion counts them anyway and is reported as failed.

Attempts: 1 = physically motivated tolerance (floor 0.22, a_max 60): safe on real video but let 29% of error frames
through. 2 = same design, parameters selected by a rule fixed beforehand on SELECTION data only (synthetic seeds
201-208, MediaPipe streams; `bench/realvideo/calibrate.ts`): floor 0.10, a_max 20, noise_k 2. Scored on the frozen
benchmark (seeds 101-108, all 8 streams). The calibration grid shows the trade-off is structural: no configuration
reached <= 5% synthetic acceptance while keeping real flags low (best 10.5% at 5.3% real flags).

Verdict: D fixes the Phase 3 defect (real-video flags 29.8% -> 4.4%, half of Phase 2) and improves on Phase 2 in
synthetic error acceptance (12.5% -> 10.6%), recall (92.3% -> 93.2%), interruptions (155 -> 13), availability and
every timing fault (bench/results/2026-12-10-timing), but it does NOT meet four of the frozen targets and adds one
false rep. It stays a research switch (off by default); recommended over B as the verification trigger (fewer false
triggers). Synthetic error and smooth-movement models are assumptions; real flags are not confirmed false (MediaPipe
is not ground truth).

## Update after the cascade bug fix (commit following 5c2f3a8)
A correct child joint (e.g. a wrist) that became suspect while its parent was suspect stayed hidden for the full
HOLD_MS after the parent returned: its hold record was in the grandparent relation and could never match the parent
relation again. Found while tracing D's extra false rep (P4.7); fixed by re-judging the child in the new reference.
Regression test fails on the old code and passes on the fix. Frozen-benchmark numbers after the fix:
real streams 4.41% (unchanged); synthetic error frames accepted 11.2% (was 10.6%); recall 93.2%; false reps 2;
interruptions 13; availability 95.8%. The extra false rep is NOT removed by this fix: its remaining cause is the
continuity release letting through a genuine error on a curved (arm-raise) path. A stricter continuity rule (<= 200 ms,
connection <= 0.35 x onset step) met the synthetic targets (3.4% accepted, recall 94.0%, 1 false rep, 95.9%
availability) but raised real-video flags to 12.95% (> Phase 2's 8.30%); it would have been a third attempt and was not
adopted. Recommended Phase 5 work: separate real fast motion from arc-shaped errors with the secondary model rather than
a geometric rule.
