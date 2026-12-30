# Sprint 2 Day 4: left/right accuracy on leg exercises, frozen criteria (30 Dec 2026, before code)

**Owner direction (30 Dec):** proceed with Day 4 left/right accuracy; preserve fast-repetition accuracy while correcting
side-classification errors; keep the frozen criteria, regression tests and daily reports.

**Candidate:** the existing H13 left/right restore (switch `limbSwapRestore`, off for everyone; criteria
`bench/results/2026-12-28-limb-swap-restore/CRITERIA.md`, attempt 1 passed on 28 Dec). It was never tested on legs in
simulation, because the generator moved only arms for side-specific work. Day 4 tests it there. Nothing in the
restore changes before these rules are scored; no constant or limit changes.

**Bench support (setup, not a rule):** the generator gets a front-view leg exercise, standing march (`marching`,
alternating, hip flexion per leg, the app's own rest 12 / target 75 rep rule), with a one-sided option (every lift on
the left), and a leg-only swap set `leg-swaps` (noise 0.004; leg chains exchanged 0.5 per second, 2-8 frames). The
test skeleton gets per-leg hip flexion (`hipFlexL`, `hipFlexR`), absent by default. Default output of every existing
bench stays byte-identical.

## Pass rules (patient setting, `--filter experimental-refined`, switch off vs on)
- **D4-1 (Sprint 1 results still hold):** the 9 Dec swap set (S1) gives the 28 Dec numbers: on = false reps 0, side
  errors 0.0 %, recall 99.1 %, 8 interruptions; off = 30 / 5.1 % / 98.3 %.
- **D4-2 (legs, alternating):** marching with `leg-swaps`, speeds slow/normal/fast, 15, 24, 30 and 60 fps, seeds
  101-108: in every (speed, fps) cell, false reps and side errors no higher than off, recall at most 1 point lower.
- **D4-3 (legs, one-sided):** the same with every lift on the left.
- **D4-4 (fast reps kept):** in every fast row of D4-2 and D4-3, recall not lower than off.
- **D4-5 (no false alarms):** marching without swaps (the six default disturbances, 15 and 30 fps, seeds 101-108,
  both patterns): every scored number identical to off.
- **D4-6 (real clips):** the 61 development clips (held-out excluded): exact counts, total count error and false reps
  on no-exercise clips no worse than off; every rep whose side changes is listed. Side truth on real video is not
  known; changes are reported, never scored as corrections.
- **D4-7 (bench unchanged):** existing synthetic and frozen regression output identical with the generator change.

At most two attempts for any change made after a failure (H13 has used 1). If the restore fails on legs it stays off,
and any fix is narrowly scoped, frozen first, and scored on these same rules. Phone check with a known leading leg and
the owner's approval stay required before any patient use.

## Attempt 2 design (frozen 30 Dec 2026 after attempt 1 failed, before code)
Same rules D4-1 to D4-7, unchanged, plus Sprint 1's S3 (8 cells), S4 (identical without swaps) and S5 (at most 12
"can't see" pauses) re-run with attempt 2, since the restore itself changes.

**Change (restore mode only; the hide-only guard is untouched):** a body anchor that the guard never edits: hips for
the legs, shoulders for the arms. Lateral position u = position along the anchor's own right-to-left axis
(aspect-corrected, torso lengths). A labelling is "anchor-consistent" when the left chain's mean u is greater than the
right chain's.
- On a confident exchange: exchange back **only if the result is anchor-consistent**. If the frame as it stands is
  consistent and the exchange-back is not, the frame is accepted as it is and becomes the new reference (this is the
  end of an exchange the guard missed at its start).
- If the anchor cannot decide (anchor width below ANCHOR_MIN_WIDTH = 0.25 torso lengths, as in side views, or the
  two chains less than 0.1 torso lengths apart along the axis): no exchange back; the group is marked not observed for
  that frame (identity uncertain), as the ambiguous case already is.
- Constants are set from body proportions (front-on hips about 0.4 torso lengths wide, shoulders about 0.8; 0.25 is
  a turn of about 50 degrees), not tuned on results.
