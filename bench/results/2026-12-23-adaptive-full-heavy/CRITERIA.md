# Adaptive Full + Heavy: frozen criteria (23 Dec 2026, before any mixed result)

Idea: run Full on every frame (as now) and call calibrated Heavy only on frames where Full is unsure, using Heavy's
landmarks for that frame.

Cost on the owner's phone (PHYSICAL, `../2026-12-22-heavy-phone`): Full 54 ms, Heavy 86 ms per frame, same thread.
The decision needs Full's output first, so a Heavy frame costs 54 + 86 = 140 ms. Mean cost = 54 + 86 p, where p is the
share of frames that call Heavy. (Loading both models also adds Heavy's 2.5-16.6 s set-up and its memory.)

Offline simulation: `bench/camera/adaptive-mix.mjs` builds one landmark stream per clip from the 22 Dec GPU Full
landmarks and the calibrated Heavy landmarks (`../2026-12-23-heavy-calibration`), then the usual counting and
stability benchmarks run on it. Optimistic by construction: Heavy's offline landmarks come from running Heavy on every
frame (its own tracking), which a sparsely called Heavy would not have.

Trigger (fixed now, one attempt): Full found no person, or at least 2 of the 12 limb joints (shoulders, elbows, wrists,
hips, knees, ankles) have Full image visibility between 0.3 and 0.7, the band where gate decisions flip.

Worth a phone test only if, on dev + val:
1. exact clips > Full's or total |count error| < Full's, with no labelled rep lost and zero negative false reps; and
2. p <= 6.3 % of frames (mean cost <= 1.1 x Full's 54 ms); and
3. raw jitter not worse than Full's by more than 5 % (switching models between frames can add jumps).
Held-out reported only.
