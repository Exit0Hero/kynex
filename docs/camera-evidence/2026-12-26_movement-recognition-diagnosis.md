# Inaccurate movement recognition: where it comes from (26 Dec 2026)

**Owner's problem 3**, started after problem 2 was closed (owner, 26 Dec: "Yes, move on"). Only existing recordings were
used. No engine change.

## Every recognition error that has a reference count

| Where | Errors | Stage | Already diagnosed in |
|---|---|---|---|
| Labelled library clips (36 clips, 82 reps) | 8 clips miscount: 3 squats with the ankles out of the picture, 1 moving camera, 1 edited teaching clip, 2 first reps begun before tracking, 1 calf-raise clip (side view, held out) | framing / clip editing; not a measurement fault | 2026-12-25 failing-clips doc |
| Owner's shoulder flexion and abduction | 0 of 9 and 0 of 8 full: **every rep found**, all marked partial | **range targets** (arms reached 105–120°, target 150°) | 2026-12-23 own exercises |
| Owner's neck side bends | 0 of 6 full: every tilt found, all partial | **range target** (measured 26–33°, checked on video at about 30–40°; target 35°) | 2026-12-23 neck recordings (correction) |
| Owner's neck rotation | counts once a still start is given | calibration needs 1.5 s still (the screen asks for it) | same |
| Owner's "wrong" lunges | 6 counted (owner: 0) | **no form rule** for foot spacing or a high back knee | 2026-12-23 own exercises |
| Owner's "wrong" calf raises | 2 counted, flagged "knees bent" | form flag by design | same |
| Lunge leg attribution, 8 library clips | consistent on every clip (each one-leg clip on one side, each alternating clip alternating; checked on frames for the one-leg clips) | none found | new, 26 Dec |
| Lunge leg attribution, 24 Dec phone | irregular (for example R, L, R, R, R) | **cannot be judged:** a side view does not show which leg is anatomically left, even on the screen recording | 24 Dec skeleton-stability doc; new frames 26 Dec |

## What this means

- **No measurement fault was found** in any recording that has a reference count:
  - the pose model finds the movements;
  - the angles agree with the picture where they were checked;
  - leg attribution is consistent wherever it can be checked.
- **The owner's "not recognised" moments come from settings:**
  - the shoulder exercises and the neck side bend are found every time, then marked partial (not counted), because
    the draft targets (150° and 35°) are beyond what the owner reached;
  - this is the physio's range level (`rangeLevel`, per plan item, FIX-10), which already exists. It is a clinical
    decision, not a camera fix, and no threshold was changed here.
- **"Wrong" lunges counted as right** need the physio's definition of acceptable foot spacing and back-knee depth before
  a form rule can exist. No threshold was invented.

## What would let this move

1. **The physio, not a recording.** For shoulder flexion, shoulder abduction and the neck side bend, should the owner's
   range (shoulders about 110–120°, neck tilt about 30–35°) count as a full rep? This is the existing per-patient range
   level, or new default targets.
2. **The physio's lunge form limits** (foot spacing, back-knee height), for a "wrong lunge" flag.
3. **Leg attribution:** only checkable with a recording where the leg is known. For example, lunges filmed from the
   front as well as the side, or the owner saying "left" or "right" at each lunge. Not requested now, because no
   evidence shows it is wrong.
