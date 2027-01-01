# RTMW3D offline evaluation (21 Dec 2026)

**Status: offline research only. RTMW3D is not used by the Kynex app and is not a dependency of any camera work.**
Evidence tiers: RECORDED VIDEO (web/stock exercise clips from the owner's Drive folder, not patients) and laptop
INTEGRATION measurements. Nothing here is PHYSICAL (phone) or CLINICAL evidence.

## What ran, where

- **Machine:** the owner's laptop. Intel Core Ultra 9 290HX Plus (24 cores), 63 GB RAM, NVIDIA GeForce RTX 5070 Ti
  Laptop GPU (12 GB) plus Intel integrated graphics; Windows, Python 3.12.10, ONNX Runtime DirectML 1.24.4,
  rtmlib 0.0.16 (`environment.json`). Run by the owner with `kynex-lab/run.bat` + `kynex_rtmw3d.py` (offline script,
  kept outside the repository).
- **Models:** RTMW3D-x (`rtmw3d-x_8xb64_cocktail14-384x288-b0a0eab7_20240626.onnx`, 369,330,857 B, sha256
  `4a289c0e99d47eb5...`; the file rtmlib 0.0.16 uses, from the Hugging Face mirror `Soykaf/RTMW3D-x` pinned to commit
  f5f9d237; **checksum equals the host's published LFS sha256**; ONNX check passed: input 1x3x384x288, 3 outputs).
  Person detector YOLOX-m HumanArt (OpenMMLab; no published checksum: zip CRC and ONNX validation passed).
- **Clips:** the 11 independently labelled Drive clips plus Squat (10) (4K), Bicep Curls (7), Neck Rotation (3).
  Frames taken exactly as the MediaPipe benchmark takes them (ffmpeg `-vf fps=15 -q:v 3`), so both models saw identical
  images at identical timestamps (frame counts match).
- **GPU check:** a 40-frame smoke test passed before the full run: 100% of RTMW3D's operations ran on the RTX GPU
  (DirectML; none fell back to the CPU), 0.86-1.08 GB of its dedicated memory used; the detector ran 82% of its
  operations on the GPU. All 30 runs completed (`status.json`).

## Licence (checked before download; not legal advice)

Code (MMPose, rtmlib) and the published weights are labelled Apache-2.0. The RTMW paper (arXiv 2407.08634) trains the
3D model on 14 public 2D datasets plus 3 3D datasets; several such datasets carry research-only terms. **Commercial
use of these weights needs a legal review of the training data before any production use.** The ONNX file is a
third-party conversion of OpenMMLab's checkpoint (pinned and checksummed here).

## Speed and resources (pose model per frame, 384x288 crop; detector every 5th frame)

| Run | Pose ms median | Pose ms p95 | Detector ms median | Peak RAM | Peak GPU memory |
|---|---|---|---|---|---|
| RTX 5070 Ti (DirectML) | **12.8** | 13.2 | 11.6 | 0.94 GB | 1.01 GB |
| 24-core CPU, fp32 | 68.7 | 365.9 | 399 | 1.05 GB | – |
| 24-core CPU, int8 (dynamic quantisation, 93 MB) | 158.1 | 500.8 | 410 | 0.82 GB | – |
| Agent sandbox, 2 vCPU (one clip, no detector) | 298 | – | – | – | – |

Medians of per-clip medians; `summary-*.json` has every clip. The CPU p95 is bimodal (performance and efficiency
cores); int8 dynamic quantisation is **slower** than fp32 on this CPU (ConvInteger), so it is not a route to phones.
For scale: MediaPipe Pose Full, the shipped model, ran at about 60 ms per frame on the Codespace's 2 vCPU in headless
Chromium (`2026-12-20-demo-videos`). A mid-range phone has neither this laptop's GPU nor its 24 cores.

## Landmark agreement with MediaPipe Full (`landmark-agreement.md`)

Neither model is ground truth. On 7 of 14 clips the two agree closely (median joint distance 2-7% of torso length,
knee angles within 1-6 degrees). Where they disagree, the frames were inspected by eye (overlay not committed: it shows
stock footage):
- `Squat (1)` (two people in view): RTMW3D tracked the squatting person; MediaPipe's skeleton lay between the two.
- `Glute Bridges (2)` (lying down): RTMW3D fitted the bridge; MediaPipe's arms and trunk were off.
- `lunges (7)`: RTMW3D tracked the person in 100% of frames; MediaPipe found a person in 27%.
- `Bicep Curls (7)` (chest-up close-up, no legs in view): both wrong; RTMW3D draws legs that are not there (it always
  returns all 133 points with plausible confidence).

## Rep counting against independent labels (`counting-*.md`; 11 labelled clips, 32 reps)

RTMW3D's 133 keypoints were converted to the engine's 33 (`bench/camera/rtmw3d_to_pf.py`, verified by a MediaPipe
round trip) and replayed through the unchanged patient engine (tuned for MediaPipe).

> **Correction, 2 Jan 2027** (`bench/results/2027-01-01-extraction-integrity/AUDIT.md`): the MediaPipe column below came from a faulty extraction. With each video's own pictures and today's engine, MediaPipe Full has a total error of 2 on these 11 clips, and finds the person in lunges (7) in 100 % of frames. The verdict (RTMW3D is not the primary model) is stronger, not weaker.


| Clip (label) | MediaPipe Full | RTMW3D |
|---|---|---|
| Squat (7) (6) | 5 | **6** |
| Squat (8), side view (5) | 0 (joints seen 18%) | **5** |
| Squat (1) (1) | 0 | **1** |
| Squat (4) (2) | 2 | 2 |
| Shoulder abduction 1 (3) | 3 | 3 |
| Shoulder flexion 5 (3) | **3** | 0 |
| Lunges 2 (3) | **3** | 0 |
| Lunges 7 (4) / Lunges 8 (4) | 0 / 1 | 0 / 0 |
| Glute bridges 6 (1) / 2 (0) | **1** / 0 | 0 / 0 |
| **Total \|count error\|** | **14** | **15** |

**Root cause of RTMW3D's misses (shoulder flexion, lunges): weak depth.** The shoulder-flexion angle itself agreed
(e.g. 153 vs 155 degrees at the top), but the engine's view check, which needs a side view for these exercises and reads
body orientation from the depth difference between the shoulders, reported "not side-on", so counting never started.
The same weakness appears in the side-view squat: left-right hip depth 0.00 m (MediaPipe 0.24 m). Flipping or zeroing
the depth sign does not change any count (tested), so this is the model's depth, not the conversion. rtmlib's x/y are
image coordinates; only z is 3D, and its scale (0.0113 m per crop pixel) is an assumption recorded in the converter.

## Verdict per role (asked by the owner)

- **Primary model: not suitable.** Not shown to count better (15 vs 14 on 11 clips); its depth cannot drive the
  orientation checks; 369 MB plus a detector; 69 ms per frame on a 24-core CPU and slower when quantised, so no
  realistic phone path was found; licence needs legal review.
- **Selective secondary model on the device: not suitable**, for the same cost reasons. (Server-side inference was not
  evaluated: it would send patient video off the device, a privacy decision for the owner.)
- **Offline reference model: useful, with limits.** Its 2D tracking held where MediaPipe failed (multi-person,
  lying down, cluttered lunges, the side-view squat: 5/5 counted where MediaPipe lost the joints). That makes it a good
  second opinion for building and checking labelled datasets and for finding MediaPipe failure cases, never ground
  truth (it invents unseen limbs with confident scores).

MediaPipe Pose Full stays the primary model. Lead for the engine (not attempted here): the side-view squat failure is a
MediaPipe tracking failure that RTMW3D's 2D shows is recoverable from the image.

## Limits of this evaluation

11 labelled web/stock clips (no patients, no phone footage); the engine was tuned for MediaPipe and was not re-tuned
for RTMW3D (re-tuning on 11 clips would overfit); labels by Claude from frame strips; one laptop; GPU timing excludes
frame decoding and the browser.
