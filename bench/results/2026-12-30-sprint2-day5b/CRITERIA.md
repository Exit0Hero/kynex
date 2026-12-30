# Day 5 follow-up: post-interruption movement segmentation, frozen criteria (30 Dec 2026, before code)

**Owner approval (30 Dec):** one additional bounded investigation. Day 5's original criterion D5-1 stays recorded as
**failed**. One attempt; if it fails, it is closed and nothing further is added.

## Candidate (tracker option `segmentAfterLoss`, effective only with `wholeRepIdentity`; off = unchanged)
On the first frame after a stretch with no frames (miss()) shorter than TRACKING_GAP_MS (longer gaps and
re-acquisitions keep today's rules):
1. **The movement under way before the loss ends there.** If its return to rest was seen before the loss (the
   existing `returnedBeforeGap`), it closes where it got back, exactly as today. Otherwise it is **discarded** (no rep,
   no partial, no measurement, its faults rolled back). Nothing is completed, interpolated or assumed during the
   missing frames.
2. **A new movement must be observed from its start.** Every side waits until a frame after the loss reads **below the
   rep's start level** (progress < enter) **and** carries no identity doubt (not `identityDoubt`, not `reacquired`).
   That frame becomes the last rest point (`lastRestT`) and the only history the next rep may look back to (the cycle
   buffer restarts there). Until then no rep can start. So a counted rep after a loss has its start-level crossing,
   peak and return all seen after the loss, from a frame where identity was confirmed.
3. Whole-rep identity rules are unchanged: any identity doubt from the movement's onset to its end discards it.
No constant changes.

## Pass rules (original targets kept)
- **P1 Injected losses (65 clips, whole-rep check + candidate):** invented 0 in every cell; **at least 136 of 144**
  interrupted reps discarded and no cell keeps more interrupted reps than the baseline (end 0.1 s 4, end 0.6 s 6,
  others 0); **clean reps lost only with the check on at most 3** (baseline 6); no cell keeps fewer clean reps than
  the baseline with the check on.
- **P2 Gap sweep:** whole-rep check + candidate, and with RR: G1 and G3 failures 0; failures at most 18.
- **P3 Interruption matrix, all 16 combinations of IA, WR, LR, RR**, each also run with the candidate where WR is on:
  invented 0; reps counted across a leave-and-return 0; with WR, reps counted across an obstruction or loss 0; false
  coaching warnings not higher than all-off; clean reps lost not higher than the same combination without it.
- **P4 Composites:** whole-rep check + candidate: contaminated measurements 0, wrong-person reps 0, other-person frames
  measured not higher.
- **P5 Preserved:** switch off: frozen regression 12 of 12 identical. Candidate on (with WR) on the 65 clips: exact
  counts, total count error, false reps on no-exercise clips no worse than WR alone; coverage not lower; added host time
  at most 0.05 ms per frame.
- **P6:** unit tests (pre-loss movement discarded, nothing completed in the gap; a rep seen from below the start level
  after the loss counts; a rep whose start was hidden does not; identity doubt on the re-arm frame blocks it; option off
  unchanged); `pnpm check` passes.
