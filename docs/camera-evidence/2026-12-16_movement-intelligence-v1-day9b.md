# Day 9B — independent adaptive anatomical reliability (experimental candidate)

Exact parent e6e4641da7fd41f989efc41dd845797ec6a00b4f.
Day 9A baseline: 36/36 clip smoke gate, 1945/2160 delivered, zero
processing errors/stale, all 8 eligible squat/curl clips had proxy evidence.
Front-or-back 575/621, side 403/664, diagonal 102/660 stable matching
clip labels. Side upper visibility 65–68%; diagonal abstention 546/660.
Shoulder exercise is unconfirmed: only visibility and orientation reported.

The new independent research summary uses the existing exercise profile,
operator view, same-frame observed MP primary landmarks, and projected
support preference. It does not change existing fixed-side lock, temporal
analysis, classifier thresholds, model planning, production counting or
patient feedback. Raw geometry that explicitly contradicts the operator
view withholds the sample; unknown geometry is counted, not confirmation.
An alternate visible limb cannot replace a locked sample. After three
consecutive alternate-only observations the original epoch closes; three
fresh consecutive preferred observations qualify a new epoch. Same-side
reacquisition also starts an independent epoch. Missing both sides,
conflicts, invalid input, skipped IDs and time gaps interrupt the streak;
context change closes the epoch. Every epoch uses existing jump quarantine
and no cycle gate. No cross-epoch speed, range, repetitions, symmetry,
or identity substitution. Operator unknown and diagonal stay withheld.

Acceptance: full pnpm check, exact 288 replays against Day 8E, all 36
same clips vs Day 9A, previous squat gate and 90% aggregate delivery per
exercise; every new channel has explicit accounting, finite valid counts
and independent epoch continuity. Insufficient new evidence is reported;
no accuracy claim or threshold tuning on this dataset. The first research
comparison is descriptive and does not claim improved accuracy. No
dependencies, main merge, or original engine changes.
