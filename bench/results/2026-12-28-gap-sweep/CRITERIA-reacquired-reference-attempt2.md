# Re-acquired standing reference, attempt 2: frozen criteria (28 Dec 2026, before code)

Attempt 1 (`RESULT-reacquired-reference-attempt1.md`) cut G2 failures from 36 to 2 but failed R1: the normal capture
accepted a window taken mid-movement (80 %-within-tolerance steadiness), beating the old-reference match.

**Change (attempt 2, same switch `reacquiredReference`, off by default):** attempt 1, plus: while an old reference is
held after a re-acquisition, a fresh capture is accepted only if **every** sample of its window lies within the
steadiness tolerance of the window's median (instead of 80 %). A genuinely still person passes; a window spanning
part of a movement does not. Captures with no old reference held (the first capture of a set) are unchanged.

## Pass rules (identical to attempt 1)
- **R1:** switch on: neck rotation and side bend meet G2 in all 24 re-acquired cases each; 0 G1 and 0 G3 failures
  across the sweep.
- **R2:** unit test: a re-acquired person whose still start reading differs from the old reference by 15 deg gets a
  fresh reference (old one not adopted) and reps measured from it.
- **R3:** switch off: sweep and all 65 clips identical to today. Switch on: no clip's full count moves away from its
  label, no negative clip gains a rep; every changed clip listed.
- **R4:** unit tests; `pnpm check` passes.

Last allowed attempt. If it fails, the switch stays off and the item closes.
