# P4.10 additional models and P4.5 view layer on real development video, 10 Dec 2026

## Models (INTEGRATION, headless Chrome 158, sandbox CPU; Google's tfjs-models test clips; `models-summary.md`)
- **MediaPipe Heavy equivalent obtained and executed**: BlazePose Heavy and Full landmark models + detector from
  Google's MediaPipe pose_detection modules (Apache-2.0), TF.js conversion in npm @vladmandic/human-models@3.0.4
  (pinned tarball sha512 and per-file SHA-256 in scripts/secondary-assets.mjs `--bench`), run through Google's TF.js
  pipeline (@tensorflow-models/pose-detection 2.1.3, dev dependency only). NOT the MediaPipe Tasks `.task` runtime the
  app uses (pose_landmarker_heavy.task remains unobtainable: storage.googleapis.com 403).
- Validation: BlazePose Full (TF.js) reproduces Google's own BlazePose Full test reference on the squat clip within
  16 px p95 (max 38), confirming the converted assets and pipeline.
- BlazePose Heavy: 150-270 ms per frame here (MediaPipe Full 36-40 ms), agreement with Google's references NOT better
  than MediaPipe Full (squats 0.030 / 0.077 vs 0.023 / 0.066 torso med / p95; pose_1 0.043 / 0.263 vs 0.051 / 0.264).
  **No defensible engineering advantage: not integrated.**
- RTMPose, RTMW: still unobtainable (Hugging Face, download.openmmlab.com unreachable; GitHub releases 403).

## View layer on real video (`view-realvideo.md`; stability only, no view annotation exists)
- pose_1 (front-facing): "front" 100% of frames, 0 view changes, mean confidence 0.53-0.56.
- pose_squats (filmed near the front/diagonal boundary, 5 fps): committed view changes 14 / min (MediaPipe Full) and
  23 / min (Lite), confidence 0.22-0.37; hysteresis halved changes only for Full. **Limitation**: near a class
  boundary at 5 fps the view flaps; measurements requiring a view are then suppressed ("changing") rather than wrong,
  but availability suffers. Next: wider hysteresis in time and a dead band around 30 / 60 deg, evaluated on annotated
  development recordings.
