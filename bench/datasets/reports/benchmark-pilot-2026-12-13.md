# Annotated dataset integration and anatomical benchmark: pilot (13 Dec 2026)

> **Status (2026-12-13, later): PROVISIONAL.** Units confirmed as cm by anthropometric ratio; the reconstruction convention is supported by bilateral squat symmetry but not proven. See `optical-benchmark-pilot-2026-12-13.md` section 5.

**Code:** `dev/kynex-integrated` d134364; engine code equals the accepted 42807af.
**Tools:** `tools/benchmark/` (schema, adapters, metrics with tests, pilot runner, person-tracking harness).
**Outputs:** `derived/ui-prmd/` (local only).
**Changes:** no camera algorithm was changed, no model was trained or downloaded, and no internet research was done.

## 1. Inventory (`inventory/inventory.json`, `tools/benchmark/inventory.py`)

The downloads are in `D:/dev/kynex-datasets/` itself; `incoming/` does not exist.

| | Files | Size |
|---|---|---|
| Complete | 86 | 44.5 GB |
| Still downloading (`.crdownload`; not used, not deleted) | 130 | 34.1 GB |

**Duplicates** (byte-identical, all kept and excluded from processing):
- CMU `.c3d` files: 136_07 (1), 136_08 (1), 13_29 (1), 42_01 (1)/(2)/(3), 76_10 (1);
- the COCO annotations zip (1);
- dataset_3d_with_angles (1).

| Dataset | Files | Content | Ground truth | Licence | Decision |
|---|---|---|---|---|---|
| **UI-PRMD** | Movements.zip, Reduced Data.zip | 10 exercises × 10 participants; Kinect skeleton (22 joints, 30 Hz) + Vicon (39 unlabelled positions, 100 Hz); correct and incorrect episodes; segmented-rep angles + scores | Kinect: depth-sensor skeleton, independent of MediaPipe, not gold standard. Vicon: optical, unmapped. Rep count: protocol (10 per episode) | ODC PDDL 1.0 (registry, verified) | **ACCEPTED** |
| CMU Graphics Lab mocap | *.c3d, *.avi, allc3d_1b.zip (807 c3d); ASF/AMC and AVI archives incomplete | optical markers (41–338 per file, 120 Hz, mm) | optical mocap (independent) | not in local files | QUARANTINED (reader validated) |
| AddBiomechanics-style .b3d | test-*.zip (56 b3d), loose b3d; train-*.zip incomplete | biomechanics trials | marker-based OpenSim fits | not in local files | QUARANTINED; also needs nimblephysics (not installed) |
| Marker vs markerless (01–04 zips) | 99 .trc, 294 .csv, OpenSim model, metadata xlsx | paired marker-based and markerless 3D | markers (independent) | name and licence not in the archive | QUARANTINED (no RGB) |
| Multi-view fitness, 7 exercises | 3,126 mp4 (7.6 GB) | 26 subjects, 3 views, good/bad | form labels only (no keypoints, no counts) | README has no licence | QUARANTINED (most valuable RGB set if licensed) |
| Upper-limb stroke rehabilitation video | 491 mp4 | patients | none documented | none; patient privacy terms unknown | QUARANTINED |
| DynTherapy | 1 csv | 33-landmark rows + class | landmarks are pose-model output: not ground truth | not documented | QUARANTINED |
| UCO PhyRehab2 | jsonl + json | rep start/end frames + scores; 3D joints with angles | human rep boundaries (no videos or landmarks locally) | not documented | QUARANTINED |
| Optical flow, silhouettes, segmentation | 5 zips × 2,160 mp4 | derived modalities | none | source unidentified | QUARANTINED |
| COCO 2017 annotations | 2 zips (duplicates) | annotations only, no images | manual 2D (unusable without images) | excluded by owner instruction | QUARANTINED |

Not present locally: KIMORE, REHAB24-6, COCO-WholeBody (none used).

All decisions are recorded in `registry.json`. Quarantined data was opened only to identify it, and to validate the C3D
reader on 4 CMU files (engineering, not evidence).

## 2. Unified schema and adapters

- `SCHEMA.md` (kynex-obs/1) covers the fields required: dataset, sequence, participant, split, exercise and its
  equivalence, camera and calibration, coordinates, units and whether they are verified, the dataset's own joint names,
  the mapping kind (equivalent / approximate / estimated), 2D and 3D keypoints, visibility and confidence, reps with
  provenance, labels, and licence.
- Originals are never modified. Data is read straight from the zips: nothing was extracted, so no extraction space was
  used, and nothing touched C:.

| Adapter | Status |
|---|---|
| UI-PRMD Kinect -> kynex-obs/1 and replay frames | **Working.** The converter was fixed (section 4.1) |
| C3D (Intel and DEC, integer and float, labels kept as markers, no joint mapping) | **Working** on 4 CMU files: 482–5,669 frames, 120 Hz, mm, 65–92 % valid marker samples. The declared frame count can exceed the data (handled). Int16 sentinel values are filtered at 32,000; one file still has outliers just below that, so a per-marker plausibility filter is needed before use |
| ASF/AMC | Not built: `allasfamc.zip` is incomplete (missing dependency) |
| TRC / markerless CSV / b3d | Not built: those datasets are quarantined (and b3d needs nimblephysics) |

## 3. Metrics (`metrics.mts`; 5 known-value tests pass)

- **2D:** normalised error and PCK (missing annotations excluded, not counted wrong).
- **3D:** MPJPE, absolute and root-aligned reported separately; the tests confirm alignment does not hide a scale error.
- **Angles:** acos-clamped joint angle, with null for degenerate segments; mean absolute angle error.
- **Stability:** limb-length CV; stationary periods taken from the REFERENCE trajectory (never from the prediction), so
  fast genuine movement is not counted as jitter; jitter.
- **Tracking:** availability, gaps and mean gap length.
- **Repetitions:** one-to-one matched precision and recall, and count error.

**Not computable in the pilot.** No accepted dataset has RGB video together with independent 2D/3D landmarks. So these
were not measured: 2D landmark error and PCK, MPJPE, camera joint-angle error, camera jitter, and heel/toe accuracy.

## 4. Pilot: UI-PRMD (accepted), 3 exercises × 10 participants

- **Splits:** participants s01–s07 are development; s08–s10 are held out (frozen before any result).
- **No tuning:** nothing was tuned on any result.
- **What this tests:** skeleton replay bypasses the camera, the pose model and its errors. It tests MOVEMENT LOGIC
  against an independent skeleton (your Example C), not camera accuracy.

### 4.1 Mapping and synchronisation findings (the most important result)

1. **Our earlier UI-PRMD mapping was wrong.**
   - The Kinect "positions" are constant bone offsets in the parent's local frame. The real skeleton needs forward
     kinematics with the Angles file.
   - First pilot run, without FK: the arm was frozen at 98–101° in every sequence.
   - With FK (Euler YXZ, offsets rotated by the parent's frame), chosen by plausibility among 4 variants: abduction moves
     18–180°, the other arm stays at the side, knees are straight while standing, and the deep-squat knee reaches 60–90°.
   - Documented in `ui-prmd/MAPPING.md`. The convention is unverified.
2. **Units are inferred as cm, not mm** (head to toes 139–188 units). Millimetre metrics are not reported.
3. **The side-view converter defect:** it projected the image side-on but left the 3D world skeleton facing the camera.
   The engine then rejected 894 of 945 frames as the wrong view. Fixed by rotating the world 90°; the front-view
   sequences were byte-identical before and after.
4. **Timestamps:** 30 Hz, synthesised as i/30 s. Positions and Angles rows match in every file.
5. **Reproducibility:** two full runs gave byte-identical results for all unchanged sequences (20/20).

### 4.2 Reference quality (Kinect, independent of MediaPipe)

- **Limb-length CV**, median across 30 sequences:
  - still: 0.7–2.0 % (upper arm 0.7–1.7 %, thigh 0.8–1.3 %, shin 1.0–1.2 %);
  - moving: 3.3–6.3 %.
- The reference itself is noisier during movement. A Kynex error smaller than about 5 % of limb length cannot be judged
  against it.

### 4.3 Movement logic vs the protocol count (10 reps per episode)

| Exercise (view) | Split | Experimental: exact / mean abs. count error | Original: exact / mean abs. count error |
|---|---|---|---|
| Shoulder abduction (front) | dev (7) | 7/7, 0.0 | 7/7, 0.0 |
| | held out (3) | 3/3, 0.0 | 3/3, 0.0 |
| Squat (front) | dev (7) | 6/7, 0.1 (one 9) | 2/7, 6.6 (mostly partial) |
| | held out (3) | 2/3, 3.0 (s08: 1 full + 5 partial) | 0/3, 7.0 |
| Sit-to-stand (side) | dev (7) | 0/7, 2.7 (9,8,9,6,2,8,9) | identical |
| | held out (3) | 1/3, 4.3 (0, 7, 10) | identical |

Interpretation, limited to logic on idealised skeletons:
- the experimental squat logic is much closer to the protocol count than the original (the original classes most
  deep-squat reps as partial);
- abduction is perfect for both engines;
- **sit-to-stand under-counts in BOTH engines.** This is a candidate engine finding to investigate on the development
  split only, with the held-out split untouched.
- The label is the protocol count, not a per-file annotation, so a participant who did a different number would show as
  an error here.

### 4.4 Person-tracking layer (live experimental code)

- **Run:** `subject-continuity.ts` (continuity policy) on all 30 sequences, one candidate per frame.
- **Result:** 25,786 frames, **100.00 % delivered**. The layer never drops a lone genuine person here.
- **Not measured:** identity switches, multi-person rejection and re-acquisition accuracy. That needs multi-person data
  with identity labels; none is available.

## 5. Tracking limitations identified

- The pilot cannot measure RGB camera accuracy: no accepted dataset pairs RGB video with independent landmarks.
- UI-PRMD's FK convention and units are inferred, and the reference is noisy while moving (CV 3–6 %).
- The two converter defects (missing FK; side-view world orientation) would have produced false conclusions:
  - our 12 Dec UI-PRMD mapping would have frozen the skeleton;
  - side-view exercises would have appeared to be never counted.

## 6. Missing data and incompatible annotations

- Incomplete downloads (130 files: CMU all*.zip including ASF/AMC and AVI, b3d train set, part of the b3d test set).
- No labels for the Vicon positions.
- No licences for every non-UI-PRMD dataset.
- The 2D-only COCO annotations have no images.
- DynTherapy landmarks are model output, not truth.
- UCO PhyRehab2 rep boundaries have no matching video or landmarks locally.

## 7. Recommended next steps

1. **Owner:** confirm licences for the four highest-value quarantined sets, in this order:
   1. the multi-view fitness videos (RGB, squat, biceps curl, shoulder, 3 views);
   2. the marker vs markerless set (paired 3D truth);
   3. CMU (optical mocap; its AVI videos may be pairable with C3D);
   4. UCO PhyRehab2 (human rep boundaries).
   The multi-view set plus our own labelled phone recordings is the only route to RGB accuracy metrics.
2. **Engine (development split only):** investigate the sit-to-stand under-count, which happens in both engines.
   Criteria first, as usual.
3. **UI-PRMD:** extend to its other exercises (hurdle step, lunges, straight-leg raise, shoulder extension, scaption)
   where a Kynex equivalent exists. Also use the Reduced Data scores for form-quality checks.
4. **Missing camera pieces:** RGB accuracy needs synchronised video plus independent landmarks. The cheapest source is
   our own recordings with an observer count (RECORDING-PROTOCOL.md). Multi-person identity benchmarks need recordings
   with a labelled second person.
5. **Downloads:** finish them only for accepted datasets. C: has 0.4 GB free.
