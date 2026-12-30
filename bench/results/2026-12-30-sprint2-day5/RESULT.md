# Sprint 2 Day 5 result: tracking interruption and recovery (30 Dec 2026)

Criteria: `CRITERIA.md` (frozen before code). Nothing new is switched on for anyone.

| Rule | Result | Numbers |
|---|---|---|
| D5-1 injected losses: clean reps lost at most 3 (baseline 6) | **fail, both attempts** | loss recovery attempts 1 and 2: 6 lost (unchanged), 0 invented, interrupted discards unchanged. Candidate closed; code removed |
| D5-2 gap sweep failures at most 18 (baseline 36), G1/G3 0 | **pass with the existing switch RR** | off 36; whole-rep check alone 36; RR 0; whole-rep check + RR 0; G1 and G3 0 everywhere |
| D5-3 composites | unchanged | no new candidate; Day 2: contaminated 0 with the whole-rep check, alone and with the identity anchor |
| D5-4 interruption matrix (220 cases per combination) | **pass** | invented 0 and reps counted across a leave-and-return 0 in all 16 combinations; with the whole-rep check, reps counted whose span overlaps an obstruction or loss 0 (check off: 18); false coaching warnings 0 |
| D5-5 combinations (IA, WR, LR, RR: 16) | **pass** | no combination worse than all-off; clean reps lost: 131 without RR, 49 with RR (setup-phase losses dominate: placement must restart) |
| D5-6 uncertain labels give no clinical feedback | **pass** | warnings on a frame where that side's limbs were marked not observed: 0 in every set; arm swap set: false warnings 11 with LR off, 0 with LR on |
| D5-7 preserved | pass | frozen regression 12 of 12 identical (engine back to the Day 4 state) |
| D5-8 | pass | `pnpm check` passes (engine 1304, web 888, api 487, motion 41; 0 failures) |
| Phone: palm over lens | **pending** | PHYSICAL, not done |

## Why loss recovery failed (traced)
A loss near the end of a rep hides that rep's return to rest. The tracker never sees it end, so it follows one movement
from before the loss into the next rep. That merged movement does span the loss; discarding it is correct. Attempt 1
(missing-frame doubts timed from the first measured sample) and attempt 2 (also treating the person guard's same-person
re-confirmation as part of the loss) cannot separate the two reps. A different approach (end a movement whose return was
hidden, start the next from the frames after the loss) is a new item and needs the owner's approval.

## Evidence tiers and limits
- Matrix and gap sweep: SYNTHETIC (one smooth synthetic person; integrity, jump guard, verifier and adaptive inference
  not modelled). Injected losses: RECORDED VIDEO with inserted losses, not real interruptions.
- Partial occlusion is simulated as low confidence on the moving landmarks only.
- Open risks unchanged: side-on left/right recognition; same-position identity takeover (H1).
