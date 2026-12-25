# Camera optimisation register and architecture audit (25 Dec 2026)

**Owner request (25 Dec 2026):**
- list every camera optimisation tried, with results and causes;
- check whether six architecture families are really exhausted;
- name what remains.

**Sources:**
- the 73 files in `docs/camera-evidence/`, CAMERA_ROADMAP.md, `bench/results/`;
- a web survey of models, backends and the MediaPipe source (links in section 4).

**Status:** the scheduling experiment (eager frames) is closed and not to be repeated. The performance objective
itself is **not** closed.

## 1. Register

Tiers: PHYS = real phone, REC = recorded video, INT = app on laptop, SIM = synthetic, SRC = code or desk check.

### Performance and latency

| # | Item (date) | Attempts | Outcome | Key numbers | Cause | Tier |
|---|---|---|---|---|---|---|
| P1 | One analysis per camera frame (7 Dec) | 1 | failed, then adopted later in the engine | duplicates 6.4 % → 0 %; main thread 81 % | the model itself, 29 ms | PHYS |
| P2–P5 | Model in a Web Worker (7, 14, 24 Dec ×2) | 4 | **closed for good** | at best 15.4/s vs 13.9; latency always worse (p50 96–113 vs 84 ms); long tasks 14.1 → 0.1/s | the model runs slower in the worker on the shared GPU (62–63 ms) | PHYS |
| P6 | Bottleneck isolation (14 Dec) | – | finding | two-person 55.5 ms vs one-person 32.9 ms (+69 %); resolution irrelevant; model ≈ 90 % of the main thread | see section 2 | PHYS |
| P7 | Ask for 30 fps / manual exposure (14, 24 Dec) | 1 | closed | 30 fps granted but 20 fps delivered (50 ms auto-exposure); manual exposure not allowed | camera exposure | PHYS |
| P8 | Adaptive person inference v1 (14 Dec) | 1 | failed | model cost −10 to −27 % (target −25 %); substitution +5 to +9 wrong frames | blind time between two-person checks | PHYS composites |
| P9 | Adaptive port, attempts 1–2 (24 Dec) | 2 | failed | attempt 2: overlap availability 86 vs 94/98 %, one rep lost, −21 % (target −25 %) | same blind time | REC |
| P10 | Adaptive attempt 3: EfficientDet-Lite0 (25 Dec) | desk | not feasible | 29 ms per check (dearer than the built-in detector); Apache 2.0 | detector too slow | SRC |
| P11 | SSD-MobileNet detector + one-person pose (14 Dec) | 1 | failed | detector 51–53 ms on the phone GPU; total 83–88 ms vs 53–56 | detector as dear as two-person mode | PHYS |
| P12 | Scene sentinel, pixel change outside the patient (24–25 Dec) | 2 | closed | overlap took 1 133 ms to switch back (limit 200) | cannot see a person stepping in right beside the patient | REC |
| J1 | **One-person mode for patients** (jitter root cause, 25–26 Dec) | phone + 104 recordings | **adopted 26 Dec (owner)** | phone: still jitter 0.14×, moving shake 0.27×, 33 vs 56 ms; counts 28/36 both | trades the walk-past check for steadier landmarks; identity blocker stays open | PHYS |
| P13 | Eager frame scheduling (25 Dec) | 1 | **closed** | −1 % / −4 %; phone gap between runs 0–11 ms | the phone is model-bound | INT + PHYS |
| P15 | Asynchronous quality check (25 Dec) | 1 | passed, test accounts; phone check pending | 40 ms stall once a second removed | – | INT |
| P17 | Smaller input picture (22 Dec) | 1 | rejected | people found on negatives 63 → 47 % | the models take a fixed input size anyway | REC |

### Identity and multi-person

| # | Item (date) | Attempts | Outcome | Key numbers | Cause |
|---|---|---|---|---|---|
| I1 | Two-person detection + continuity selection (9 Dec) | 1 | **active** | intruder frames 0 (SIM) | – |
| I2 | Background contamination (13 Dec) | 1 + amendment | fixed | loss 372.7 → 101.1 (−73 %) | – |
| I3 | Profile-based re-acquisition (13 Dec) | 1 | accepted with limits | overlap availability 51–77 % | – |
| I4 | Stricter re-acquisition HR (25 Dec) | 2 | failed gate; **off for every account** | 1 260 changed frames, 89 % regressions; reps 28/28 vs 29/23 | trips on edit cuts and unreliable torso points |
| I5 | Pose-aware identity PI (25 Dec) | 1 | failed, closed | dr-squat-3 6 → 1; gain 5 frames of 637 | world body build differs only about 3 % between people |
| I6 | Brief-loss resume (24 Dec) | 1 | failed, off | 1 of 3 missed lunges recovered | – |
| I7 | Model confidence settings (25 Dec) | 2 | closed | gap frames −20 % (target −30 %); worse frames | – |

### Landmarks, smoothing and models

| # | Item | Attempts | Outcome | Key numbers / cause |
|---|---|---|---|---|
| L1–L4 | Display filters and stabilisers (6–24 Dec) | 2 each | failed or closed | lag, or sway and early movement not separable |
| L5 | Leg identity (24 Dec) | owner-approved attempt 3 | passed; test accounts | fresh lunges 15 → 3 leg swaps |
| L6–L8 | World-flip filter, depth withholding, limb and joint-jump guards | 2 each | off | real data noisier than synthetic |
| M1 | BlazePose **Lite** | – | rejected on the laptop | 1 false rep; **never timed on the phone** |
| M2–M4 | **Heavy** live / offline / adaptive Full+Heavy | 1 each | live fails on the phone (11.3 fps); offline reference only | Heavy needed on 40.8 % of frames |
| M5 | MoveNet as verifier | – | closed | no measurable improvement |
| M6 | RTMW3D | – | offline reference only | needs 1.24 GB free memory |

### Rep counting (25 Dec)

| # | Item | Attempts | Outcome |
|---|---|---|---|
| R1 | First-placement rep fix FP (dr-lunges-7 over-count) | 2 | failed, closed (26/36, 28/36 against 29/36); see 2026-12-25_failing-clips-and-first-placement-criteria.md |

Passed and active rep work (earlier): peak refinement, fast reps, side-view squat, the forward-lunge trunk gate, and
re-placement after interruptions.

## 2. The finding that changes the performance picture (SRC, MediaPipe source code; phone figures PHYS)

In video mode, MediaPipe's pose graph **skips its person detector only when the previous frame produced at least
`numPoses` people**.
- Kynex runs `numPoses = 2`. With **only the patient in view (the normal case)** the detector therefore re-runs on
  **every frame**. With two people in view it is skipped.
- That is the +22 ms (55.5 against 32.9 ms) measured on the phone on 14 Dec.
- MediaPipe's own landmark smoothing is also off whenever `numPoses > 1`.
- `PoseLandmarker` does not accept a region of interest, so any crop has to be done by the app.

**What this changes:**
- Every speed scheme tried so far (P8–P12) kept a second model or a pixel check *in sequence* with pose estimation, and
  paid this detector cost.
- None addressed the fact that the cost is paid only because a *second* person is *absent*.

**Confirmed (INTEGRATION, laptop GPU, 25 Dec 2026; `bench/camera/detector-trigger/`):**
- **Setup:** 30 s runs of MediaPipe Full in video mode, a 20 fps fake camera, two runs each. Medians below.

| Video | Mode | Model time |
|---|---|---|
| one person | one-person mode | 15.6 / 16.6 ms |
| one person | two-person mode | **25.9 / 25.6 ms** (+10 ms: detector every frame) |
| two people (the same clip side by side) | two-person mode | 33.4 / 31.5 ms (two pose passes, no detector) |

The +10 ms on the laptop corresponds to the +22 ms on the phone.

**What this means:**
- The per-frame detector is also what lets a newcomer be seen at once. That is why every scheme that ran it less
  often (P8, P9, P12) failed on blind time.
- The only routes left are:
  - a cheaper per-frame check, or one that runs in parallel (family 1);
  - a check triggered from inside the patient region (family 2).
- Neither removes the most expensive case, two people actually in view (32 ms here).

## 3. The six architecture families: exhausted or not?

| Family | Tried so far | Failure intrinsic, or the implementation? | Materially different and untried |
|---|---|---|---|
| **1. Light multi-person detector + patient pose** | SSD-MobileNet in sequence (P11); EfficientDet desk check (P10) | The implementation: the detectors were as dear as MediaPipe's own, and ran in sequence | (a) A much lighter detector: PP-PicoDet-XS/S (Apache, 8–10 ms native) or NanoDet-Plus (Apache, 12 ms native). Browser cost unmeasured. (b) Running it in a worker on the processor *while* the GPU does pose (pipelined), so cost is the slower of the two, not their sum. Never tried. |
| **2. ROI tracking + periodic full-frame check** | Adaptive inference ×3 (P8–P10), scene sentinel ×2 (P12) | Partly intrinsic: a newcomer is unseen until the next check. Plain cropping is already inside MediaPipe. | A check triggered from *inside* the patient region (sudden landmark-presence drop, or something touching the region's edge) combined with a light detector (family 1). Not tried. |
| **3. Adaptive model complexity** | Full + Heavy on low confidence (M4) | The trigger: Heavy was needed on 40 % of frames | (a) **Lite timed on the phone**, never done. (b) Lite at rest, Full during a rep (switching by movement phase). (c) Lite only on phones measured too slow (device tiering). |
| **4. Hardware backends** | GPU delegate (WebGL, shipped); GPU worker ×4 (closed) | Worker failure is intrinsic to the shared GPU | WebGPU: MediaPipe pose models run on WebGL only. onnxruntime-web WebGPU works on Chrome Android, but only for models we would bring. WebNN is not available on Chrome Android. A native Android app (LiteRT GPU/NNAPI) is outside the web app's scope and an owner decision. |
| **5. Alternative models** | Lite, Heavy, MoveNet, RTMW3D | Each failed for its own reason (speed, memory, no feet, no gain) | **RTMPose-t/s "Halpe26"**: has heels and toes; 9–14 ms native on a Snapdragon 865; Apache code. But browser speed is unknown, it has no 3D, it needs a detector, and **its training data needs a legal review** (AI Challenger, Halpe/HICO-DET, PoseTrack terms unconfirmed). **Excluded:** YOLO-pose (AGPL), Sapiens (non-commercial), RTMW/RTMW3D/DWPose (COCO-WholeBody non-commercial), MoveNet/PoseNet (no feet, not faster). |
| **6. Separate identity from movement** | SSD + pose (stage 1); sentinel; PI build check; HR; MoveNet verification (lab only) | All ran in sequence, or used weak identity signals | (a) A parallel or pipelined identity path (families 1 and 2). (b) An appearance signal inside the patient's box, such as a clothing colour histogram, kept in memory only and never stored. **Needs owner and privacy approval** before any work. |

**Overall:** families 2 and 4 are largely exhausted for the web app. Families 1, 3, 5 and 6 are **not** exhausted:
the failures so far came from the specific detectors, triggers and in-sequence designs.

## 4. Ranked next experiments

Each has its own frozen criteria, at most two attempts, and stays off by default.

| Rank | Experiment | Needs | Why |
|---|---|---|---|
| 1 | **Confirm the detector trigger** (section 2) on the laptop, with the existing clips | nothing | Decides whether a "one-person-in-view" fast path is worth building |
| 2 | **Lite timed on the phone**, one diagnostic run on the test phone with the existing `?camdiag=1` link | about 10 minutes of the owner's time | Lite has never been timed on the phone. It is the precondition for families 3a–3c |
| 3 | **PicoDet / NanoDet browser timing** (laptop first, then phone), as a pipelined identity check beside one-person pose | download of an Apache model (owner OK per download) | The only family-1 variant cheap enough on paper; must beat 22 ms by a wide margin |
| 4 | **RTMPose-s Halpe26 spike** (laptop, offline accuracy on the 101 clips) | legal review of its training data first | Possible faster model with feet points; never run |
| 5 | **Appearance identity signal** (in memory only) | owner and privacy approval | The identity signal the world-build check lacked |
| – | Two-person recordings (protocol in `docs/TWO-PERSON-RECORDING-PROTOCOL-2026-12-25.md`) | owner recording session | Real ground truth for every identity change above |

**Not to repeat:** worker inference, eager scheduling, 30 fps request, input downscaling, the pixel-change sentinel,
the stricter re-acquisition latch, the world-build identity check, confidence thresholds, the first-placement rep fix.

## 5. Published facts about TrueMotion (Hinge Health), for orientation only

- **May 2025 (company-run benchmark):** 37 keypoints at 47 FPS on a Pixel 3, measured against 5 people with motion
  capture.
- **March 2026 R&D blog:**
  - the separate person detector was removed (tracking starts from several guesses);
  - a confidence-adaptive box tracker that can extend outside the picture;
  - a 3D model of about 4 M parameters.
- **Patents:** US 12,141,916 B2 covers a coarse-pose region step followed by a refining model. A freedom-to-operate
  check is advisable before copying that design closely.
- **Sources:** hingehealth.com/resources/articles/truemotions-advanced-3d-pose-estimation-sets-a-new-standard-for and
  rnd.hingehealth.com/blog/seeing-what-isnt-there-3d-pose-estimation.
- Kynex never claims equivalence.

**Sources for section 2:**
- `mediapipe/tasks/cc/vision/pose_landmarker/pose_landmarker_graph.cc` (detector skipped when the previous frame had
  ≥ num_poses people; smoothing only for num_poses == 1);
- `pose_landmarker.cc` and the web `pose_landmarker.ts` (region of interest not allowed);
- `vision_task_runner.ts` (stream mode in VIDEO mode);
- all on github.com/google-ai-edge/mediapipe, master branch, read 25 Dec 2026.
