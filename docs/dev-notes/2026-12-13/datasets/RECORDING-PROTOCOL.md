# Kynex labelled exercise-video dataset — recording protocol v1 (12 Dec 2026)

Purpose: our own commercially usable, independently labelled videos for the offline pipeline (tools/pipeline.mjs).
Start small (phase 1), check quality, then expand. All files stay on D:/dev/kynex-datasets. Adults who have given written
consent for internal development use only; no patients, no children, no third parties in frame.

## Equipment and setup
- Recording phone (the app's camera view): iQOO Neo 9 rear camera, 1280x960 (4:3) or 1920x1080, 30 fps, on a tripod at
  hip height, 2.5-3 m away, unless the variation says otherwise.
- Reference phone (independent truth): a second phone filming from 90 deg to the first, so depth and angles can be judged.
- Clap once at the start of each clip with both phones running (sync mark). Say the clip ID aloud.
- Plain background, good light, fitted clothing; note clothing and footwear in the log.

## Labels (made by a person from the REFERENCE video, never from the app or the pose model)
For every clip, one row per repetition in labels.csv:
clip_id, exercise, rep_no, kind (full | partial | hold | not-a-rep), side (left|right|none), start_s, peak_s, end_s, hold_s, note
- Times in seconds from the clap. "full" = reaches the prescribed position; "partial" = deliberately short.
- Elbow flexion and other angle exercises: measure the peak angle on 3 reps per clip from the reference video (or a
  goniometer photo) and add it to the note.
- A second person labels 20 % of clips independently; disagreements are resolved and logged.

## Variations per exercise (phase 1 = rows A-D for the 10 priority exercises)
| Code | Variation | Content |
|---|---|---|
| A | Correct | 10 full reps (holds: one full-length hold), prescribed view and position |
| B | Partial | 5 full + 5 deliberately partial (about half range), mixed order, labelled one by one |
| C | Prolonged hold | 3 reps with a 5-8 s pause at the top or bottom |
| D | Viewpoint | 5 full reps with the camera turned 30-45 deg off the prescribed view |
| E | Repositioning | 3 reps, step out of frame and back (or move the phone), 3 more reps |
| F | Negative | 30 s of non-exercise: walking, stepping in place, adjusting clothing, sitting down, a second person passing |
| G | Distance | 5 reps close (head-and-shoulders or feet near the bottom edge) and 5 at 3.5 m |

## Exercises (25), prescribed view / position
| Priority | Exercise | View | Position | Note |
|---|---|---|---|---|
| 1 | squat | front | standing | |
| 1 | forward-lunge | side | standing | both legs |
| 1 | calf-raise | side | standing | label heel-lift peaks; supported and unsupported |
| 1 | single-leg-stance | front | standing | timed hold, both legs |
| 1 | glute-bridge | side | supine | label hold_s at the top (rule: 1.5 s) |
| 1 | elbow-flexion | front | standing | reference phone side-on; peak angles |
| 1 | neck-side-bend | front | seated | variation G mandatory |
| 1 | chin-tuck | side | seated | variation G mandatory |
| 1 | neck-rotation | front | seated | |
| 1 | shoulder-flexion | side | standing | |
| 2 | shoulder-abduction | front | standing | |
| 2 | shoulder-shrug | front | standing | |
| 2 | forward-bend | side | standing | |
| 2 | side-bend | front | standing | |
| 2 | trunk-rotation | front | standing | |
| 2 | back-extension | side | standing | |
| 2 | sit-to-stand | side | seated | |
| 2 | hip-abduction | front | standing | |
| 2 | marching | front | standing | |
| 2 | hip-extension | side | standing | |
| 2 | hamstring-curl | side | standing | |
| 2 | seated-knee-extension | side | seated | |
| 2 | straight-leg-raise | side | supine | |
| 2 | bird-dog | side | quadruped | |
| 2 | plank | side | prone | timed hold |

## Phases
- Phase 1 (pilot): 10 priority exercises x variations A-D, 1-2 people: about 40 clips, under 2 GB. Check labels, sync and
  pipeline output before continuing.
- Phase 2: all 25 x A-G, 3-5 people with different body types, clothing and footwear.
- Split: assign whole PEOPLE (not clips) to dev or heldout; at least 1 person in heldout from phase 2. Never tune on heldout.

## File naming and manifest
raw/<split>/<person>-<exercise>-<variation>-<take>.mp4 (person = P01, P02...; no names). Add each clip to manifest.json with
dataset "kynex-own", exercise, split, source.path and labels {"reps": <full count>, "file": "labels.csv"}.
Register "kynex-own" in registry.json (licence: own recordings, consent on file, commercialUse true) before the first run.
