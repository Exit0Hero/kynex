# Neck head-and-shoulders candidate: false-rep fixes, frozen criteria (23 Dec 2026, before any fix result)

Owner instruction (23 Dec): keep the head-and-shoulders neck candidate; find the cause of every false rep; separate a
real neck turn from trunk turning, head tilt and tracking noise; evaluate Face Landmarker; define a rep; evaluate
adaptive neutral calibration; test chest-up, head-to-knees, front and oblique views; keep the disputed clip apart; check
for regressions. At most two attempts per approach.

## Causes found (diagnosis, before any fix; `bench/camera/neck-why.ts`, head-and-shoulders mode)

| false rep | what the measurements show | cause |
|---|---|---|
| rotation (1), head circles: 1 | 3D ear turn -48°, but in the picture the nose stays between the ears (largest offset 0.87 half-ear-spans); head tilt swings 40° in the same rep | the pose model's 3D ear depth reads a head roll as a turn |
| rotation (9), acted pain: 1 | 3D ear turn -35°; in the picture the nose barely moves (0.48), ear spacing unchanged | same: 3D depth artefact, no turn in the picture |
| side bend (3), lying on the side: 1 | shoulder line 19-35° from level throughout; a hand at the head (0.28 shoulder widths) | not upright: the start check (nose above the shoulders within 50°) lets a lying person through |
| side bend (4), isometric: 1 (+3 partial) | a hand on the head (0.13-0.16 shoulder widths) at every rep | the hand holds the head; tilt is the push, not the exercise |
| own (7), turning round in the chair, side bend: 1 (also today) | shoulder width in the picture falls to 2-7 % of normal; 3D trunk turn about 100° | the whole body turned (back to the camera reads as "facing", so the turned-away check never fires) |
| own (8), glancing around, rotation: 3 (also today) | real head turns: nose offset 1.6-2.7, ear spacing shrinks, no tilt, trunk still | **not an error**: these are real neck rotations, 39-46°. No measurement can tell a glance from a turn |
| side bend (1), towel stretch: 3 against label 1 (also today) | three tilts of 29-33° with hands raised (0.9-1.8 shoulder widths) | label doubt: the clip may show three tilts; unchanged from today, reported only |

For comparison, the owner's real turns (own 9, 10): nose offset 2.7-5.7, ear spacing falls to about a third, head tilt
within 16°, hands at least 1.46 shoulder widths away.

## Rep definition used (item 4)
One rep = from neutral (the head facing forward, as captured at calibration while still and facing the phone), a turn
(rotation) or ear-to-shoulder tilt (side bend) to one side, reaching the target (full) or the partial level, then back
into the rest zone. Left and right are separate reps, named by the person's own left and right. It must be the head
moving on its own: trunk facing the camera and upright, no hand holding the head. A real head turn counts even if it
was a glance: the same movement.

## Reference
- Drive: the 16 neck clips with the frozen labels of `../2026-12-23-neck-head-framing/labels.tsv`. These are unchanged,
  including side bend (5), a hand-assisted side bend labelled 1.
- Owner: clips 1-9 with `../2026-12-23-neck-own-recordings/labels.tsv`. Clips 5-8 are run under both rules (wrong
  movements). Own (8) glancing is reported apart, not scored as an error (see above).
- **Own (10) is disputed** (owner 6, video 4). It is reported separately and never scored, until it is independently
  annotated.

## Approach A: cross-check the pose model with its own picture (one change per exercise definition)
Uses the existing "corroboration" step: a rep whose independent check disagrees is never counted (recorded as
uncertain, never "do it again"). The reference is the resting shoulder width in the picture.
- **Neck rotation, "head turn seen in the picture":** at the top of the turn, the nose must sit at least **1.25
  half-ear-spans** from the midpoint between the ears. This counts only while the trunk faces the camera (shoulder width
  at least 0.6 of resting) and no hand is within 0.6 shoulder widths of the nose; otherwise the check fails.
- **Neck side bend, "head tilting on its own":** at the top of the tilt, the trunk faces the camera (as above), the
  shoulder line is within 20° of level, and no hand is within 0.6 shoulder widths of the nose.
- The 1.25 lies between the largest false value (0.87) and the smallest real value (1.58, a glance) seen in these same
  clips. **It was set on development data; a fresh recording is needed to confirm it.**

## Approach B: Face Landmarker head angle as the check (different source, same place)
Face Landmarker's head rotation matrix (yaw, pitch, roll) replaces the picture cross-check for rotation. At the top of
the turn, the face yaw must reach at least half the rotation target (25°) in the same direction. The trunk and hand
conditions are as in A. For side bend, face roll must reach half the target (17.5°).
- Extra rule for B: a face must be found on at least 95 % of frames of the clips where the person faces the camera.
- B is offline only. It cannot reach the app without a phone timing (pose alone already takes 54 ms a frame on the
  owner's phone; quoted, not re-measured).

## Approach C: adaptive neutral (calibration that does not need a 1.5 s still start)
Separate item, frozen now, attempted only after A or B.
- The baseline limit (start facing the phone within 25°) and the steadiness check stay.
- Pass: own (1) and (2) each reach at least 4 of their 6 turns in head-and-shoulders mode; no new false rep on any clip
  labelled 0; every non-neck clip unchanged.

## Pass for A and B (all needed to integrate)
1. False full reps on the clips labelled 0 (Drive 14, own 5-7 under both rules; own 8 excluded) fall from today's
   head-and-shoulders total to at most 1.
2. Real reps kept: full reps on own 1-4 and 9 in head-and-shoulders mode not fewer than before (0, 0, 0, 0, 5).
   The partials on own 3 and 4 still appear.
3. Every non-neck clip (74; this includes the shoulder and chin-tuck rules, which are not changed): identical counts
   and placement in both modes.
4. Neck clips in today's torso mode: no new false rep, no lost real rep.
5. `pnpm check` passes, with new unit tests for each check (a pure turn passes; a 3D-only turn, a hand on the head and a
   turned trunk fail).

The head-and-shoulders option is switched on in the app only if A or B passes AND a fresh owner recording confirms
it (one new chest-up rotation clip and one side-bend clip, plus glancing). Until then it stays off.

## Addendum, frozen before the confirmation clips were run (23 Dec 2026, after labelling them by eye)
Owner's confirmation recordings: own 11 (oblique turns), 12 (head circles), 13 (chest-up side bends), 14 (chest-up turns).
Labels in `../2026-12-23-neck-own-recordings/labels.tsv`, made from frame strips before any engine output.
Engine as committed (`2a51b61`, approach A). The head-and-shoulders option is recommended for the app only if all pass:
1. own 14 (chest-up turns), head-and-shoulders mode: at least 5 of 6 full turns.
2. own 12 (head circles): no full rep under either rule in either mode.
3. own 13 (chest-up side bends), head-and-shoulders mode: at least 5 of the 6 tilts detected (full or partial). Full
   counts are not expected while the pose model under-reads large tilts (see README, B).
4. own 11 (oblique turns): reported only. With the phone rolled 30 deg the shoulder line is slanted, which no rule here was
   built for. If it counts at least 5 of 6 in head-and-shoulders mode with no false reps, the oblique view is covered.

## Result of the confirmation clips, and attempt 2 of approach A (frozen before attempt 2 was run)
With `2a51b61`: own 14 (chest-up turns) 6/6, own 11 (oblique) 6/6, own 13 (side bends) 6/6 detected (1 full, 5 partial),
all in head-and-shoulders mode; today's mode counts 0 on all three (never placed or calibrated).
**Rule 2 fails: own 12 (head circles) counts 2 full turns in head-and-shoulders mode, 1 full (+2 partial) today.**
Cause: the circles contain a real turn, so the picture check passes. But the nose's height above the shoulders swings
0.42-0.45 shoulder widths within the counted "turn" (from rep start to end), against at most 0.25 in every real turn or
glance (own 8, 9, 10, 11, 14) and 0.58 in Drive rotation (1)'s circles.

**Attempt 2 (the last for approach A):** a rotation rep is not confirmed when the nose's height above the shoulder
midpoint, in shoulder widths, varies by more than **0.33** between the rep's start and end (a "head level during the
turn" check over the whole rep, new optional rule in the engine). 0.33 lies between 0.25 and 0.42 on these same
clips: development data.

Pass (all): own 12: no full rotation in either mode; own 11 and 14 still 6/6 and own 9 still 5 (head-and-shoulders);
every rule of approach A above still holds (wrong-movement clips 0 false, 74 non-neck identical in both modes, today's
mode loses no real rep); `pnpm check` with a unit test.
