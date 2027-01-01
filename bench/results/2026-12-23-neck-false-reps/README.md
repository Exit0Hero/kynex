# Neck head-and-shoulders candidate: false-rep fixes, result (23 Dec 2026)

Evidence tiers: RECORDED VIDEO (16 Drive neck clips + the owner's 10 phone clips, GPU Full pose landmarks, patient
path; Face Landmarker on the same 26 clips, GPU), UNIT/SIMULATED. Criteria: `CRITERIA.md`, frozen before any fix result.
All numbers are development evidence: the thresholds were set on these same clips.

## Outcome
| approach | verdict |
|---|---|
| **A. Cross-check with the picture** (corroboration: head turn seen in the picture; trunk facing; no hand at the head; side bend with level shoulders) | **PASS, integrated** (`2a51b61`). Applies in today's mode too. |
| **B. Face Landmarker head angle as the check** | **not adopted as a check**; important finding on range (below) |
| **C. Adaptive neutral** (neutral from any steady 0.7 s pause) | **FAIL, removed** |

The head-and-shoulders option itself **stays off** in the app. It is turned on only after a fresh recording confirms it
(see "Next recording").

## A. Result against the frozen rules
| rule | result |
|---|---|
| 1. false full reps on wrong-movement clips (head-and-shoulders mode) at most 1 | **pass: 5 -> 0**. Head circles (rotation 1), acted pain (rotation 9), lying (side bend 3), isometric (side bend 4), turning round (own 7) |
| 2. real reps kept (own 1-4, 9) | **pass**: 0, 0, 0, 0, 5 unchanged; side-bend partials kept (own 3: 2, own 4: 5) |
| 3. 74 non-neck clips identical, both modes | **pass** (counts and placement) |
| 4. today's mode: no new false rep, no lost real rep | **pass**: turning round (own 7) 1 -> 0 side bends; rotation (2) head circles 3 partials -> 0 |
| 5. `pnpm check` + unit tests | **pass**: engine 1230, web 527, API 221; 6 new tests |

Head-and-shoulders mode on the 16 Drive clips: 11/16 exact, |error| 6 before -> **14/16 exact, |error| 3** after.
The cost: Drive side bend (5), a hand-assisted side bend labelled 1, is no longer counted. Under the rep definition in
`CRITERIA.md` (the head moving on its own) that is correct, but the frozen label says 1 and was not changed.
Side bend (1), the towel stretch (3 counted against label 1), is unchanged from today.

## Cause of every false rep (item 1)
See the table in `CRITERIA.md`:
- head circles and acted pain: a 3D ear-depth artefact, with no turn in the picture;
- isometric: a hand holding the head;
- lying on the side: shoulders far from level;
- turning round in the chair: the whole trunk turned.

**Glancing around (own 8: 3 rotations, also today) is not an error.** Those are real neck turns of 39-46°. In the picture,
in 3D and in the face model, they look exactly like a turn (face yaw 45-52°). No rule can remove them without also
removing real turns. The app's exercise screen, with its steps and count, is what keeps a patient doing the exercise.

## Neck turn vs trunk turn, tilt and noise (item 2)
- **Trunk turning:** shoulder width in the picture against resting. The 3D trunk turn reads 10-36° during the owner's
  real head turns, and the picture shows little change (0.35-0.40 vs 0.38-0.40), so 3D trunk turn is partly a pose-model
  artefact and was not used. The whole-body turn (own 7) drops the width to 2-7 %.
- **Head tilt:** not needed for rotation. The picture check already rejects tilt-only "turns".
- **Tracking noise:** the 3D ear depth is the noisy part. The picture check needs the nose to visibly move past the ear.

## B. Face Landmarker (item 3)
Face found, all frames (`extract-batch.mjs TASK=face`, GPU, 3.8 MB model, offline):
- **full-body Drive clips: 0-2 % on 5 of 16** (face too small);

> **Correction, 2 Jan 2027** (`bench/results/2027-01-01-extraction-integrity/AUDIT.md`): it is 4 of 16. For rotation (10) the tool had shown another video's pictures; with its own, the face is found in 99 %, not 0 % (and in rotation (11) in 100 %, not 51 %). The owner's clips, on which the decision rests, are unchanged.

- **owner's chest-up turns: 16-60 % of frames within a turn to the right**: it loses the face at the top of a turn,
  exactly where a check is needed.

As a false-rep check it would reject only one of the six false reps that A already removes (acted pain, yaw 16°). It
cannot judge two of them (no face at all), and it would need a fail-safe for every real turn where the face is lost. It
also needs a phone timing; pose alone already takes 54 ms (quoted). **Not adopted.**

**The important finding is range.**

| | face model | pose model (what the app uses) |
|---|---|---|
| owner's side bends, top 10 % of tilt frames | 59-64° | ears 19-21°, eyes 19-28° |
| Drive side bend (5) | 53° | 35-42° |
| owner's real turns | 54-71° | 44-64° |

One frame at the top of an owner side bend was checked by eye: the head is clearly tilted about 50-60°. **The pose model
badly under-reads large head tilts**, so the owner's full side bends only ever counted as partial (draft target 35°).
Fixing this needs a head-tilt source other than the pose ear and eye points. The face model's roll is the candidate,
but it adds a second model to the phone. That is a measured trade-off for a later step, not done here.

> **Correction (23 Dec 2026, evening): the "badly under-reads" finding above is withdrawn.** Three peak frames (own 4
> at 2.5 s, own 13 at 7 s and 20 s) were re-checked with the pose points drawn on the picture. The points sit on the
> eyes, ears and mouth, and the eye line measured on the picture is about 30-40° from the shoulder line. The pose
> measures read 26-33° (ears, eyes, mouth all agree within a few degrees), while the face model's roll read 50-65°:
> the face model, not the pose model, is off, probably because the head is also tipped back and its roll angle mixes
> in that tip. The earlier single-frame "50-60°" judgement did not measure against the shoulder line. So the owner's
> side bends really are about 30-35°, at the draft 35° target, and most count as partial for that reason. Whether
> that range should count as full is a clinician's range-level decision (FIX-10), not a measurement fix; nothing was
> changed. Evidence: RECORDED VIDEO, 3 frames checked by eye (Claude), not a reference instrument.

## C. Adaptive neutral (item 5): rejected
The neutral was taken from any steady 0.7 s window within the 25° start limit, checked on every frame.

| result | |
|---|---|
| own 2 (no still start) | 0 -> 5 of 6 |
| own 1 | only 0 -> 2 of 6 (rule needs 4) |
| **new false reps** | head circles 4 rotations, turning round in the chair 3 rotations |
| side bends | neutral taken mid-tilt, so the owner's partials turned into 2 wrong "full" reps each |

Non-neck clips were unchanged. The code was removed.

**This is the main safety finding: the 1.5 s still start is itself what stops wrong movements from ever starting to
count.** It stays.

Remaining gap: once a person has calibrated properly, head circles can still count as turns. The circles in own 5 pass
the picture check because they contain a real turn. Candidate fix: the head drops and rises during a circle (nose height
above the shoulders changes by 0.35-0.43 shoulder widths) but stays level during a real turn or glance (at most 0.22).
It needs a recording of circles after a still start to test fairly.

## Views covered (item 6)
| view | covered by |
|---|---|
| chest-up | own 2, 4, 5-9; Drive rotation 4-9, 11 |
| head-to-knees / hips | own 1, 3, 10; Drive rotation 1-3, 10, side bend 1 |
| front | all owner clips |
| **oblique** | **none of the prescribed movement.** The Drive clips at an angle are other stretches. Needs one recording. |

## Disputed clip (item 7)
Own 10 (owner 6 turns, video 4) is kept apart: never scored, not used to set any threshold. It waits for an independent annotator
with the local tool (`bench/annotation/GUIDE.md`); the video stays on the owner's computer. Its counts are unchanged by A (3 full + 1 partial).

## Regressions (item 8)
- No code outside the two neck rotation and side-bend rules changed (`git diff a28aeaf 2a51b61 -- lib/`). Chin tuck and
  shoulder shrug are untouched.
- All 74 non-neck clips are identical in both modes.
- No Drive recording shows a chin tuck or a shrug. The owner's shrug clip (own 6) counts 0 shrugs before and after.
  This is not a fair shrug test: the shrugs began within a second, so calibration took the raised shoulders as resting.
  **This is a real weakness of the shrug rule** (one of the inactive exercises): a person who shrugs while being calibrated
  gets a wrong neutral. Noted for the inactive-exercise work.

## Next recording (to switch the option on, about 5 minutes)
Seated, front camera, 3 s still at the start of each clip:
1. chest-up, 6 turns;
2. chest-up, 6 side bends;
3. chest-up, 3 head circles after the still start;
4. phone at about 45° to the side (oblique), 6 turns.

## Confirmation recordings and attempt 2 (23 Dec 2026, afternoon)
The owner recorded four clips: chest-up turns, chest-up side bends, head circles after a still start, and oblique turns
(phone to one side and rolled about 30°). They were labelled by eye and the rules were frozen (`CRITERIA.md` addendum)
before any run.

| clip | label | today's app | head-and-shoulders, fix A | head-and-shoulders, A + attempt 2 |
|---|---|---|---|---|
| own 14, chest-up turns | 6 | 0 (never starts) | **6** | **6** |
| own 11, oblique turns | 6 | 0 (never starts) | **6** | **6** |
| own 13, chest-up side bends | 6 | 0 (never starts) | 1 full + 5 partial | 1 full + 5 partial |
| own 12, head circles | 0 | 1 full + 2 partial | **2 full** (fail) | **0** |

**Attempt 2** (the last for approach A): a rotation rep is not confirmed if the head's height above the shoulders swings
by more than 0.33 shoulder widths during it. This is a new optional engine rule (`steady`) for "a quantity that must stay
nearly constant through the rep"; only neck rotation uses it. The cause it targets: a head circle contains a real turn,
so the picture check passes, but the head drops and rises (swing 0.42-0.58), while every real turn and glance stays
level (at most 0.25, on the oblique clip).

| rule | result |
|---|---|
| head circles: no full rep under either rule in either mode | **pass** (rotation 2 -> 0 with the option, 1 -> 0 today; side bend: partials only) |
| chest-up turns: at least 5 of 6 | **pass**, 6 |
| side bends: at least 5 of 6 tilts detected | **pass**, 6 (1 full; the tilts are about 30-35°, at the draft 35° target: see the correction in B) |
| oblique: reported | 6 of 6, no false reps: **oblique view covered** |
| all approach-A rules still hold | **pass**: wrong-movement clips 0, owner clips unchanged, 74 non-neck clips identical in both modes |
| `pnpm check` | **pass**: engine 1231, web 527, API 221 |

0.33 was set on these same clips (between 0.25 and 0.42), so it is development evidence. A new person's recording is the
real check.

### Where the head-and-shoulders option stands
Every frozen rule now passes on the owner's recordings. **It is still off in the app.** Switching it on changes what a
patient is told to do: the on-screen setup and Fola's line say "head to hips in view". Patient guidance and voice changes
need the owner's approval, and any new Fola line has to be recorded and approved. So turning it on is an owner decision,
not done here. Until then, today's app does count chest-up turns, but only when the hips are also in view.
