# Day 8B — selected-limb temporal continuity (experimental candidate)

Parent: 4d29a257e014c72d484fc59c6e6b9578b7a34b7f. Day 8A accepted
on the 288 private replay identity, pnpm check and 12-clip smoke benchmark.
Day 8A delivered 629/720 frames vs 649 in Day 7D, with stable knee locks
in each side-view clip; 179 selected samples and 165 continuous intervals.
First-clip cold start (11/60) remains a separate unresolved performance issue.

Day 8B consumes the exact forward-only Day 8A selected-side stream via
an optional observer that leaves the prior summary unchanged. Each channel
and context run is independent. Missing/invalid samples, skipped IDs,
context changes and capture gaps break trajectories. No interpolation,
backfill, smoothing, extrapolation, cross-side blending or new models.

An adjacent change of >=35 degrees AND >600 degrees/second is quarantined
as a possible image-plane jump. A subsequent adjacent plausible observation
starts a fresh segment; no velocity or excursion crosses the rejected sample.
Repeated suspicious changes are withheld until a plausible observation or
a new segment. No physical maximum-speed or clinical accuracy claim.
The same Day 7B exploratory excursion gates are used only for its eligible
exercise/channel pairs, now on the locked side, not actual repetitions.

Fork main regional-depth research reviewed: no evidence for a single-leg 3D
withholding fix; no depth substitution added. Upstream main has divergent
patient UI/auth/camera changes; no unreviewed merge or original engine edit.

Acceptance pending:
- focused checks, full pnpm check and exact 288 parent comparison;
- same 12 local research clips, same settings, baseline Day 8A summary;
- preserve Day 8A smoke checks, >=90% aggregate delivery relative to Day 8A,
  no stale/error frames, all four side clips maintain selected continuity;
- each continuity run must match selected side and sample counts from Day 8A,
  accepted plus withheld equals selected observed, intervals never increase,
  every side-view knee clip has an accepted consecutive interval;
- review jump count, recoveries, coverage and latency; thresholds provisional,
  no ground-truth measurements, no clinical release or patient integration.
