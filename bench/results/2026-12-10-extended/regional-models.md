# Phase 6 regional models on development inputs (10 Dec 2026)

Models: MediaPipe Hand Landmarker and Face Landmarker (task bundles unmodified per ptmaker-vision-models@1.1.0, Apache-2.0), running in the app's regional worker, CPU (XNNPACK), headless Chrome on the 2-core sandbox (NOT a phone). RTMW and Holistic: not executed (assets unreachable).

## Hand model vs Google's reference output (asl_hand, one hand, 360x628) and robustness sets

Reference = Google's expected output for this video (a model output: agreement, not accuracy). Error = landmark distance / reference hand-box diagonal. 'Visible' = frames where the reference hand is inside the image.

| Set | Frames | Hand visible | Detected (of visible) | False detections (hand out of frame) | Median error | p95 error | Handedness label stable | Median hand size px | Kept by the size rule (>= 40 px) | Infer med / p95 ms |
|---|---|---|---|---|---|---|---|---|---|---|
| asl | 325 | 325 | 325 (100.0%) | 0 | 1.7% | 4.4% | 100.0% | 178 | 325 | 57.3 / 71.4 |
| asl-occl | 65 | 65 | 65 (100.0%) | 0 | 8.7% | 34.7% | 95.4% | 168 | 65 | 61.0 / 78.9 |
| asl-blur | 65 | 65 | 65 (100.0%) | 0 | 1.9% | 5.1% | 100.0% | 180 | 65 | 59.5 / 79.2 |
| asl-scale50 | 65 | 65 | 65 (100.0%) | 0 | 1.8% | 4.4% | 100.0% | 92 | 65 | 57.7 / 69.1 |
| asl-scale25 | 65 | 65 | 50 (76.9%) | 0 | 2.2% | 6.9% | 100.0% | 44 | 40 | 58.8 / 67.1 |
| asl-scale12 | 65 | 65 | 0 (0.0%) | 0 | NaN% | NaN% | – | – | 0 | 32.0 / 39.7 |
| asl-exit | 65 | 38 | 31 (81.6%) | 0 | 1.9% | 7.9% | 100.0% | 168 | 31 | 42.0 / 66.3 |

## Hands crossing (hands.jpg: right hand slides across the left, 24 frames, full frame, numHands 2)

Two hands detected on 24/24 frames, one on 0, none on 0; the two labels differ on 0 of the two-hand frames; the static hand's handedness label changed 2 times. In the app, body tracking decides the side (pose wrists); without a body (close-up) the label is used and a duplicate side is rejected (unit-tested).

## Whole-body development videos: primary pose + regional models through the fusion graph

Hands and face are cropped around this person's pose landmarks (ROI), then attached by the graph (hand on a pose wrist within 0.8 forearm; face nose within 0.5 shoulder width), size rules applied (hand >= 40 px diagonal, eye distance >= 14 px). 'Unique detected now' counts identifiers, never a point twice.

| Run | Frames with a body | Hands attached (L / R, % of body frames) | Too small | Rejected (not this person) | Handedness label agreed with pose side | Face attached | Face too small | Unique detected identifiers per frame (median / max) | of which beyond the 33-point pose model (median / max) | Hand-wrist vs pose-wrist (median px) | Face-nose vs pose-nose (median px) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| pose1-both-roi | 120 | 93 / 97 (77.5% / 80.8%) | 190 | 5 | 67.9% | 115 (95.8%) | 82 | 33 / 52 | 0 / 19 | 5.3 | 2.0 |
| squats-both-roi | 65 | 48 / 60 (73.8% / 92.3%) | 0 | 3 | 92.6% | 65 (100.0%) | 0 | 86 / 86 | 53 / 53 | 7.6 | 5.9 |
| pose1-hand-full | 120 | 0 / 0 (0.0% / 0.0%) | 0 | 0 | – | 0 (0.0%) | 0 | 33 / 33 | 0 / 0 | – | – |

## Stills (full frame, no body crop)

- hands.jpg: 2 hand(s) (Left 0.97, Left 0.96); face not found
- portrait.jpg: 0 hand(s) (none); face found (matrix yaw 1.9°, pitch 3.9°, roll 0.9°)
- pose.jpg: 0 hand(s) (none); face not found

## Cost (sandbox CPU, headless Chrome, not a phone)

| Run | Model load ms | Regional infer med / p95 ms | Primary infer med / p95 ms | Peak browser RSS MB | JS heap MB |
|---|---|---|---|---|---|
| stills-both | mp-hand 328, mp-face 224 | 81.6 / 297.2 | – / – | 973 | 5 |
| asl-hand-full | mp-hand 339 | 57.3 / 71.4 | – / – | 1331 | 6 |
| pose1-hand-full | pose 314, mp-hand 199 | 31.1 / 38.2 | 38.2 / 42.9 | 1328 | 16 |
| pose1-both-roi | pose 293, mp-hand 185, mp-face 165 | 57.8 / 119.6 | 38.4 / 47.2 | 1398 | 21 |
| squats-both-roi | pose 272, mp-hand 172, mp-face 155 | 84.7 / 125.6 | 41.7 / 50.7 | 1478 | 20 |
| pose1-primary-conc | pose 310 | – / – | 38.2 / 42.0 | 1217 | 16 |
| pose1-primary+both-conc | pose 280, mp-hand 177, mp-face 125 | 59.4 / 133.7 | 39.0 / 60.1 | 1384 | 18 |

Primary-model degradation, worst case (regional models dispatched whenever idle, hands + face, 30 fps cadence): median 38.2 -> 39.0 ms (2.1%), p95 42.0 -> 60.1 ms (43.1%). The live scheduler uses 200-300 ms intervals and backs off when the primary's frame gap rises; the live Lab measurement (end-to-end fps) is the criterion X4 reading.
