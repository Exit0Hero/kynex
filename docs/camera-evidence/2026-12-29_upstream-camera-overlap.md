# Upstream camera changes not taken in the 29 Dec 2026 sync (for the owner's review)

The 29 Dec sync merged the original repository's `main` (b8f0624, 136 commits after the common ancestor b8809e7) into
branch `sync/upstream-2026-12-29`. The original repository kept developing **its own copy of the same experimental
camera engine** in parallel with ours. The two copies diverged deeply (tracker 33 conflicting places, 445 conflict hunks
in all), so the camera cannot be merged line by line without changing what patients are measured with.

**Rule applied:** our camera engine, camera pipeline and camera screens stay exactly as validated in the seven-day sprint
(backup tag `camera-sprint-2026-12-29`, da03898). Every upstream camera change is listed below and none of them changes
patient measurement here. Taking any of them is a camera change: it needs frozen criteria, at most two attempts and the
owner's approval, like any other camera candidate.

## What was taken
| Upstream | What | How |
|---|---|---|
| 415c9c98 | The Hindi word for a repetition that is also the word for rape removed from every screen and spoken line, plus the test `patient-words.test.ts` | applied to every camera file, **and to our own camera text upstream never had** (exercise summary, report labels, clinician PDF note); the test now guards the whole repository. Changed Hindi lines no longer match their old Fola clips, so those stay silent (words on screen) until re-recorded, as upstream did. |
| f667fff6 (part) | One pain slider everywhere: the pain question on the exercise screen | applied to our session screen |
| 3bc6b970 (part) | Approved text sizes and spacing (28 Dec) | 5 of 21 lines on our session screen match exactly and were swapped; the rest belong to upstream's rebuilt screen and were not taken |
| 0aeea74a (part) | Shop: the physio's product suggestion on the clinician's session page | merged next to our session PDF download |
| 415c9c98 in `lib/motion/src/explain.ts` | the same Hindi fix in the original engine's explanation text | the only change taken in `lib/motion/` |

## Not taken: the original engine `lib/motion/` (12 upstream commits)
In this fork `lib/motion` is the frozen offline reference, **but the app still reads its video-exercise list** to decide which
exercises the camera counts. Upstream's newer `lib/motion` moves 11 exercises from video to camera counting (draft rules never
checked on people), which would switch on the 11 exercises the fork keeps inactive. So `lib/motion` stays at the sprint version
(apart from the Hindi fix above). For reference, upstream's newer original engine on the 65 real clips: held-out 5 of 8 exact,
error 13, **4 invented reps** on 13 no-exercise clips (old original 3 / 23 / 2; ours 3 / 19 / 0).

## Not taken: counting and measurement (would change patient results)
| Upstream | Change | Overlap with ours |
|---|---|---|
| 7a3adc60 | The first rep sets the person's range; one counter everywhere; fixes from upstream's 27 Dec phone test | changes when a rep counts; ours counts against the clinician-set range with our frozen rules |
| 2c54a728, c7a13e86, 85f8f037 | First-rep range: resting position from the still second; small-movement first rep | depends on 7a3adc60 |
| b1590594 | Pain stops the first-rep retry; a covered lens or frozen camera clears the screen; small-movement first rep | the covered-lens part overlaps our tracking-loss and whole-rep handling |
| e01a51af | Same side measured through a set; starting position learned again after the person returns | overlaps our **re-placement** (patients) and **reacquired reference** (off) |

## Not taken: camera screens and guidance (built on upstream's counter)
| Upstream | Change |
|---|---|
| a002394e | Exercise screens as approved (drawings v3): name and count in one row, no distance line, in-place sound, practice with lines |
| bc6befb5, 9c22e1ff | "In the right place" worked out from the picture, no distance in metres; lining-up words from the counter | overlaps our placement and framing |
| e1203563, 1b0910c3, 6fe52f98 | Exercise guidance parts 1-3: which side, phone first, two tips a set, no "Perfect set"/"All 10 done well" after a short rep, first-rep words |
| f1190304 | Practice screen on a phone: message clear of the head |
| 9feeae73, 08cb81b6, aa1da79f | Coach lines released as their Fola clips arrived | ours already releases every line with a clip; the near-miss and first-rep lines exist only in upstream's counter |

Older upstream camera commits (12-18 Dec) were reviewed at the 19 Dec sync (`docs/UPSTREAM-SYNC.md`).

## Approved-screens register
Upstream's register of owner-approved screens (`artifacts/web/src/approved-screens.ts`) is now in the fork. Its 12 camera-screen
entries (lining up, counting, going wrong, side by side, two halves, rest, exercise complete, session start, Try it) describe
upstream's screens, not ours: they are marked `forkPending` and the test reports them as TODO (not deleted, not passed).
One more upstream test is TODO for the same reason: `lib/exercise-pain.test.ts` "the camera screen stops the counter asking for
another first rep" (b1590594): the first-rep retry exists only in upstream's counter. Its first case (pain reaches the camera
screen) runs and passes. **These 13 TODO items are the only pending ones; every other test must pass.**

## Suggested next step (owner's decision)
The most patient-relevant upstream items are the **first-rep range** rule, the **covered-lens / frozen-camera** handling
and the **approved v3 exercise screens**. Each should be evaluated as a candidate against the frozen regression suite
(65 real clips, 2,160 synthetic, 120 conditions, whole-rep scenarios) before any of it reaches patients.


## Project head's decision (30 Dec 2026)
The 22 upstream camera changes listed here stay out of this release. Each will be evaluated on its own in Sprint 2, under
the usual rules (frozen criteria first, at most two attempts). The 13 TODO tests stay pending until then.
