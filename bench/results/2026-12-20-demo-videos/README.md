# Recorded-video evaluation: the repository's exercise demonstration videos (20 Dec 2026)

**Evidence: RECORDED VIDEO, no ground truth.** Run in the owner Codespace (`codespaces-f9ef7e`, 2 vCPU, 7 GB) with the
model the app ships: MediaPipe Pose Landmarker **Full** (`pose_landmarker_full.task`, 9,398,198 B), its WASM runtime,
CPU delegate, headless Chromium 1148, VIDEO mode, 15 fps, numPoses 1 (as `extract.mjs`). Landmarks are kept outside git
(`/workspaces/kynex-datasets/derived/`). Replay: `eval-videos.ts`, the patient defaults (PoseSmoother keeping raw
landmarks, ExerciseTracker with placement, framing and rep peak refinement).

**Dataset.** `artifacts/web/public/exercise-videos/`: 25 videos x 2 voice-overs (EN, `-hi`), 1280x720, 24 fps, about
43 s (shrug and calf raise shorter). The two voice-over files of one exercise differ in hash (audio); only the EN file
was used. These are AI-made demonstration drafts with a demonstrator, not patients; the physio found form faults
(CLAUDE.md). They are **not ground truth**: no repetition labels, no reference angles. Columns `label` and `count err`
are empty until independent labels exist (`eval-videos.ts` takes a labels.tsv).

## Findings

1. **Inference cost of two-person detection, measured (clean A/B, same 2 videos x 450 frames each):**
   detectForVideo median 61.0 / 60.2 ms with numPoses 1, 83.3 / 81.9 ms with numPoses 2 (p95 94 / 91 vs 117 / 121 ms):
   **+22 ms per frame (+36%)**. On this CPU that caps inference at about 16 fps (1 pose) vs 12 fps (2 poses). Matches
   the 14 Dec phone figure (+23 ms, QUOTED). It explains part of the 19 Dec 2.7x frame-rate gap, not all of it.
2. **Tracking continuity:** a person was found in 100% of frames of all 21 videos (one demonstrator, plain background).
3. **The 11 moved exercises are not ready for the camera** (`moved-11.md`): on their own demonstration video,
   `ball-squats`, `rows-medium-band` and `squats-foam-pad` count nothing (required joints visible in 2-30% of frames),
   and `wall-push-ups` counted 3 with its required joints visible in 2% of frames. This supports keeping them
   tap-counted in prescribed sessions until their rules or videos are redone.
4. **Leads for false or missing feedback in the library 12 (`library-12.md`), to be confirmed with labels:**
   `side-bend` 9 knees-bent corrections and no full rep; `shoulder-abduction` 6 partial and no full rep; `squat` 3
   partial (the demonstrator squats shallowly, visible on frame sheets); `sit-to-stand` required joints in 2% of frames
   (nothing counted).

Not measured here: accuracy (no labels), GPU delegate, phone hardware, the browser camera path (latency to display).

## Reproduce

```
npm i playwright-core@1.49.1 && npx playwright install --with-deps chromium; sudo apt-get install -y ffmpeg
LIST=list.tsv OUT=<dir> FPS=15 NUM_POSES=1 MAX_S=90 PLAYWRIGHT_DIR=<dir with playwright-core> CHROME=<chromium> \
  node bench/camera/extract-batch.mjs
node bench/camera/eval-videos.ts <dir> bench/results/2026-12-20-demo-videos/map-library.tsv out.md [labels.tsv]
```
