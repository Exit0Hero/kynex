# Real pose-model inference on identical development frames, 10 Dec 2026

**Evidence tier: INTEGRATION (browser) on development-only data.** Every model was actually executed, in headless
Google Chrome (version in the JSON outputs) on the sandbox's x86 CPU, through the app's own code paths:
MediaPipe through `@mediapipe/tasks-vision` (as `pose.ts`), MoveNet through the app's new secondary worker and client
(`artifacts/web/src/lib/secondary/`, `lib/motion-experimental/src/secondary/client.ts`) and the app's decoder
(`decodeMoveNetRoi`). Timings are this sandbox's CPU, **not a phone**; headless WebGL is software (SwiftShader), so the
webgl row says nothing about a phone GPU.

## Data (development-only, no Kynex participant, nothing held out)
Google's Apache-2.0 test fixtures from tensorflow/tfjs-models @ c731b9eb (`pose-detection/test_data`):
- `pose_squats.mp4` (720x1280, 65 frames at 5 fps; SHA-256 ea9151e4…ecf6) with `pose_squats.full.json`
  (BlazePose Full's expected landmarks, Google's own test reference);
- `pose_1.mp4` (576x576, 120 frames, 30 fps; SHA-256 a581dd3c…1930) with `pose_1.json` (MoveNet Lightning's expected
  keypoints; Google's test accepts within 60 px).
The references are **model outputs, not human annotation**: they check implementation correctness, agreement and
stability, not accuracy.

## Models and provenance
| Model | File (SHA-256) | Source |
|---|---|---|
| MediaPipe Pose Full | pose_landmarker_full.task (5134a3aa…11b1) | Google, pinned in scripts/pose-assets.mjs |
| MediaPipe Pose Lite | pose_landmarker_lite.task (59929e1d…574a) | npm ptmaker-vision-models@1.1.0 (states unmodified Google MediaPipe, Apache-2.0) |
| MoveNet Lightning v4 | movenet-lightning.json/.bin (df8cbde4…72e9 / bf97bc10…2f34) | Google TF Hub (Apache-2.0), TF.js copy in npm @vladmandic/human-models@3.0.4 |
| MoveNet Thunder v4 | movenet-thunder.json/.bin (7ac4e2a8…42b6 / a2925747…f18c) | same |
Google's hosts (tfhub.dev, Kaggle, storage.googleapis.com) were unreachable, so the npm copies could not be compared
byte-for-byte with Google's. The Lightning copy's outputs do reproduce Google's own MoveNet test reference (below).
**Not obtainable here: MediaPipe Heavy, RTMPose, RTMW** (only on blocked hosts: Google storage, Hugging Face, OpenMMLab).

## Results
See `summary.md` (body joints, torso lengths). Key points:
1. **MoveNet integration reproduces Google's reference**: with the person crop, Lightning on pose_1 deviates from
   Google's expected output by 14 px p95 (max 42 px; Google's tolerance 60 px). Full-frame it was 52 px p95, max 71 px.
2. **The person crop is required for MoveNet**: low-confidence body joints 64% -> 15% (pose_1) and 30% -> 1.7% (squats);
   agreement with MediaPipe Full p95 0.73 -> 0.19 torso (pose_1). The crop uses only WHERE the primary sees the person
   (its landmark box x1.3), never its joint positions.
3. MediaPipe Lite vs Full on squats: 0.022 / 0.074 torso (med / p95), Lite about 1/3 faster here.
4. Latency here (median / p95 ms): MP Lite 32/44, MP Full 47/61, MoveNet Lightning 25/33, Thunder 95/114 (wasm).
   Thunder is ~4x Lightning for a modest agreement gain; Lightning with crop is the default secondary.
5. Memory: the "memory added" column is the whole headless Chrome's resident-memory increase for the page (dev server,
   MediaPipe or TF.js runtime and model): ~320-390 MB for MoveNet pages, ~380-590 MB for MediaPipe pages. It is not a
   model-only number and not a phone number. Model files: Lightning 4.6 MB, Thunder 12.5 MB, MP Lite 5.8 MB, MP Full 9.4 MB.

Reproduce: `pnpm --filter ./artifacts/web secondary-assets -- --bench`, extract frames with ffmpeg into
`artifacts/web/public/zz-devdata/{squats,pose1}/fNNN.png` (git-ignored), start `vite --port 5199` in artifacts/web, then
`PLAYWRIGHT_DIR=<dir with playwright-core> node bench/models/run.mjs`, `node bench/models/roi.ts`, rerun for the crop
rows, `node bench/models/analyse.mjs`.
