# The 11 inactive camera exercises: validation status (23 Dec 2026)

None of the 95 local recordings shows any of the 11 exercises, so none can be validated on real people here. They stay
inactive (owner rule; `docs/CAMERA-ACTIVATION-2026-12-21.md`). What could be checked without new recordings:

1. SIMULATED: `lib/motion-experimental/test/video-moved.test.ts` (synthetic poses: wiring and rule logic only) passes in
   the full suite.
2. RECORDED VIDEO, **proxy only**: the two squat variants' rules run on the real squat recordings (normal squats,
   GPU Full landmarks, Claude-labelled counts). This shows the rules work on real landmarks. It does not show they work
   for the real exercise: a ball against a wall or a foam pad changes the movement and the view.

| clip (split) | label | live squat rule | squats on a foam pad | ball squats (side-view rule) |
|---|---|---|---|---|
| squat (8) dev, side view | 6 | 6 | 6 | 5 |
| squat (7) dev, front-oblique | 6 | 5 | 5 | 0 |
| squat (4) val, front-oblique | 2 | 2 | 2 | 1 |
| squat (2), (3), (11) held-out | 2, 6, 4 | 2, 5, 4 | 2, 5, 4 | 0, 0, 0 |
| squat (10), (12), (13) held-out | 4, 3, 5 | not placed | not placed | not placed |

Foam-pad squats behave exactly like the live squat (same rule, front view). Ball squats count only from the side, as
designed: front views are refused, which is the intended behaviour, not a fault.

## Activation matrix

| exercise | view | rule checked on | what is missing before activation |
|---|---|---|---|
| squats-foam-pad | front | synthetic; real normal squats (same counts as squat) | recordings on a foam pad (balance sway, pad hides the ankles?) |
| ball-squats | side | synthetic; real side-view squat 5/6 | recordings with the ball at the wall (the ball may hide the hips) |
| wall-push-ups | side | synthetic only | any recording |
| rows-medium-band | side | synthetic only | any recording |
| lats-light-band | front | synthetic only | any recording |
| lower-traps-ball | – | synthetic only | any recording; lying on a ball is hard for a single camera |
| lower-traps-wall-band | front | synthetic only (Y counts, low arms refused) | any recording |
| glutes-all-fours-foam-pads | side | synthetic only | any recording (all-fours placement) |
| side-walking | front | synthetic only | any recording (the person leaves the picture sideways) |
| corner-stretch | side | synthetic only; hold timing differs from upstream (owner decision, test skipped) | any recording; owner decision on hold breaks |
| hamstring-stretch-belt | side | synthetic only | any recording (lying) |

What is needed: for each exercise, at least 3 recordings of a person doing it as prescribed (about 10 reps, phone
where a patient would put it) and 1 doing it wrongly, annotated with the new tool (`bench/annotation/`). The frozen
activation criteria in `docs/CAMERA-ACTIVATION-2026-12-21.md` then apply. The app's demo videos are AI-made and
cannot be used for this.
