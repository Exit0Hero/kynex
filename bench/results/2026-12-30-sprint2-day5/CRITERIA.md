# Sprint 2 Day 5: tracking interruption and recovery, frozen criteria (30 Dec 2026, before code)

Plan acceptance (frozen in `docs/sprint-2/SPRINT-2-PLAN.md`, unchanged) plus the owner's Day 5 requirements (30 Dec).

## Baseline (measured today, before any change)
- Injected losses on the 65 clips (`bench/sprint-2/injected-losses.ts WR=2`, reproduces 29 Dec exactly): invented 0;
  interrupted reps kept: end 0.1 s 4/36, end 0.6 s 6/36, every other cell 0/36 (the 10 all closed before the loss);
  **clean reps lost only with the whole-rep check on: 6** (end 0.6 s: 45/51). Traced: in all 6, tracking returned
  100-300 ms before the next rep began, with no rest frame seen in between, so the rep's span reached back into the loss.
  Losses of 1.5 s and middle 0.6 s lose the same reps with the check off (today's gap rules), not counted here.
- Gap sweep: G2 fails 36 (neck rotation 18, side bend 18, all re-acquired), with the check on **and off**. Cause known
  from Sprint 1: the fresh standing reference after re-acquisition. Switch `reacquiredReference` (RR, Sprint 1, passed,
  off) gives 0.

## Candidate: loss recovery (tracker option `lossRecovery`, switch to be added, off for everyone)
Only with the whole-rep check on. Doubts are kept in two kinds:
- **Identity doubts** (re-acquisition, identity doubt from the person guard, identity anchor hold): unchanged. A rep is
  discarded if one falls anywhere from the movement's onset (moveT) to its end. **An interrupted rep is never resumed
  and no rep is credited across an identity doubt.**
- **Missing-frame doubts** (no pose): a loss counts against a rep if it ends at or after the rep's first measured sample
  (the observed start). A loss that ended before the observed start (at least one tracked frame after the loss is not
  part of the rep) does not void it. When such a loss lies between moveT and the observed start, the rep's duration
  is measured from the observed start (hidden time is never credited).
No constant changes. Losses of TRACKING_GAP_MS or longer keep today's gap rules.

## Pass rules
- **D5-1 Injected losses (65 clips, check on + candidate):** invented reps 0 in every cell; no cell keeps more
  interrupted reps than the baseline (so at least the baseline's discards, the plan's "at least 136 of 144" included);
  **clean reps lost only with the check on at most 3** (baseline 6); no cell keeps fewer clean reps than the baseline.
- **D5-2 Gap sweep with the check on:** failing cells at most 18 (baseline 36), G1 and G3 failures 0 (no invented rep,
  no rep across a re-acquisition), with the candidate on, alone and together with RR.
- **D5-3 Composites (identity):** contaminated measurements 0, wrong-person reps 0, other-person frames measured not
  higher than without the candidate.
- **D5-4 Interruption matrix (new synthetic bench, `bench/sprint-2/interruption-matrix.ts`):** phases setup, movement
  start, mid-rep, peak, rep completion; kinds full camera obstruction (no pose, 1-3 s), temporary tracking loss (no
  pose, 0.1-0.6 s), partial body occlusion (the exercise's limbs at visibility 0.1, 0.3-1 s) and leaving and returning
  (no pose 2-4 s, then re-acquired and standing 0.15 torso lengths aside); 4 active synthetic exercises (neck rotation,
  shoulder abduction, side bend, squat), 6 reps each. Scored per case: invented reps (more than the reps performed, or a
  counted rep overlapping a leave-and-return), interrupted reps counted, clean reps lost, false coaching warnings.
  Rules: invented 0 and reps counted across a leave-and-return 0 in **every** feature combination; with the check on,
  interrupted reps counted across obstruction or tracking loss 0; false coaching warnings not higher than all-off.
- **D5-5 Combinations:** identity anchor (IA), whole-rep check (WR), left/right restore (LR), re-acquired reference (RR)
  and the candidate (LRC, needs WR), every allowed combination (24), on the matrix, the gap sweep and the composites:
  every combination meets D5-4's rules and none is worse than all-off on invented reps, contaminated reps or false
  coaching warnings. Lost clean reps are reported per combination.
- **D5-6 Uncertain labels give no clinical feedback:** on the leg and arm swap sets with LR on (alone and with WR), no
  form fault or coaching warning is raised for a side on a frame where that side's limbs are marked not observed, and
  false coaching warnings are not higher than with LR off.
- **D5-7 Preserved:** switch off: frozen regression 12 of 12 identical. Candidate on (with WR): 65 clips exact counts,
  total error and false reps no worse than WR alone; real-clip coverage not lower; 2,160 synthetic recall not lower and
  false reps not higher; added host time at most 0.05 ms per frame.
- **D5-8:** unit tests (loss before the observed start keeps the rep; loss inside it discards; identity doubt before
  the observed start still discards; hidden time not credited to the minimum duration); `pnpm check` passes.
- **Phone (pending, PHYSICAL):** palm over lens 3 times in a set of 10: 0 reps from covered time, counting resumes
  within 3 s. Not marked passed until done.

At most two attempts. Side-on left/right recognition and the same-position identity takeover stay recorded as open
risks whatever the result.

## Attempt 2 design (frozen 30 Dec 2026 after attempt 1 failed, before code)
Rules D5-1 to D5-8 unchanged. Only with `lossRecovery` on (and the whole-rep check on); off = exactly as today.
- **Same-person re-confirmation counts as part of the loss, not as an identity doubt:** frames the person guard withholds
  while re-confirming the **same lock** after a no-pose stretch ("recovering": lock interrupted, no re-acquisition, no
  readiness, no size doubt, no hold, one person in view) are reported to the tracker as no-pose; after the guard's
  "recovered" decision, the verify flag raised **only** because the person has been back for fewer than 3 frames is not
  an identity doubt. Every other guard doubt (re-acquisition, readiness, hold, size doubt, two people, known bystander,
  outside the continuity gate, identity anchor hold) stays an identity doubt that voids the rep from its onset.
- **Tracker:** such a loss voids a rep if tracking was re-confirmed **after** the rep's first measured sample; if the
  first measured sample is the re-confirmed frame or later, the rep can count, with its duration measured from that
  sample (hidden time never credited). Every measured sample of a counted rep is then from the re-confirmed person.
- **Known cost, recorded before scoring:** a person who replaces the patient **at the same spot** during a loss of
  under 1.5 s, and passes the continuity gate, could have the first rep after the loss counted (today that one rep is
  discarded; the following ones already count). This adds exposure to the open same-position takeover risk (H1). It
  is reported with the result whatever the scores, for the owner's decision.
