# Independent optical benchmark — pilot (2026-12-13)

Status: **harness established; Kynex itself not yet measured.** Development participants only.

## 1. Licences and registry (`registry.json`, checked 2026-12-13)

| Dataset | Match to official release | Status |
|---|---|---|
| Marker vs markerless (Zenodo 18399031, CC BY 4.0) | MD5 of all 4 archives equals the published values | ACCEPTED |
| UCOPhyRehab++ (Zenodo 17935737, CC BY 4.0) | MD5 of `dataset_3d_with_angles.json`, `ucophyrehab2_data.jsonl`, `samples.zip` equal | ACCEPTED (these 3 files only) |
| Multi-View Fitness (Mendeley kgbb3yn47p/3, CC BY 4.0) | README content matches (26 subjects, 7 exercises, 3 views); version 3 not provable locally | ACCEPTED |
| CMU Mocap | file naming matches; no direct resale of the data | ACCEPTED (movement logic only) |
| AddBiomechanics | licence accepted; `.b3d` needs nimblephysics (not installed); per-dataset LICENSE files unchecked | ACCEPTED_NOT_USABLE |
| Upper-limb stroke video, DynTherapy | title only, no README inside the archive | QUARANTINED (licence known, archive not content-matched) |
| `of_*`, `sils*`, `semantic_segmentation` | probably UCO derived modalities; no published MD5 | QUARANTINED |
| COCO, REHAB24-6, KIMORE, `.crdownload` files | — | QUARANTINED / not used |
| Extreme Keypoints (CC0) | not downloaded | — |

## 2. What the OptiTrack release actually contains

- `02`: OptiTrack TRC, 120 Hz, 39 surface markers (Plug-in-Gait style), metres, 21 participants (not every participant has every exercise; P3 has no squat).
- `03`: **YOLOv8 COCO-17 2D keypoints** (pixels) from the smartphone, front + side views.
- `04`: the publisher's cleaning and extraction scripts plus an OpenSim model. **No smartphone RGB video, no camera calibration, no synchronisation file or documented offset.**

**Blocker:** without the RGB video, Kynex's pose model cannot be run on this dataset. Every camera-side number below measures the **publisher's YOLOv8**, not Kynex. It validates the harness, which takes Kynex output as soon as RGB video is available.

## 3. Method (`tools/benchmark/adapter_optitrack.py`)

- **Split (frozen today):** participants 1–14 dev, 15–21 held-out; the script refuses held-out IDs. Pilot: P1–P5, squat and lunge, side view.
- **Mapping (all approximate):**
  - Hip: optical uses the Harrington 2007 regression from the four pelvis markers; YOLO uses its hip keypoint.
  - Knee: optical uses the lateral-epicondyle marker; YOLO uses its knee.
  - Ankle: optical uses the lateral-malleolus marker; YOLO uses its ankle.
  - Knee flexion = 180° − angle(hip, knee, ankle).
  - Optical is 3D; YOLO is a 2D side-view projection.
- **Synchronisation:** not documented, so it is **estimated**:
  - the optical knee-flexion signal is resampled to the video clock and cross-correlated with YOLO (lag ±30 s);
  - 30 fps (publisher's figure) and 60 fps are both tried, because some videos run twice as long;
  - a sequence is accepted only if r ≥ 0.8 and the lags from the first and second halves agree within 2 frames (this catches clock drift).
  - The gate is a pilot benchmark rule, not a camera threshold.
- **Not computed:**
  - absolute 3D error: YOLO is 2D and there is no calibration;
  - aligned 3D error;
  - 2D error against projected optical points: no camera model.
- **Reproducibility:** two full runs produced byte-identical output (MD5 `ba2096b9…`).

## 4. Results (YOLOv8 side view vs OptiTrack; dev P1–P5)

Columns: knee-flexion error in degrees, written as MAE / bias / p50 / p90; peaks matched / optical peaks, with mean timing error; YOLO coverage at confidence ≥ 0.5; optical bone-length CV.

| Participant | Exercise | Leg | Sync | Knee-flexion error ° | Peaks | YOLO coverage | Optical bone CV |
|---|---|---|---|---|---|---|---|
| P1 | Squat | L | rejected (60 fps, lag -0.15 s, r 0.99, halves -11/-7) | not reported | 37/37, — ms | 0.998 | thigh 0.0401, shank 0.0189 |
| P1 | Lunges | L | ACCEPTED (30 fps, lag -0.033 s, r 0.834, halves -2/-1) | 14.77 / -10.44 / 13.85 / 26.79 | 64/71, 92.7 ms | 1.0 | thigh 0.0261, shank 0.0192 |
| P2 | Squat | R | ACCEPTED (30 fps, lag -0.067 s, r 0.988, halves -2/-2) | 14.26 / -14.26 / 13.51 / 24.36 | 60/60, 13.9 ms | 1.0 | thigh 0.0462, shank 0.0844 |
| P2 | Lunges | L | rejected (60 fps, lag 29.567 s, r 0.179, halves -1087/-938) | not reported | 29/35, — ms | 0.993 | thigh 0.0188, shank 0.0297 |
| P3 | Squat | — | — | — | — | — | no TRC in release |
| P3 | Lunges | R | ACCEPTED (30 fps, lag 0.5 s, r 0.895, halves 15/15) | 8.08 / -3.25 / 6.95 / 15.83 | 27/30, 102.5 ms | 1.0 | thigh 0.0432, shank 0.0281 |
| P4 | Squat | L | ACCEPTED (30 fps, lag 0.133 s, r 0.992, halves 4/4) | 7.8 / -7.78 / 7.77 / 13.07 | 59/59, 19.2 ms | 1.0 | thigh 0.0788, shank 0.0248 |
| P4 | Lunges | L | rejected (30 fps, lag 0.8 s, r 0.75, halves 24/25) | not reported | 56/58, — ms | 0.999 | thigh 0.0386, shank 0.024 |
| P5 | Squat | R | ACCEPTED (30 fps, lag 0.133 s, r 0.988, halves 4/4) | 8.16 / -8.04 / 7.85 / 15.31 | 56/57, 23.2 ms | 1.0 | thigh 0.0541, shank 0.0415 |
| P5 | Lunges | R | rejected (30 fps, lag -2.667 s, r 0.565, halves -78/-81) | not reported | 29/33, — ms | 1.0 | thigh 0.0235, shank 0.0289 |
- **Sync:** 5 of 9 sequences pass the gate (3 squat, 2 lunge). The 4 rejected ones are reported, not used:
  - P1 squat drifts between halves even at 60 fps;
  - P2 lunges' video is about 24 s shorter than the optical recording;
  - P4 and P5 lunges fall below r 0.8, possibly because lunges alternate legs.
- **Accepted sequences:**
  - Knee-flexion MAE 7.8–14.8°, p90 13–27°.
  - **Bias is always negative (−3 to −14°):** the 2D estimate under-reads flexion. The likely causes are 2D projection versus 3D, surface markers versus joint centres, and the regression-estimated hip centre; this pilot can't separate them.
  - Rep-peak timing error is 14–23 ms for squats and 93–103 ms for lunges.
  - **Optical reference noise:** thigh and shank lengths vary 1.9–8.4 % (CV) within a recording. That is high for rigid segments and comes from skin markers and the regression hip centre. Errors smaller than a few degrees can't be resolved with this mapping.

## 5. UI-PRMD (pilot results remain **provisional**)

- **Units: cm, now supported.** On dev s01–s07, thigh/height is 0.22–0.25 (the anthropometric reference is about 0.245), stature 151–188, thigh 36–45, shank 37–41.
- **Reconstruction convention: supported, not proven.**
  - On the bilateral squat, left and right knee flexion correlate at r 0.83–0.985, with plausible ranges of 0–~105°.
  - Some extreme right-knee peaks are implausible: 135° for s05 and 151° for s06.
  - There is no labelled local reference to prove the convention.
- Held-out s08–s10 untouched; sit-to-stand logic unchanged.

## 6. Missing or incompatible

- OptiTrack: no RGB, no calibration, no documented sync; markers are on the skin, not at joint centres; no medial knee or ankle markers, so joint centres can't be reconstructed.
- UCOPhyRehab++: original RGB not included or covered; only derived modalities.
- Multi-View Fitness: RGB video with good/bad form labels only; no positions or rep counts.

## 7. Recommended next steps

1. **Run Kynex on paired RGB.**
   - Either obtain the smartphone RGB video for Zenodo 18399031, if the publisher releases it under the same terms, or
   - run Kynex's pose model offline on the Multi-View Fitness videos, for viewpoint and robustness metrics only.
2. **Run the same harness on the Kynex output.** Expect the same mapping biases; compare Kynex against YOLO on identical frames.
3. **UCOPhyRehab++ angles:** the next independent angle reference. It is a 3D-with-angles JSON; check whether its frames can be tied to any locally available image modality.
4. **Separate the bias sources** with an optical-only projected-2D analysis (project the optical markers onto a fitted sagittal plane).
