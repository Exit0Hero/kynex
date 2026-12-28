# Camera reference register (started 28 Dec 2026)

One row per source. "Checked" = the date the source itself was read for Kynex; rows marked **to verify** were listed by
the 28 Dec directive but have not been re-read yet: their licence and version must be confirmed before any use.
Public TrueMotion material describes outcomes, not internals; Kynex never claims equivalence.

| Source | Version / date | Relevant finding | Applies to Kynex | Limitation | Licence | Proposed use | Benchmark | Checked |
|---|---|---|---|---|---|---|---|---|
| MediaPipe Pose Landmarker (Google) | tasks-vision, models Lite/Full/Heavy | 33 landmarks + world coords; detector skipped while tracking; smoothing only with num_poses 1 | Current model (Full, GPU delegate) | Heavy too slow on test phone (11 fps); Lite less accurate | Apache-2.0 | Keep | `bench/results/2026-12-22-heavy-phone/`, `2026-12-25-primary-model/` | 25 Dec 2026 (source code) |
| BlazePose (arXiv 2006.10204) | 2020 | Detector + tracker design behind MediaPipe Pose | Explains re-detection behaviour | – | paper | Reference only | – | to verify |
| MoveNet (tfjs-models) | – | Fast 17-point model | Rejected: no feet, not faster here | No heels/toes | Apache-2.0 | None | `2026-12-22-movenet-clips/` | 22 Dec 2026 |
| RTMPose / RTMW3D (MMPose) | – | Halpe26 has heels/toes | RTMW3D rejected (no gain); RTMPose-s untried | Training-data licences unclear (COCO-WholeBody non-commercial) | Apache code; data unclear | Spike only after legal review | `2026-12-21-rtmw3d/` | 25 Dec 2026 |
| One Euro Filter (Casiez et al.) | – | Speed-adaptive low-pass | Basis of display smoothing | Trades lag for jitter | free | In use; tuning closed after 2 attempts | `2026-12-22-display-scale/` | 22 Dec 2026 |
| ByteTrack / DeepSORT / BoT-SORT | – | Box association across frames, low-score boxes kept | Identity family 1-2 ideas | Need a detector per frame (cost); appearance models raise privacy questions | MIT / GPL-3.0 (DeepSORT) / MIT | Association logic only, no appearance model without approval | – | to verify |
| VideoPose3D / MotionBERT / PoseFormer | – | Temporal 2D-to-3D lifting | Possible better world angles | Too heavy for live phone use as published | CC-BY-NC (VideoPose3D), Apache (MotionBERT) | Offline evaluation only | – | to verify |
| OpenCap (Uhlrich et al., PLoS Comp Biol 2023) | doi 10.1371/journal.pcbi.1011462 | Two-camera markerless kinematics vs mocap | Reference for what one camera cannot do | Multi-camera | Apache-2.0 | Accuracy expectations | – | to verify |
| UI-PRMD / KIMORE datasets | 2018 / 2019 | Rehab exercises with correct/incorrect labels | Form assessment validation | Kinect/Vicon, not phone RGB; licence terms | research | Possible external test | – | to verify |
| Hinge Health TrueMotion (company blog, May 2025; R&D blog Mar 2026) | – | 37 keypoints at 47 FPS on Pixel 3 (company-run); detector removed; ~4 M-parameter 3D model | Orientation only | Company-run, not independent | proprietary | None | – | 25 Dec 2026 |
| US 12,141,916 B2 (Hinge Health patent) | granted | Coarse-pose region then refining model | Freedom-to-operate caution | Legal reading needed | patent | Avoid copying closely | – | 25 Dec 2026 |
| requestVideoFrameCallback (MDN) | – | Per-frame capture timestamps | Accurate frame times | Browser support varies | – | Check pose.ts frame clock | – | to verify |
