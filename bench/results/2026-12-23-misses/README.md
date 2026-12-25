# Remaining counting misses and refusals (23 Dec 2026)

Evidence tier: RECORDED VIDEO (95 Drive clips, GPU delegate Full landmarks, patient path). Tools:
`bench/camera/refusal-audit.ts` (where the engine stopped on each clip; uses no labels), `subject-why.ts` (why subject
selection withheld frames), `trace-clip.ts`. No engine or threshold change came out of this; nothing was tuned on
held-out clips.

## Labelled misses (GPU Full baseline: 28/36 exact, |error| 24)

| clip | split | count / label | cause | action |
|---|---|---|---|---|
| shoulder flexion (1) | dev | 0 / 3 | instructional edit: the camera cuts between front, side and oblique views during the reps; the view gate refuses the wrong views (view off 1.7-7.3 s, 8.7-9.7 s, 15.5-25.2 s) | none: correct refusal for a recording off protocol |
| squat (7) | dev | 5 / 6 | first squat starts at 0.8 s, before placement completes at 1.0 s (22 Dec) | none: a patient is asked to stand still first |
| lunges (7) | dev | 5 / 4 | clip opens mid-lunge; the opening partial cycle is counted (pre-existing first-rep behaviour) | none yet: changing first-rep handling needs event annotations to check it does not lose real first reps |
| squat (3) | held-out | 5 / 6 | not diagnosed (held-out) | report only |
| squat (10), (12), (13) | held-out | 0 / 4, 3, 5 | never placed. Subject selection delivers the person (squat 12, 13: every frame); placement never completes. Feet sit at 0.91-0.95 of the picture height (squat 10: the feet are below the picture) | report only; related to the owner's 0.90 start foot room decision, which is not changed |
| calf raises (11) | held-out | 0 / 6 | placement completes only with a lower foot-room setting, and even then no reps | report only |

## Refusal audit, all 95 clips (`refusal-audit.md`)

Main blocker (at least a quarter of the clip) by exercise: placement never completed on 26 clips, the view gate on 8,
visibility on 3, subject selection on 3. On the rest nothing blocks for long.

The 26 never-placed clips split into:
- **Upper-body framing without the hips** (neck rotation 7, neck side bend 4, some elbow flexion): subject selection
  needs one shoulder and the hip on the same side to anchor the person (`subject-continuity.ts` describe()), and the
  app's own camera guidance for upper-body exercises is "head to hips in view" (`placement.ts`). These recordings are
  cropped at the chest, so the refusal is consistent with the protocol. Not a defect; a patient following the
  on-screen guidance shows the hips. **Open question for the owner, not changed:** should neck exercises accept a
  head-and-shoulders view? That would need a different anchor for the subject and new evidence.
- **Intentional negatives** (5 calf-raise negatives): correct.
- **Held-out squats 10, 12, 13**: placement, see above.

## What would move the numbers next

All remaining dev and val misses are protocol artefacts or owner decisions. Better counting evidence needs
time-stamped, human annotations (`../../annotation/`, 23 Dec) on more clips. 28 recordings have no label at all.
Claude has already seen the engine's counts for them, so labels made by Claude now would not be independent.
