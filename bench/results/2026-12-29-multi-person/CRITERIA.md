# Native multi-person pose with whole-rep identity check: frozen criteria (29 Dec 2026, before any run)

Owner approval (29 Dec): a narrowly scoped, isolated investigation of the existing pose model's native multi-person
capability: simultaneous poses, persistent patient association, detecting another person entering, conservative
suspension, explicit reacquisition, and validating identity throughout a repetition before committing it. Patient
camera unchanged; at most two attempts; close on failure.

## Not repeated (already closed)
- Two-person mode as such (the camera until 26 Dec): 248 wrong-person frames; about 2x skeleton jitter on recordings,
  about 7x on the phone, 55.8 vs 32.8 ms per frame (`2026-12-25-jitter/`, `phone-one-person.md`).
- Identity lock on two-person mode, 2 attempts (`2026-12-25_identity-p0-investigation.md`): MediaPipe is blind to a
  same-exercise neighbour (one body alternating) and reports ghost second bodies on single-person clips.
- Periodic two-person checks between one-person frames, 2 attempts (`2026-12-24_adaptive-inference-port.md`).

## The candidate, MP (bench-only, replay V = -7 and `eval-videos.ts MP=1`)
1. **Simultaneous poses:** the pose model with 2 people on every frame (composites `two`; real clips `poses-conf-0.5`,
   extracted with 2 people at the app's 0.5 confidence settings).
2. **Patient association:** today's `SubjectContinuity` in continuity mode (as the two-person camera used).
3. **Someone entering / suspension:** every other pose's outline box is passed, on the same frame, to the unchanged
   attempt-2 hold (`identity-hold.ts`, 69169e4): a nearby, mostly separate, at-least-half-height person suspends
   measurement for 1.5 s. Its "mostly outside the patient's box" rule is what should ignore overlapping ghosts.
4. **Explicit reacquisition:** release, or today's guard re-identifying the patient, requires re-placement (existing).
5. **Whole-rep check (new):** a rep is committed only if, between its start and its end, there was no suspension, no
   held frame, no reacquisition and no guard doubt (`needsVerification`); otherwise it is discarded, never shown.

## Rules (limits fixed now)
| Rule | Measure | Limit |
|---|---|---|
| MP-1 | wrong-person frames reaching measurement, composites outside same-spot swaps | ≤ 19 (today 196) |
| MP-2 | committed reps involving the wrong person, **including same-spot swaps** | 0 (today 1) |
| MP-3 | single-person false pauses: real clips exact / total error; single-person clips with the same count; composites alone / background / reflection | ≥ 28 / 36 and ≤ 24; ≥ 97 % (dr-squat-2, -3 excluded as owner-approved refusals); no rep lost |
| MP-4 | ROM: peak of each committed real-clip rep matched (by time) to today's patient camera | median difference ≤ 2°, 95th ≤ 5° |
| MP-5 | recovery after the other person leaves | median ≤ 2 s |
| MP-6 | skeleton stability | still jitter ≤ 1.10x today (from `2026-12-25-jitter`: two-person mode is about 2x; expected to fail) |
| MP-7 | laptop cost (charger, Turbo): pose time per frame p95, CPU/GPU, memory | p95 ≤ 1.25x one-person mode |
| MP-8 | phone cost | frame time ≤ 1.10x one-person mode; judged on the quoted 25 Dec phone data (55.8 vs 32.8 ms) unless a new phone run exists (expected to fail) |

ROM accuracy against a clinical reference is not possible: no angle marks exist yet. Real two-person recordings are
required before any clinical use, whatever the result. Evidence tiers: RECORDED (composites, real clips), INTEGRATION
(laptop), PHYSICAL quoted (phone).
