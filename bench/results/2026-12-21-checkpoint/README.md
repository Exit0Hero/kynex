# Checkpoint 21 Dec 2026 (evening): real-video accuracy on the patient path

All numbers: RECORDED VIDEO tier, Drive recordings (stock and instructional clips, not patients), MediaPipe Full at
15 fps, desktop CPU, replayed through the **patient pipeline** (SubjectContinuity -> PoseIntegrity -> PoseSmoother ->
ExerciseTracker with placement, framing and peak refinement). Labels: counts by Claude from 2 fps frame strips (and,
for calf raises and lunges, a pixel optical-flow trace; no pose model), recorded in the dataset's `labels.tsv`.
Counts only: there are no per-rep time labels, so event-matched precision/recall cannot be computed; the
"count recall/precision" below is sum(min(count, label)) / labels or / counts.

## Bench defects found and fixed first (they changed earlier numbers)

1. **Shared landmarker in extraction** (`extract-batch.mjs`): one VIDEO-mode landmarker for a whole batch started each
   video from the previous video's region. In `lunges (1)` the hips stayed outside the picture for 11 s. 51 clips
   extracted that way on 20 Dec were re-extracted with a fresh landmarker per video. Effect on the same engine:
   lunges (1) 1 -> 3 of 3, lunges (12) 2 -> 4/4, lunges (8) 1 -> 4/4, squat (4) 1 -> 2/2, squat (8) 5 -> 6/6.
   **Earlier real-video numbers in this PR (fast reps, side-view squat, RTMW3D comparison) were measured on the stale
   extraction.** Re-measured below.
2. **The bench skipped two patient stages**: PoseIntegrity and SubjectContinuity are on for every patient
   (`EXPERIMENTAL_SWITCHES`) but `eval-videos.ts` did not run them. Both now run by default.

## Results (fresh extraction, patient path)

| split | clips | exact | abs count error | labelled | counted | count recall | count precision |
|---|---|---|---|---|---|---|---|
| before this PR's side-view squat + lunge work (cd33806) dev | 10 | 5 | 14 | 34 | 20 | 59% | 100% |
| **after (d24c2af) dev** | 10 | 7 | 6 | 34 | 28 | 82% | 100% |
| validation | 5 | 5 | 0 | 13 | 13 | 100% | 100% |
| held-out (8 clips, never tuned on) | 8 | 5 | 14 | 35 | 21 | 60% | 100% |
| negatives (13 clips with no countable calf raise) | 13 | 12 | 1 | 0 | 1 | – | 1 false rep |

Held-out and validation are identical before and after. Tables: `counts-before-cd33806.md`, `counts-after.md`.

### Every remaining miss, by root cause

| clip | split | label -> counted | root cause | status |
|---|---|---|---|---|
| calf raises (11) | held-out | 6 -> 0 | protocol: raising from the first frame, never stands still, so no start level (correct refusal) | needs fresh clips |
| squat (10) | held-out | 4 -> 0 | framing: moving camera crops the feet throughout (correct refusal) | – |
| lunges (5) | held-out | 5 -> 1 | framing: person fills the frame and leaves it at the top; front-oblique view of a side-view exercise | – |
| shoulder flexion (1) | dev | 3 -> 0 | orientation: raises filmed from the front; the exercise is side-view by design | **owner decision** |
| lunges (7) | dev | 4 -> 2 | orientation classification: depth-based turn swings 23-43 deg with the pose at a steady ~50 deg camera angle | open (attempt below rejected) |
| squat (7) | dev | 6 -> 5 | timing: fastest rep | open |
| calf raises (12) | negative | 0 -> 1 | movement confusion: a lunge onto a balance ball inside a montage | open |

## Changes in this checkpoint

- **Calf raise start level** (7f14f21): the stillness check compared an image coordinate with a 3 cm tolerance, so a
  start level taken mid-raise was accepted. Fixed (`baselineDelta`). Unit test fails before. Real video: no labelled
  change (the only full-body calf-raise clip never stands still).
- **Forward lunge learns its top position** (d24c2af, restAdapt 20 like the squat): split-stance lunges never read
  straighter than ~152 deg. lunges (7) 0 -> 2/4; unlabelled lunges (13) 11 -> 13 (about 13). Synthetic and replay
  counts identical.

## Tried and rejected (evidence, not opinion)

- **Joint-jump guard in the patient path.** Flags 14% of frames on real video. Only 11% of the frame-to-frame jumps it
  reacts to are out-and-back spikes; the rest are sustained (fast real movement or persistent errors). With it:
  held-out exact 5 -> 4 (squat (3), two people squatting fast, 6 -> 3), |error| 14 -> 17; one negative false rep
  removed. Shortening its hold to 100 ms still loses reps. Stays off (`counts-with-jump-guard.md`).
- **Side-view gate using the picture's shoulder-width cue as well as depth.** Fixed lunges (7) and lunges (5), but the
  cue is person-dependent (facing ratio 0.6-0.7, not the assumed 0.8) and raised arms narrow the shoulders: on the
  committed replays a front-view squat recording started counting chin tucks (0 -> 4) and calf raises. Reverted.
- **Counting calf raises from any view.** No positive real evidence; a new false rep on a montage. Reverted.
- **Requiring a seen rest before the first rep.** Lost real first reps in clips that start moving at once
  (held-out squat (3) 6 -> 5). Reverted.

## Two-person detection and subject continuity (patient default numPoses 2)

The 25 labelled clips (calf-raise negatives except 3 left out) re-extracted with numPoses 2 and replayed with the
patient's SubjectContinuity (`counts-two-person-detection.md`). Same as numPoses 1 except:
- held-out squat (3), two people squatting side by side: 6 -> 3. The model returns one person on some frames and the
  other on others; each switch fails the continuity gate and the lock waits ~1 s before resuming (32% of frames
  withheld). This is the designed refusal to follow a different person, and it costs reps when two people move together.
- held-out squat (2), a second person walks in: 2/2, 1% withheld (subject kept).
- negative calf raises (12): the false rep disappears (the montage's other people are withheld).
- dev lunges (7): 2 -> 0 (numPoses 2 gives slightly different landmarks; the clip sits on the orientation-gate edge).
No subject switches were counted as reps in any clip.

## Skeleton stability (separate from counting and latency)

`skeleton-stability.md`: drawn skeleton (DisplaySmoother) vs raw landmarks on 65 clips. Median jitter 0.0141 -> 0.0086
torso lengths per frame; smoothing delay below one frame at 15 fps (the tool's resolution). Capture-to-render latency
was not re-measured here (needs the live app; last measurement `bench/results/2026-12-10-live`).

## Patient-faithful benchmark: start foot-room check added (21 Dec, late)

`eval-videos.ts` now builds the tracker exactly as `ExerciseRun.tsx` does, including `startFootRoom` (ankles must be
above 0.90 of the image height before the first placement). Earlier held-out numbers omitted this and were optimistic.
`counts-patient-faithful.md` is the regenerated result (fresh extraction, numPoses 1). Dev 7/10, validation 5/5,
negatives 13/13 (the calf-raise false rep is removed by a 10 cm heel-rise cap), held-out 3/8.

Held-out sessions, counting errors reported separately from correct refusals:

| clip | label | counted | class | evidence |
|---|---|---|---|---|
| squat (2), (3), (11) | 2, 6, 4 | 2, 6, 4 | exact | |
| calf raises (11) | 6 | 0 | correct refusal (protocol) | person never stands still; no baseline |
| squat (10) | 4 | 0 | correct refusal (framing) | feet cropped, required joints 0 %, 3 framing events, 20 % withheld |
| squat (12) | 3 | 0 | refusal by foot-room check, borderline | ankles at y 0.92 (presence >= 0.98 throughout), toes at 0.96-0.98 |
| squat (13) | 5 | 0 | refusal by foot-room check, borderline | ankles at y 0.93 (presence >= 0.97), toes at 0.98-0.99 |
| lunges (5) | 5 | 1 | counting error | person fills the frame, leaves it, front-oblique |

So 3 of 8 exact, 3 refused with repositioning guidance (framing event shown), 1 counting error, and 1 borderline pair
that the owner should rule on. Count precision on counted reps stays 100 %. Count recall on held-out is 37 %, of which
the refusals are 17 of the 22 missing reps.

Foot-room sweep (`counts-foot-room-0.95-sweep.md`, evaluation only; the app default is unchanged at 0.90):
at 0.93 and 0.95 squats (12) and (13) are counted exactly, held-out becomes 5/8 (count recall 60 %), and dev,
validation and negatives are unchanged. The owner's own 12 Dec phone baseline puts low ankle presence at 0.1-0.6 % of
frames for y 0.85-0.95, which supports a start limit nearer 0.95 than 0.90. This is a physical-safety threshold the
owner approved, so it is NOT changed here; recommended for the owner's decision, with fresh recordings with feet at
0.90-0.95 to confirm.

## Dataset limits that block validation

- Calf raises: 1 of 14 Drive clips shows a full body (the rest are feet, calves or other exercises).
- Neck rotation / side bend: mostly head-and-shoulders framing or hand-assisted stretches; the app asks for shoulders
  and hips in view, so these are outside the protocol. Chin tucks: no clips.
- Shoulder abduction (4)-(6) and lunges (6) are rendered 3D animations; squat (8) and (9) are the same footage.
- Fresh validation clips needed: calf raises, chin tucks, neck rotation, lunges, filmed as the app instructs.
