# Day 5 loss recovery, attempt 2: FAILS D5-1. Candidate closed (two attempts used), 30 Dec 2026

Injected losses with attempt 2 (`injected-attempt2.md`): identical to the baseline in every cell. Clean reps lost only
with the check on: **6 (limit 3)**; invented 0. The person-guard signal worked as designed (traced: the 2 re-confirming
frames were passed as no-pose, the 2 settling frames raised no identity doubt).

**Root cause (traced inside the tracker):** each loss starts at 90 % of the previous rep, so it hides that rep's return
to rest. The tracker never sees the previous rep end; when tracking comes back the person is already going into the
next rep, so the tracker follows **one movement** from before the loss to the end of the next rep (e.g. squat-7:
4000-5400 ms, loss 4400-4800). That merged movement does span the loss, so the whole-rep check is right to discard it.
With the check off the merged movement is counted once and matches the clean rep, which is why the baseline "keeps" it.
Neither attempt touched this: no handling of doubts can recover a rep that the tracker never separated.

**Verdict:** both attempts fail D5-1; under the two-attempt rule the loss-recovery candidate is **closed**. The switch is
not added to the app; tracker option `lossRecovery` and the guard's read-only `sameLockRecovery` stay in the code, off
(off = unchanged, checked by the frozen regression). A different approach (ending a movement whose return was hidden by
a loss, and starting the next one from the frames after it) would be a new item and needs the owner's approval.
