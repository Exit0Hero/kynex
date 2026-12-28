# Tracking-gap sweep: frozen rules (28 Dec 2026, written before the sweep is run)

Directive engine 7 (short tracking gaps, duplicate-count prevention, interruption recovery). Existing tests cover a
few single cases (`camera-dropouts.test.ts`, `brief-gap.test.ts`, `reacquired-readiness.test.ts`). This is a grid.

**Setup (SYNTHETIC):** patient tracker options as `eval-videos.ts` builds them (placement, framing, start foot room,
peak refinement, reset on re-acquisition) after `PoseSmoother({ keepUnsmoothed: true })`; 30 fps; 3 s standing still,
then 6 identical full reps (2.4 s movement + 0.8 s rest each). Exercises: every active rep exercise the synthetic
generator can perform (`bench/camera/view-sensitivity.ts` MOVES with a rep rule). One gap per run in rep 3, starting
at rest, mid-rise, the peak or mid-lowering; length 100, 300, 600, 1000, 2000 or 4000 ms; frames in the gap are not
delivered (`tracker.miss()`), as the app does. Each gap twice: plain, and with the first frame after it marked
`reacquired` (identity not established).

## Rules (each case)
- **G1 safety:** full reps counted <= 6. Never a duplicate or invented rep.
- **G2 no over-loss:** full reps counted >= (reps whose movement lies wholly outside the gap) - 1. At most the rep
  next to the interruption may be lost beyond those the gap hid.
- **G3 identity:** with `reacquired`, no counted rep starts before the gap ends and ends after it (no rep joined across
  an identity break).
- **Control:** with no gap, all 6 reps count for every exercise (otherwise that exercise is reported, not judged).

Outcome: a failing case is a bug report with its exact parameters. Any engine fix gets its own criteria (two attempts).
