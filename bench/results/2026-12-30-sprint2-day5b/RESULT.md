# Day 5 follow-up: post-interruption segmentation, single attempt: FAILS P1. Closed (30 Dec 2026)

Injected losses with the whole-rep check + candidate (`injected-segmentation.md`):

| | Baseline (check on) | Candidate | Rule |
|---|---|---|---|
| Invented reps | 0 | 0 | 0: pass |
| Interrupted reps discarded (short losses) | 314 of 324 | 322 of 324 | at least 136 of 144, no cell keeps more: pass |
| Clean reps lost only with the check on | 6 | **7** (end 0.6 s: 44/51; end 0.3 s: 50/51) | at most 3, no cell fewer clean: **fail** |

Remaining rules were not run (a failed rule ends the attempt).

**Why:** the candidate does end the pre-loss movement and refuses anything completed during missing frames, as
designed. But a new rep may start only from a frame below the start level **with identity confirmed**, and after every
loss the person guard re-confirms the person for 130-200 ms (two withheld frames, then two "fewer than 3 frames back"
frames; traced on Day 5). In these clips the patient is already past the start level by then, so the rep's start is
not seen with identity confirmed and it is correctly not counted; one more rep is lost this way at 0.3 s. Recovering
these reps would need counting a rep whose start was not seen with confirmed identity, which the owner's rules exclude.

**Verdict:** closed, as approved. The option's code is removed (engine identical to a0d5fcf7). Day 5's D5-1 stays
**failed**: 6 clean reps lost after short losses with the whole-rep check on.
