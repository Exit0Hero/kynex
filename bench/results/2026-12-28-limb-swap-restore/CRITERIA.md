# H13: side consistency during brief left/right label swaps, frozen criteria (28 Dec 2026, before code)

**Owner approval (28 Dec, Day 5 review):** "a new, narrowly scoped design for side-specific exercises". Do not revert
d0263e5; keep fast-rep recognition; freeze criteria first; validate one-sided and alternating separately; 15/24/30/60
fps; real recordings as well as simulation; ambiguous limb identity is uncertain, never a confident wrong rep.

**Design (new switch `limbSwapRestore`, off by default; only exercises whose laterality is not bilateral, arms and
legs, as the closed guard):** per frame, the closed guard's exchange test against the previous frame (image space,
torso lengths: straight vs crossed distance; chains at least MIN_SEPARATION apart; jump above MIN_JUMP).
- **Confident exchange** (crossed < 0.5 x straight, the guard's own ratio): the group's left/right landmarks are
  **exchanged back** in image and world. Nothing is hidden, nothing is delayed (decided on the frame itself).
- **Ambiguous** (a jump above MIN_JUMP that an exchange explains better than movement, crossed < straight, but not
  confidently): the group is marked not observed for that frame (identity uncertain: no measurement from it).
- The reference for the next frame is the corrected frame, so a long exchange keeps being corrected.
- No constants change (the closed guard's MIN_JUMP, MIN_SEPARATION, SWAP_RATIO are reused). No limits change.

Bench support (setup, not a rule): the synthetic generator gets a one-sided option (every arm raise on the left) so
one-sided and alternating patterns are scored separately; default output is unchanged.

## Pass rules (all in the patient setting, `--filter experimental-refined`, unless stated)
- **S1 (9 Dec marks):** the 9 Dec swap set (squat + shoulder abduction, 3 speeds, 15 and 30 fps, seeds 101-108, 96
  sequences): false reps <= 13 and side errors <= 1.9 %.
- **S2 (fast reps kept):** on the same set, recall >= 97.3 % (today 98.3 % minus 1 point), and recall of the fast rows
  not lower than today's.
- **S3 (frame rates, patterns):** shoulder abduction with swaps, alternating and one-sided separately, at 15, 24, 30
  and 60 fps, 3 speeds, seeds 101-108: in every (pattern, fps) cell, false reps and side errors no higher than with the
  switch off, and recall at most 1 point lower.
- **S4 (no false alarms):** without swaps (shoulder abduction, the six default disturbances, 15 and 30 fps, seeds
  101-108): identical to the switch off on every scored number.
- **S5 (uncertain, not lost):** "can't see" interruptions on the S1 set <= 12 (attempt 2 of the closed guard: 62).
- **S6 (real recordings):** all 65 labelled/negative clips with the switch on in the clip chain: total count error
  and exact-count clips no worse than off, 0 false reps on the 13 negatives; every clip whose count changes is listed.
  Frames corrected or marked uncertain per clip are reported (real swap truth is not known).
- **S7 (cost):** no added delay (per-frame decision); host time per frame for the guard <= 0.05 ms on the laptop.
- **S8:** unit tests (confident exchange restored, ambiguous marked, no action without a jump or with chains close,
  bilateral exercises untouched); `pnpm check` passes.

At most two attempts. If both fail, the switch stays off and the evidence is documented. Phone verification and the
owner's approval are needed before any patient use.
