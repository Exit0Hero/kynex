# Phase 6 acceptance criteria (frozen 10 Dec 2026, BEFORE any Phase 6 code was written)

Inputs (development-only, synthetic or Google tfjs-models test data at commit c731b9eb, Apache-2.0):
pose_1.mp4 (dance, 30 fps), pose_squats.mp4 (5 fps), asl_hand.25fps.mp4 (one hand, 25 fps, with Google's own
reference outputs asl_hand.full.json), hands.jpg (two hands), portrait.jpg (face), pose.jpg. No held-out data.

Model availability found before starting: MediaPipe hand_landmarker.task and face_landmarker.task are available,
unmodified per the npm package ptmaker-vision-models@1.1.0 (Apache-2.0; already pinned in the repo for pose_landmarker_lite).
RTMW (Hugging Face / OpenMMLab) and holistic_landmarker.task (storage.googleapis.com) are NOT reachable from this
session (network policy); they are not searched for on other hosts. P6.2 is therefore expected to be "not executed".

| ID | Criterion | Target |
|---|---|---|
| X1 | Schema | >= 130 unique identifiers; no duplicate ids; every id has region, side, parent, kind (detected / derived / estimated), coordinate system; counts reported per kind; correspondences never create a second identifier |
| X2 | Regional models execute | Hand and face models run in the browser (worker) on the development inputs; report load time, latency, memory |
| X3 | Hand agreement with Google's reference output (asl_hand) | detection on >= 90% of frames where the reference has a hand; median landmark distance <= 5% of hand size. NOT accuracy: both are model outputs |
| X4 | Primary protection | Lab "extended" mode keeps primary fps >= 85% of "core" mode on the same input and machine; primary inference p95 increase <= 25% |
| X5 | Fusion | hands attached to the pose side they belong to on >= 95% of frames where both are seen; no averaging across models; regional observations expire (<= 2 dispatch intervals or 500 ms); no depth invented for 2D points |
| X6 | Recording | Phase 5 recordings (kynex-movement-lab/1) still load, play and export; v2 recordings carry extended observations with provenance |
| X7 | Temporal | raw AND filtered peak rates reported side by side; the >500 deg/s Phase 5 peaks classified (genuine / sampling / jitter) with evidence; no clamping |
| X8 | Tests | all 488 existing tests still pass; new tests for every item in brief section 19 that is implemented |
| X9 | P6.13 recovery | any new candidate is evaluated only against a protocol registered first (corrected baseline: same 4 MediaPipe streams); Phase 5 E1 stays reported as "not a full pass" |

Anti-loop: at most two attempts per item; a failed item keeps its evidence, stays disabled, and work continues.
