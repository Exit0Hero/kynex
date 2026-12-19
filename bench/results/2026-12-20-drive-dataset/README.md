# Owner's Google Drive recordings: inventory, independent labels, baseline evaluation (20 Dec 2026)

**Evidence: RECORDED VIDEO.** Engine as on the branch after `03e0700` (patient defaults: PoseSmoother keeping raw
landmarks, ExerciseTracker with placement, framing and rep peak refinement). Pose model: MediaPipe Pose Landmarker
**Full**, byte-identical to the file the app pins (sha256 `5134a3aa…9011b1`, 9,398,198 B), CPU, VIDEO mode, 15 fps,
numPoses 1, headless Chrome with software GL. No recording, frame or landmark file is in git.

## Source and transfer

Drive folder "exercise recordings" > "Exercise recordings" (owner's account), read through the Google Drive connector:
98 items, about 2.08 GB: 79 MP4 (3 of them unfinished `.crdownload` downloads), 16 WebM, 1 more `.crdownload`, 1 saved
web page, 1 folder of web-page assets. Nine named categories (bicep curls, glute bridges, neck rotation, neck lateral
flexion, shoulder abduction, shoulder flexion, squat, calf raises, lunges) plus 4 iStock previews.

The connector downloads files up to 10 MB: **50 videos (108 MB) are evaluated here; 42 larger videos (1.65 GB) are
not yet transferred** (largest: calf raises 13/14, Glute Bridges 8, Squat 13). They need either the read-only rclone
remote already set up in the Codespace (`kxdrive:`, waiting for the owner's token) or another transfer.

SHA-256 of the 50: no duplicates among them, none equal to a repository demo video.

## What the recordings are (from frame sheets of every file)

Not patient recordings. They are web clips: Physitrack exercise demonstrations (several camera angles and close-ups per
clip, logo end cards), physiotherapy channel videos (title cards, talking, captions, an on-screen hold counter), stock
footage previews with watermarks (iStock, Shutterstock; often partial bodies, moving or hand-held cameras, sunlight),
and four **3D anatomy renders that are not people** (Shoulder Abduction 4-6, lunges 6). `calf raises (8)` shows a
standing quad stretch, not a calf raise. Third-party content: used here for internal evaluation only, not redistributed.

Useful for: robustness (cuts, close-ups, partial bodies, renders, title cards), and counting on the clips that have one
fixed camera and a whole person. Not useful as clinical ground truth (demonstrators, edited footage).

## Independent labels (`labels.tsv`)

11 fixed-camera clips, 32 repetitions, counted by Claude from 2-3 fps frame strips **before** looking at any engine output
for these files. A rep = from the start position through the movement and back, fully inside the clip. One clip is
marked approximate (+-1). Splits (`map.tsv`) were assigned by order within each category (dev / val / test) before
labelling. These labels are a development reference, not physiotherapist annotation.

## Baseline results (`eval-baseline.md`)

| | Value |
|---|---|
| Labelled clips counted exactly (full reps) | 6 of 11 |
| Total absolute count error | 19 over 32 labelled reps |
| Clips counted above their label (false reps) | 0 |

Misses, with cause from the tracker trace:
- `Squat (7)`: 0 of 6. Brisk squats leave rest and return in about 0.73 s; every rep closed as "movement too quick to be
  a rep" (squat `minRepMs` 900 ms, timed only between the start and return levels). Fix attempts:
  `docs/camera-evidence/2026-12-20_rep-duration-criteria.md` (0 -> 5 of 6, error 19 -> 12, but 2 synthetic duplicate
  partials; reverted, owner decision).
- `Squat (8)` 0 of 5 and `Squat (1)` 0 of 1: side view for a front-view exercise (required joints visible 18%), and a
  clip that starts at the bottom.
- `lunges (7)` 0 of 4 and `lunges (8)` 1 of 4: a person was found in only 27% and 56% of frames.

Other observations: the pose model returned a body on the shoulder-abduction 3D renders in 93-100% of frames and on the lunge render in 25% (nothing counted); glute
bridge heel-lift corrections 6 and 2 on two long PT videos; shoulder abduction elbow-bent 6 on a seated dumbbell clip
(unverified).

## Reproduce

Videos in `/home/claude/kynex-datasets/drive/` (agent workspace) or any folder; `list.tsv` = id and path.
`LIST=list.tsv OUT=<dir> FPS=15 NUM_POSES=1 PLAYWRIGHT_DIR=<playwright-core> CHROME=<chrome> CHROME_ARGS="--use-angle=swiftshader --enable-unsafe-swiftshader" node bench/camera/extract-batch.mjs`
then `node bench/camera/eval-videos.ts <dir> bench/results/2026-12-20-drive-dataset/map.tsv out.md bench/results/2026-12-20-drive-dataset/labels.tsv`.

## MediaPipe Pose variants on the 11 labelled clips (same engine and settings)

Lite and Heavy files are byte-identical to Google's published models (sha256 `59929e1d…` lite, `64437af8…` heavy;
obtained from the npm package `@yosefsabag/mediapipe-pose` 0.5.3, whose Full file matches the app's pin). Timing is this
agent's 2-vCPU sandbox, CPU WASM, so compare within the table only.

| Model | Exact clips | Total \|count error\| | detectForVideo median (ms) | Notes |
|---|---|---|---|---|
| Lite | 3 / 11 | 22 | 23-40 | finds the person in 95-100% of frames of the lunge clips where Full finds 27-56%, but loses shoulder flexion and squat 4 |
| **Full (shipped)** | **6 / 11** | **19** | 27-53 | |
| Heavy | 3 / 11 | 25 | 138-296 | visibility scores differ: required joints "unseen" on glute bridges and side-view squats; 3-6x slower |

Neither variant is a drop-in improvement with the engine's current visibility thresholds (tuned on Full). Lite's
person detection on the lunge clips is worth a targeted look (cross-model re-detection when Full loses the person).
