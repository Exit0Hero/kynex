# Keep the standing reference across a re-acquisition when it still matches: frozen criteria (28 Dec 2026, before code)

**Problem (SYNTHETIC, gap sweep 6c8133e rules, run today):** 192 cases, G1 (no extra reps) and G3 (no rep joined across
an identity break) never fail; plain gaps never lose a rep beyond those hidden. But after a **re-acquisition** neck
rotation and side bend fail G2 in 18 of 24 cases each, losing up to 4 of the remaining reps. Cause (traced): a
re-acquired frame clears the standing reference (`baseline`) of the 8 active exercises that use one (neck rotation, neck
side bend, chin tuck, shoulder shrug, side bend, trunk rotation, back extension, calf raise); retaking it needs 1.5 s
of stillness, which a person who carries on exercising never gives (12.2 s calibrating, 6 retries in one case), so the
rest of the set is silently not counted.

**Hypothesis / change (attempt 1, switch `reacquiredReference`, off by default):** on a re-acquired frame keep the old
reference aside instead of only clearing it. While calibrating, if every tracked side's reading stays within the
existing steadiness tolerance (8 deg / 3 cm, `steadyStart`) of the old reference for 300 ms, adopt the old reference
(the person is back in the same start position); otherwise the normal 1.5 s capture runs as today. The fresh placement
after a re-acquisition is still required, unchanged.

## Pass rules
- **R1 (fixes the problem):** with the switch on, neck rotation and side bend meet G2 in all 24 re-acquired cases each,
  and the whole sweep has 0 G1 and 0 G3 failures.
- **R2 (safety):** unit test: after a re-acquisition the person's start reading differs from the old reference by
  15 deg (another person or another position): the old reference is not adopted (a full fresh capture is taken, and the
  reps are measured from the new reference).
- **R3 (no change when off; no harm when on):** switch off: sweep and all 65 drive-dataset clips identical to today.
  Switch on: no clip's full count moves away from its label, and no negative clip gains a rep; every changed clip is
  listed.
- **R4:** unit tests for adoption and non-adoption; `pnpm check` passes.

Two attempts at most. If it fails it stays off.
