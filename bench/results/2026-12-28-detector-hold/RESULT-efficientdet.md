# Detector identity hold with EfficientDet-Lite0: FAILS DH-2 and DH-3. Not integrated (29 Dec 2026)

Rules frozen before any run: `CRITERIA-efficientdet.md` (79dedf8). Only the detector changed; hold rules untouched.
Evidence: RECORDED VIDEO (real MediaPipe and real detector boxes on 21 pasted two-person composites and 65 real
single-person clips; truth by construction for composites, human count labels for clips). **No real two-person
recording exists**, so none of this is validation of real two-person safety.

## 1. Three-way comparison on identical scenarios
| Rule | Patient camera today (no hold) | NanoDet hold | EfficientDet hold | Limit |
|---|---|---|---|---|
| DH-2 wrong-person frames measured, outside swaps | 196 | 21 | **22** | ≤ 19 |
| DH-2 reps involving the wrong person, outside swaps | 0 | 0 | 0 | 0 |
| Same-spot swaps (frames / wrong reps) | 210 / 1 | 210 / 1 | 210 / 1 | report |
| DH-3 real clips exact (of 36) / total error | 28 / 24 | 27 / 35 | **23 / 47** | ≥ 28 / ≤ 24 |
| DH-3 single-person clips with unchanged count | - | 96.8 % (61/63) | **85.7 % (54/63)** | ≥ 97 % |
| DH-3 composites alone / background / reflection | - | equal / B 4 → 2 / A 2 → 0, B 4 → 1 | same as NanoDet | no loss |
| False reps on 14 no-exercise clips | 0 | 0 | 0 | - |
| Locked set (8 labelled) exact / error | 3 / 19 | 3 / 24 | 3 / 24 | report |
| DH-4 recovery after the other person leaves (median) | - | 0.6 s | 0.6 s | ≤ 2 s |

**Verdict: FAIL** (DH-2 and DH-3). EfficientDet paused 9 single-person clips wrongly, mostly lunges (dr-lunges-7, -8,
-12, -13; dr-shoulder-flexion-5 3 → 0; dr-squat-8 6 → 3), where NanoDet paused 2. Per-clip holds:
`efficientdet-real-clip-holds.txt`.

> **Correction, 2 Jan 2027** (`bench/results/2027-01-01-extraction-integrity/AUDIT.md`): the boxes of 23 of the 69 real clips (2,804 of 24,016 pictures) came from another video. With each video's own pictures: **26 of 36 exact, error 38; 60 of 63 unchanged (95.2 %)**; 3 clips paused wrongly, not 9 (squat-1 1 → 0, squat-7 5 → 0, squat-8 6 → 3), and no lunge. Every DH-3 limit is still missed, and DH-2 (22, limit 19) came from a safe tool, so the verdict stays FAIL. "Much worse than NanoDet on real clips" is withdrawn: the two are close.


## 2. The 22 wrong-person frames (WRONG_LOG in `adaptive-replay.ts`)
| Scenario | Frames | Cause |
|---|---|---|
| Slow walk across, same-size walker (walker set) | 7 | 2 not yet detected; 5 boxes present but discounted after the pose model moved to the walker |
| Slow walk across (walker set) | 6 | 3 not yet detected; 3 discounted |
| Fast walk across (A) | 4 | not yet detected (boxes merged, 3-frame delay) |
| Larger newcomer beside (A) | 4 | discounted: the patient's box lay inside the larger person's box ("oversized box" rule) |
| Overlap (A) | 1 | not yet detected |
In all: 10 frames detection latency, 12 frames the frozen box rules.

## 3. Why the detector went from about 30 ms to 66-140 ms per frame
- **Power:** Windows logged a power-source change at 23:37:38 on 28 Dec, the moment the timings jumped. The laptop then
  ran on battery in Armoury Crate "Silent" mode (processor performance about 115 % of base vs about 197 % on the
  charger in Turbo).
- **Standby:** Modern Standby from 23:41:53 to 00:17:32; one clip took 2,163 s across it.
- **Contention:** two recorders shared the processor later on.
- **Not the detector:** on the charger in Turbo, with nothing else recording, it ran at a median of 32-33 ms, no
  upward drift across clips. Allocation was not a factor either: JS heap 20-33 MB throughout. Boxes do not depend on
  speed, so the accuracy results above are unaffected.

## 4. Laptop performance, charger + Turbo, nothing else recording (29 Dec, 01:13-01:15)
Headless Chrome; pose model = the app's Pose Landmarker Full, 1 person, GPU; detector EfficientDet-Lite0 int8 on CPU;
3 real clips, 187-300 frames each. Raw: `perf-turbo-pipeline-cost.txt`. Evidence: INTEGRATION (laptop, not phone).

| | Pose only (patient camera) | Pose + detector every frame | Pose + detector every 6th frame |
|---|---|---|---|
| Pose model, p50 / p95 / p99 | 8.3-9.1 / 10.6-11.8 / 13.1-14.3 ms | 10.4-11.5 / 12.6-18.9 / 15.8-21.2 ms | 9.0-10.0 / 11.4-13.0 / 14.8-15.8 ms |
| Detector, p50 / p95 / p99 | - | 31.8-33.0 / 36.3-38.0 / 42.8-46.2 ms | same per run |
| Main-thread time per frame, p50 / p95 / p99 | 8.3-9.1 / 10.6-11.8 / 13.1-14.3 ms | **42.4-44.6 / 48.7-52.3 / 54.8-60.8 ms** | 9.5-10.5 / 41-45 / 47-51 ms |
| Frames per second the pipeline can sustain | about 100 | **about 22** | about 61 |
| Skeleton landmarks | reference | identical | identical |
| JS heap | 21-22 MB | 21-33 MB | 20-33 MB |

During the run: processor utility median 10.6 % (max 22 %) of 24 threads, performance 185 % of base; GPU 3D median
20 % (max 59 %). Benchmark Chrome memory rose by about 2.8 GB, but most of that is the 300 decoded frames the test
keeps in memory, not the pipeline.

- **End-to-end camera latency** cannot be measured offline. Processing adds about 9 ms per frame today and about
  43 ms with the detector on every frame; at 30 fps a 43 ms step no longer fits the 33 ms frame budget, so frames
  would be dropped or delayed. On the phone (PHYSICAL, 25 Dec, quoted) capture-to-result is about 40 ms in one-person
  mode; the detector's phone cost is unmeasured.
- **Silent vs Turbo:** Turbo on the charger: detector 32-33 ms. Silent on battery: 56-140 ms (also confounded by
  contention and standby). Silent on the charger was not measured (it needs the power mode switched).

## 5. Status
Both detectors stay bench-only and unwired; the patient configuration is unchanged. Scheduled/triggered detection also
failed (`RESULT-schedule.md`); licence findings in `LICENCES.md` (Apache-2.0 weights, COCO data, model card warns
against safety-critical use such as medical imaging without domain-specific fine-tuning).
