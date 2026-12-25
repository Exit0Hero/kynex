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

---

## Results, laptop (INTEGRATION; 2 runs × 30 s each; raw: `bench/camera/detector/results/2026-12-25-laptop-matrix.jsonl`)

Medians of the two runs (run 1 / run 2 where they differ notably).

| Setup | Pose results/s | Pose model time | Detector time | Detector checks/s | Newcomer delay | Misses | JS heap |
|---|---|---|---|---|---|---|---|
| **A: two-person mode alone (today)** | 19.1 | **27.1 ms** | – | – | 51 ms (pose model) | – | 14.5 MB |
| **B: one-person mode alone** | 20.0 | 15.6 ms | – | – | cannot see a newcomer | – | 14.6 MB |
| PicoDet-XS, worker, 1 thread | 20.0 | 15.8 ms | 62 ms | 10.3 | 70–135 ms | 0 | 14.6 MB |
| **PicoDet-XS, worker, 4 threads** | 20.0 | 15.6 ms | 20.0 ms (22.9 / 17.1) | 19.9 | 31 / 27 ms | 0 | 15.0 MB |
| PicoDet-XS, in sequence, WASM | 18.4 / 19.9 | 14.2 ms | 18.7 ms | 19 | 25 / 21 ms | 0 | 49 MB |
| PicoDet-XS, in sequence, WebGPU | **9.9** | 16.9 ms | 56 ms | 9.8 | 63 / 65 ms | 0 | 49 MB |
| PicoDet-S, worker, 1 thread | 20.0 | 15.1 ms | 85 ms | 9.0 | 106–212 ms | 0 | 14.9 MB |
| **PicoDet-S, worker, 4 threads** | 20.0 | 14.7 ms | 24.9 ms (20.6 / 29.2) | 17.9 | 42 / 45 ms | 0 | 14.9 MB |
| PicoDet-S, in sequence, WASM | 18.2 | 14.6 ms | 23.1 ms | 18 | 37 / 42 ms | 0 | 32 MB |
| PicoDet-S, in sequence, WebGPU | **9.9** | 16.8 ms | 58 ms | 9.9 | 63 / 64 ms | 0 | 31 MB |
| NanoDet-Plus, worker, 1 thread | 20.0 | 15.2 ms | 60 ms | 10.3 | 72–81 ms | 0 | 14.8 MB |
| **NanoDet-Plus, worker, 4 threads** | 20.0 | 15.5 ms | 20.6 ms (20.9 / 20.2) | 20.0 | 32 / 37 ms | 0 | 14.7 MB |
| NanoDet-Plus, in sequence, WASM | 19.8 / 17.3 | 14.3 ms | 17.3 ms | 18.6 | 22 / 24 ms | 0 | 49 / 67 MB |
| NanoDet-Plus, in sequence, WebGPU | 14.8 | 14.9 ms | 22.8 ms | 14.8 | 28 / 29 ms | 0 | 43–49 MB |

- **Misses** covers all three error kinds (two-person frames missed, false extras, no person found). All were 0 %
  on this synthetic video.
- **The camera ran at 20 frames/s.** So 20 results/s is the ceiling, and the pose rates above are camera-bound.

### Frozen criteria, best concurrent setup (worker, 4 threads)

| | PicoDet-XS | PicoDet-S | NanoDet-Plus |
|---|---|---|---|
| DT-1 rate ≥ A and pose time ≤ 20.3 ms | pass (20.0/s, 15.6 ms) | pass | pass |
| DT-2 newcomer delay ≤ 151 ms | pass (29 ms) | pass (43 ms) | pass (34 ms) |
| DT-3 misses / extras / none (synthetic video) | pass (0/0/0) | pass | pass |
| DT-4 pose time ≤ 17.9 ms (1.15 × B) | pass | pass | pass |
| DT-5 heap growth ≤ 30 MB | pass (+0.5 MB) | pass | pass |

- **Choice rule (lowest detector time):** PicoDet-XS at 20.0 ms against NanoDet-Plus at 20.6 ms. The 0.6 ms gap is
  smaller than XS's own run-to-run spread (17.1 to 22.9 ms).

### Real-clip check: the follow-up named in the method above (RECORDED VIDEO)

Two people were run through as a fake camera: dr-squat-3 (two people squatting side by side, 11.5 s) and dr-squat-2
(a second person walks in, 27 s). The check counts how many people each model reports per frame.

| Clip | MediaPipe two-person mode | PicoDet-XS | PicoDet-S | NanoDet-Plus |
|---|---|---|---|---|
| dr-squat-3 (always two people) | **1 person in 95 of 95 frames** | 2 in 46, **3–4 in 48** | 2 in 91, 3 in 2 | **2 in 96 of 96** |
| dr-squat-2 (second person from about 9 s) | 1 in 92, 2 in 231 | – | – | 1 in 46, 2 in 269, 3 in 7 |

**What this shows:**
- **MediaPipe misses a whole person** when two people stand side by side. Its built-in detector merges them, so
  today's app cannot even tell that a second person is there. This is the identity-safety gap a separate detector
  closes.
- **PicoDet-XS reports 3 or 4 people in half the frames of a two-person clip.** That fails DT-3's false-extra limit
  on real video, though it passed on the synthetic video.
- **NanoDet-Plus was exact on dr-squat-3** and found the walker in more frames than MediaPipe on dr-squat-2. A
  frame-level truth for dr-squat-2 is not annotated, so its 46 one-person and 7 three-person frames are not scored.

### Decision (laptop stage)

- **Selected for the phone stage: NanoDet-Plus-m 320**, in a Web Worker on the processor, concurrent with MediaPipe.
- **This departs from the literal choice rule**, which picks PicoDet-XS by 0.6 ms (less than its noise). The
  departure rests on the real-clip check this document named in advance: on real video XS fails the false-extra limit
  and NanoDet does not. NanoDet also has the higher published accuracy (mAP 27.0 against 23.5).
- **Not chosen:** PicoDet-S is slower and also gave extra boxes. PicoDet-XS gave false extras.

### Graphics-card contention, memory, deployment limits

- **Contention is real when the detector also uses the graphics card.**
  - With PicoDet on WebGPU in sequence, pose results halved (9.9/s).
  - With NanoDet on WebGPU in sequence, pose results fell to 14.8/s.
  - A worker on the processor left the pose model's time unchanged (within 1 ms of setup B).
  - **So the detector must not share the GPU with MediaPipe.**
- **Threads:**
  - A one-thread worker is about 3 times slower (60–85 ms per check, 10 checks/s).
  - Four threads need the page to be "cross-origin isolated" (two extra server headers). The app does not send
    them today. Adding them can block third-party content and must be checked before any app use.
- **Memory:**
  - The worker adds under 1 MB of visible JS heap. The WASM memory of the model (file 4.8 MB, plus working memory)
    is not visible in this measure.
  - In sequence on the main thread, the heap grew 17–50 MB.
  - The phone run must read Chrome's total memory.
- **Load time:** about 1.0 s for the detector, in parallel with the pose model's 0.3 s.

### What is not shown yet

- **Phone timing (PHYSICAL).** The phone has fewer, slower cores than this laptop and is already model-bound.
- **How SubjectContinuity would use the boxes.** A separate frozen design is needed; for example, warn "only the
  patient in view" when a second box appears, and change nothing else.
- Poster and reflection clips, and the owner's 22 recordings.

**Status:** nothing is wired into the app; no switch has been added yet. Next: a phone timing run for NanoDet-Plus
in a worker, then the frozen design.

## Deviation from the pre-registered selection rule (recorded 25 Dec 2026, owner instruction "Document the deviation")

- **Pre-registered rule:** among detectors passing DT-1 to DT-5, choose the lowest detector time. That picks
  **PicoDet-XS** (20.0 ms against 20.6 ms).
- **What was done instead:** NanoDet-Plus was selected.
- **Why:** on the real two-person clip, PicoDet-XS reported 3–4 people in about half the frames. The 0.6 ms gap is
  inside XS's own run-to-run spread.
- **Why this is a deviation, not a pass:**
  - the real-clip check was named in advance as a follow-up, but not written as a selection criterion;
  - the choice was made after seeing the results;
  - it was made on **one** fully two-person clip (dr-squat-3), with no frame-level truth for the second clip.
- **Status:** NanoDet's advantage is a **laptop, single-clip finding, not an established superiority.**
- **Independent validation, frozen now, before any data:**
  - Data: the owner's new two-person recordings (`docs/TWO-PERSON-RECORDING-CHECKLIST.md`). None of them existed at
    selection time.
  - Truth: the number of people in view, annotated per second from the video **before** any detector is run.
  - Both detectors run on every recording.
  - **NanoDet counts as better only if:**
    - its seconds with the wrong number of people are fewer than PicoDet-XS's on at least two-thirds of the
      recordings;
    - and it misses no newcomer that XS finds.
  - If not, the selection is reopened.
- **Licence note:** both detectors are trained on COCO (`2026-12-25_rtmpose-licence-and-technical.md`, consistency
  note).
