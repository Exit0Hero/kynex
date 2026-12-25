# Light person detector running beside MediaPipe: verification and frozen criteria (25 Dec 2026)

Owner approval (25 Dec 2026):
- download and evaluate PicoDet and NanoDet from verified official sources;
- benchmark both before choosing;
- run the detector at the same time as MediaPipe rather than one after the other;
- measure graphics-card contention, memory, latency, newcomer delay and missed people;
- keep everything behind switches that are off.

## Verification (SRC: official sources, read 25 Dec 2026)

| | PP-PicoDet XS-320 / S-320 (COCO) | NanoDet-Plus-m 320 |
|---|---|---|
| Official file | `paddledet.bj.bcebos.com/deploy/third_engine/picodet_{xs,s}_320_coco_lcnet.onnx` (Baidu's PaddleDetection host) | GitHub release `RangiLyu/nanodet` v1.0.0-alpha-1, `nanodet-plus-m_320.onnx` |
| Size | 2 859 300 / 4 781 217 bytes | 4 793 615 bytes |
| Checksum | MD5 matches the server's published value (506664…02ce / 3c4eab…e8af) | no published checksum; SHA-256 recorded locally (4f1272…c610) |
| Code licence | Apache-2.0 | Apache-2.0 |
| Weights licence | none stated separately (Apache repo) | none stated separately (Apache repo) |
| Training data | COCO train2017 only | COCO train2017 only |
| COCO caveat | annotations CC BY 4.0; images are Flickr photos under mixed licences. This is the usual caveat for every COCO model, MediaPipe's included. | same |
| Published accuracy / speed | COCO mAP 23.5 / 29.1; 7.8 / 9.6 ms on a Snapdragon 865 processor (native) | mAP 27.0; 12.0 ms on a Kirin 980 (native) |
| Browser compatibility | raw-head ONNX, opset 11, standard operations: runs in ONNX Runtime Web WASM and WebGPU (checked) | same (checked) |

- **Excluded:**
  - the person-only PicoDet variants and PP-Human: their training data includes AI Challenger (terms unconfirmed) and
    an undisclosed in-house set;
  - the post-processed PicoDet file: its NMS operation is not supported on WebGPU;
  - NanoDet-m: there is no official ONNX file.
- **Where things are kept:**
  - the files are in `C:\Users\kanch\kynex-lab\models\detectors\`, outside the repo;
  - ONNX Runtime Web 1.31.1 (MIT) is in the local tools folder, not in the app.

## Method (INTEGRATION, laptop; the phone run is separate and required)

- **Page:** `bench/camera/detector/detector-bench.html`, served by `bench/camera/bottleneck/serve.mjs` (ISOLATE=1 for
  multi-threaded WASM).
- **Fake camera:** 20 fps, `appear20.y4m`, 20 s looping. One person for 10 s (right half black), then two people (the
  same squat clip mirrored) for 10 s.
- **Truth:** taken from each frame itself (is the right half black?), so newcomer delay and misses are exact for this
  video.
- **Setups:**

  | Setup | Description |
  |---|---|
  | baseline A | MediaPipe two-person mode alone (today's app) |
  | baseline B | one-person mode alone |
  | concurrent | one-person mode on the GPU, plus a detector in a Web Worker on the processor, newest frame only, 1 or 4 threads |
  | in sequence | detector then pose on the main thread (WASM, or WebGPU) |

- **Measured:**
  - pose results/s and pose model time (contention shows as a slower pose model);
  - detector time and checks/s;
  - **newcomer delay** (capture of the first two-person frame to the first detector result reporting two people);
  - missed people (two-person frames with fewer than two found);
  - false extras (one-person frames with two found);
  - JS heap.
- 2 runs × 30 s per setup.

**Known limits of this video:**
- the newcomer appears suddenly rather than walking in;
- the black half is artificial;
- it has no posters or reflections.

An offline check on the real two-person and poster clips of the 101-clip set follows. The owner's 22 recordings will be
the real test.

## Frozen criteria (set after a two-run smoke test of 2 setups and before the comparison)

A candidate passes on the laptop when, in its best concurrent setup:
- **DT-1** Pose results/s ≥ baseline A, and pose model time ≤ 0.75 × baseline A.
- **DT-2** Newcomer delay (median over appearances) ≤ baseline A + 100 ms.
- **DT-3** Misses on two-person frames ≤ 2 %; false extras on one-person frames ≤ 1 %; no person found on a frame
  with a person ≤ 1 %.
- **DT-4** Contention: pose model time with the detector running ≤ 1.15 × baseline B.
- **DT-5** JS heap growth ≤ 30 MB over baseline A. WASM memory is only partly visible here; the phone run records
  Chrome's total memory.
- **Choice:** among candidates passing DT-1 to DT-5, the lowest detector time wins; on a tie, the higher COCO mAP.

**Before anything reaches the app:**
- the winner must repeat DT-1 to DT-5 on the test phone (PHYSICAL);
- a separate frozen design must say how SubjectContinuity uses the detector's boxes (to keep one-person mode and
  switch to two-person mode when a second box appears);
- that design is checked on the built two-person videos and the owner's recordings.

Everything stays behind a switch that is off.
