# Phase 2 baseline: frozen cases and definitions (6 Dec 2026)

Written and committed **before** any of these runs; follows the approved protocol in CAMERA_ROADMAP.md.
Evidence label: RECORDED VIDEO (desktop Chromium, GPU, the real Kynex session screen on the compiled build,
recording supplied as the camera). Physical-phone results are reported separately.

## Cases (dev split only; validation and test persons are not used)

| Case | Recording | sha256 |
|---|---|---|
| F2 | mendeley:subject_002_squat_good_front | ebd2ea52a0f15d576114a88fe2b6dfee31f10d6e8eee9f5824aedd4264a62d18 |
| F3 | mendeley:subject_003_squat_good_front | a1c3568c574a3eb818c2323e1bfee31647d9d6627baccde584dbd56678b78648 |
| F4 | mendeley:subject_004_squat_good_front | e74ee0a6aaf9deb1bcb1614f8fbcca1553bf216bec045f0d443c3d3ae67e21fc |
| S2 | mendeley:subject_002_squat_good_side | 62d4c84c1b61e1456a576a8bff3ac7caccf08a5ca9b01a6c467a0cfd8afb1bc8 |

Mendeley dataset kgbb3yn47p v2 (CC BY 4.0). These persons were seen during development: development evidence,
not independent validation. Chosen by rule (squat, the Kynex exercise in this dataset; the first three dev persons after
001, which was used for development runs; one side view), not by looking at results.

## Input (labels by construction, no manual labelling)

`experiments/phase2/make_input.py` in the private research repo rebuilds each recording as a 15 fps 360x640 fake camera:

| Interval | Input seconds | Content | Expected guidance |
|---|---|---|---|
| S | 0-10 | first frame repeated: stationary | no warning once the skeleton is shown |
| M | 10-25 | clip 0-15 s | no warning |
| C | 25-30 | clip 15-20 s shifted down by 45% of the height: lower body out of frame | out-of-frame warning |
| R | 30-35 | clip 20-25 s | recover, no warning |
| B | 35-39 | uniform grey: nobody in view | "can't see you" warning |
| R2 | 39-end | clip 25 s to end | recover, no warning |

Assumption, not verified by a human: the whole body is visible in the unshifted clip (dataset recording set-up).

## Runs

Per case: Original, Experimental, Original, Experimental, Original, Experimental (3 paired repeats). Same build, same
browser, same input, same account flow (extra session, squat, Start, 48 s, Stop). Every run is reported; a run is only
excluded if the harness fails to start the camera, and that is reported with the reason.

## Definitions

- **Input time** of a processed frame = its camera capture time (`requestVideoFrameCallback` `captureTime`) minus the
  moment the camera stream opened (`stream` event). 0.5 s around every interval boundary is excluded (timing uncertainty);
  frames after the input's end (the fake camera loops) are excluded.
- **Body height** = median over M of mean ankle height minus nose height (raw model output), image coordinates.
- **Alignment with the real body:** not measured: there is no independent annotation, and the developing agent may not
  produce one. Reported instead, labelled as such: distance between the drawn (smoothed) and raw model landmarks for hips,
  knees, ankles, wrists and shoulders over M, R and R2 (median and p95, % body height), plus mirror-mapping observations.
- **Availability:** S, M, R and R2 split into 1/15 s slots (one per source frame). A slot is available if a processed frame
  whose input time falls in it has a pose. Reported over all eligible slots including start-up, and excluding start-up
  (before the first drawn skeleton). **Dropouts:** contiguous unavailable runs; count and durations.
- **Stationary jitter:** in S from 5.0 to 9.5 s, RMS displacement of each tracked landmark around its mean, for raw and
  drawn landmarks, % body height; median across landmarks and the largest.
- **Latency (browser proxy, not physical end-to-end):** capture time to skeleton drawn on the canvas, median and p95;
  model inference time; delay of the drawn skeleton behind the raw model output (cross-correlation of hip, knee and wrist
  height over M). Screen refresh after drawing is not measured (up to about 17 ms at 60 Hz, an ESTIMATE).
- **Framing guidance:** a warning is an out-of-box placement event or the "can't see you" state (1.5 s without a pose).
  False warning: a warning starting in S (after the first skeleton), M, R or R2. C: time from C start to the first warning
  (or missed), and from C end to placed again. B: time from B start to "can't see you", and from B end to skeleton back and
  placed again.

Numerical pass thresholds are proposed after this baseline, before any change, for owner approval.
