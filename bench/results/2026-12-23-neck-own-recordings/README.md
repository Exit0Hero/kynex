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

## Re-recorded rotation clips (clips 9 and 10, same day)
Both start with about 3.5 s sitting still and facing the phone, as asked. Labels were made before any engine output.

| clip | label | today | head-and-shoulders option |
|---|---|---|---|
| 9 rotation, chest and lap (hips at the frame edge) | 6 | **2** full: the app kept losing its place on the person (hips leave the frame), so calibration restarted 4 times | **5** full (peaks 57-64°); the 6th turn came as the person moved out of position at the end |
| 10 rotation, head to knees | 6 (uncertain: 4 clear excursions seen) | 3 full + 1 partial (peaks 42-50°) | same |

What this adds:
1. **With a still start, rotation counts.** Calibration finished in both clips and every detected turn was a real one.
2. **The first real benefit of the head-and-shoulders option on the prescribed movement**: on a chest-up framing, 5 of 6
   turns instead of 2. This is one clip from one person.
3. **Clip 10** found 4 turns. Either 2 turns were missed or only 4 were done. The owner's count decides.

The decision stands: the option stays off. It still gave false counts on the Drive clips (head circles, lying, holds:
rules 2 and 3 in `../2026-12-23-neck-head-framing/`). Glancing around counts the same with or without it (clip 8).
Making it the default needs those false counts fixed first, then a check on more people.

**Owner's count for clip 10: 6 turns.** That disagrees with the clip itself. The measured turn angle shows exactly four
movements away from centre: left 3.7-10.5 s, right 13.6-19.5 s, left 21.3-27.3 s, right 29.3-35.7 s. Between them the
angle stays within 6° of centre (still), and from 36 s to the end (getting up at about 38-40 s) it stays still. The
frame strips also showed four. So the app most likely did not miss two turns. The owner may remember the intended
count, or count each "out and back" differently. Until a frame-by-frame annotation is done with the annotation tool,
this clip is recorded as **disputed (owner 6, video 4)**. It is not used as a miss.
