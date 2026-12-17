# Day 8D — torso viewpoint evidence (experimental candidate)

Parent: 086c561564ba152dcc088ac329eb60325f73c394. Day 8C passed the
288 replays and 12 squat clips; 621/720 delivered and 177/178 selected
knee observations accepted. Median per-clip primary latency varied
from 39.3 ms (8B) to 49.7 ms (8C). Cold-start and runtime variation
remain separate open issues; no causal claim.

A new independent diagnostic classifies estimated torso orientation
from the existing same-frame MP primary. Both hips and shoulders must
be observed in image and model-estimated hip-centred world space.
A valid horizontal lateral pair span, projected torso size and agreement
are required. No image/world coordinate averaging or new inference.
Absolute yaw proxies for each pair use atan2(abs(dz),abs(dx)).
Both must be in the same class: <=25 degrees front-or-back,
35–55 diagonal, >=65 side; intervening bands abstain. Pair difference
must be <=20 degrees. The model-span and horizontal-fraction floors
are experimental geometry sanity checks, not physical accuracy tests.
Three consecutive matching observations (10–250 ms) are needed.
Any unknown, changed view, skipped ID, gap or context boundary withdraws
the stable class immediately; no backfill or persistence through absence.

No separation of front/back, calibration, exact camera placement, pitch,
roll, person identity, depth accuracy or patient correction claim.
No automatic change to operator-view selection; diagonal angle
measurements stay withheld. The existing engine and all prior summaries
are unchanged. No dependencies or model changes.

Upstream main file comparison reviewed: divergent patient UI and exercise
changes; no unreviewed merge. Acceptance: pnpm check, exact 288 replays,
same 12 local clips and prior 8C smoke invariants; delivery >=90% of 8C.
Orientation counts must reconcile with delivered frames. At least one
stable matching observation in each known clip-label group is a minimum
utility smoke criterion, not accuracy. Report abstention and disagreements,
including front-or-back ambiguity. Labels are clip-level, not per-frame
ground truth; do not tune thresholds on these same clips or claim clinical
equivalence. No diagonal measurement enablement without independent evidence.
