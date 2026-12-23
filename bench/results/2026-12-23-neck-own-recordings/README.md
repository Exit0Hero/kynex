# Neck exercises on the owner's own recordings (23 Dec 2026)

Evidence tier: RECORDED VIDEO. Eight phone clips recorded by the owner on 23 Dec: front camera, seated, sent through
WhatsApp (576x1024, 30 fps). The videos and landmarks stay on the owner's computer, outside Git. Landmarks: GPU Full,
same settings as the Drive set. Reference: `labels.tsv`, Claude's labels made from frame strips before any engine
output (development reference, not human annotation; the owner's own counts replace them when given).

The clips:
- rotation, head to hips;
- rotation, chest up;
- side bend, head to hips;
- side bend, chest up;
- head circles;
- shoulder shrugs;
- turning the whole body round in the chair;
- about a minute of sitting and glancing around.

## Result

| clip | label | today | head-and-shoulders option |
|---|---|---|---|
| 1 rotation, head to hips | 6 | placed; **0** (calibration never finished) | same |
| 2 rotation, chest up | 6 | **not placed**; 0 | placed; **0** (calibration never finished) |
| 3 side bend, head to hips | 6 | 0 full, 2 partial (peak 28°) | same |
| 4 side bend, chest up | 6 | 0 full, 5 partial (peaks 21-25°) | same |
| 5 head circles | 0 | 0 (both rules) | same |
| 6 shoulder shrugs | 0 | 0 (both rules) | same |
| 7 turning round in the chair | 0 | rotation 0; side bend **1** | rotation 0; side bend **1** |
| 8 sitting, glancing around | 0 | rotation **3** (+4 partial); side bend 0 | same |

## What this shows
1. **Framing was not the main problem.** Today's app already placed 7 of the 8 clips. The option only changed clip 2,
   and it then still counted nothing.
2. **Calibration needs a still start.** Both rotation rules wait for 1.5 s of facing the phone ("Look straight ahead and
   hold still for a moment", step 1 of the exercise). In clips 1 and 2 the turns start within a second and never pause,
   so calibration retried every 1.5 s and no rep could count. In the app the screen asks for this pause. A clip that
   starts with 3 s of stillness is needed to test counting.
3. **The measured range is below the draft targets.**
   - Side bend: every tilt in clip 4 was detected, but measured at 21-28°, against a draft target of 35°. So all were
     counted as partial.
   - Rotation: turns measured at about 40-50° (largest 60° in clip 2), against a draft target of 50°.

   On the frames the movements look full. Either the head-point measurement underestimates large head movements, or
   the targets are too strict. These recordings cannot tell which, because there is no reference angle. The 22 Dec
   phone test saw the same thing (best rotation 51°).
4. **False counts.**
   - Glancing around for a minute counted 3 rotations. Large real head turns: not the exercise, but the same movement.
   - Turning round in the chair counted 1 side bend.

## Decision
- No engine, threshold or app change. The head-and-shoulders option stays off.
- The targets are draft numbers meant for the physio to set. Changing them needs a reference angle (goniometer, or a
  physio's reading on the same recording), not these clips alone.

## Next evidence needed
- The two rotation clips again, each starting with 3 seconds still and facing the phone.
- The owner's own count for each clip.
- For the targets, a physio's view of how far these turns and tilts went: a goniometer reading, or a judgement from the
  same videos.
