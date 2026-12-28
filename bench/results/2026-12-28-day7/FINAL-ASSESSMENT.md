# Kynex camera: final sprint assessment (28 Dec 2026)

For the project head. Evidence tiers in brackets: SYNTHETIC (computer-made movement), RECORDED (real videos replayed
through the engine), PHONE (measured on the owner's phone), CLINICAL (checked against a clinical instrument; **none
exists**).

## 1. Bottom line
The camera is clearly better than the original Kynex camera at not inventing reps and at counting squats and lunges,
and it is stable and fast on the one phone tested. It is **not ready for unsupervised patients**. It could be ready for
a **supervised clinical beta** once the four blockers in section 7 are closed. No figure here is a clinical
measurement.

## 2. Improvements this sprint (before → after)
| Area | Before | After | Tier | Status for patients |
|---|---|---|---|---|
| Invented reps on no-exercise videos | 2 (original) | 0 | RECORDED | on |
| Squats/lunges counted exactly (65 clips) | 8 of 23 (original) | 15 of 23 | RECORDED (includes dev clips) | on |
| Reps found, simulated suite | 95.4 % | 98.8 % | SYNTHETIC | on |
| Peak depth error, simulated | 2.9 / 11.6 deg | 1.7 / 7.5 deg | SYNTHETIC | on |
| Skeleton shake on phone (one-person mode) | 0.0152 | 0.0021 (about 7x steadier) | PHONE | on |
| Phone frame time | 55.8 ms | 32.8 ms | PHONE | on |
| Left/right leg swaps creating false reps (H13) | 30 false reps, 5.1 % wrong side | 0, 0.0 % | SYNTHETIC | **built, off** (phone check needed) |
| Side-view squat faults that cannot be judged (D-FORM-2) | reported as "no fault" | reported as "not assessed" | SYNTHETIC + RECORDED | built, off |
| Reacquired person's baseline (gap fix) | - | passed | SYNTHETIC | built, off |
| Legs drawn on the wrong side (display only) | 15 swaps in lunges | 3 | RECORDED (phone files) | test accounts only |
| Wrong person measured (composites) | 196 frames | 196 (fix failed twice) | RECORDED composites | **open risk** |

## 3. Real-device performance (PHONE, one phone: Adreno 740, Chrome; quoted from 25 Dec)
About 33 ms per frame, 19 results a second, about 40 ms from camera to result, no slow-down over 6 minutes. Not
measured: battery, heat and memory over 30 minutes; any second phone; any low-end phone.

## 4. Exercise-specific accuracy (what the evidence supports)
- **Squat:** the best-evidenced exercise; still misses whole clips (dr-squat-10, -12, -13 on the locked set).
- **Forward lunge:** 5 of 6 clips exact (RECORDED); left/right side labels unreliable without the H13 fix.
- **Glute bridge, shoulder abduction:** exact on the few labelled clips (2 and 1).
- **Shoulder flexion:** 2 of 3 clips exact; one clip regressed versus the original.
- **Calf raise:** 0 of 6 on the only labelled clip, every engine; calf counting is not usable yet.
- **Neck, side bend, back extension, sit-to-stand:** simulation only; no labelled real clips.
- **Range of motion:** no angle has been compared with a goniometer; angles near the edge of the allowed camera view
  read about 60 % of the true value (SYNTHETIC).

## 5. Comparison with the original Kynex camera
Same videos, same landmarks: fewer invented reps (2 → 0), more exact counts (8 → 15 of 23; on the 8-clip locked set
3 → 3 exact, total error 23 → 19), more reps found in simulation (95.4 → 98.8 %). Worse on 2 clips (one squat, one
shoulder flexion). One-person mode is much steadier and faster on the phone.

## 6. Comparison with TrueMotion (Hinge Health), public material only
Kynex does not claim equivalence. What Hinge Health itself publishes (company blogs, May 2025 to Mar 2026):
- 3D pose with 37 keypoints (later "100+ landmarks"), on the phone, 47 frames a second on a Pixel 3, rep counting,
  form feedback and range-of-motion "Movement Analysis"; its own detector-tracker in place of a separate detector.
- Its accuracy test is company-run and not peer reviewed: 5 people, 34 exercises, motion-capture reference; the
  numbers are given only as a chart image. No rep-count accuracy, goniometer test, multi-person handling or FDA status
  for TrueMotion is published.

| | TrueMotion (claimed by the company) | Kynex (measured here) |
|---|---|---|
| Model | own 3D model, about 4 M parameters | Google MediaPipe Full, 33 points |
| Phone speed | 47 fps, Pixel 3 | about 19 results/s on a newer phone (browser-capped) |
| Accuracy evidence | 5-person motion-capture study (company) | none against a clinical reference |
| Rep counting | claimed, no figures | measured on 65 real clips and 2,160 simulated |
| Wrong-person safety | not published | known open risk |

A fair reading: TrueMotion has a purpose-built 3D model and a reference study; Kynex has neither yet.

## 7. Supervised clinical beta: blockers
1. **Wrong-person measurement (H1):** a second person crossing the patient can be measured as the patient. Both fixes
   failed; supervision (only the patient in view) is the mitigation. Needs real two-person recordings.
2. **No clinical reference:** no angle checked against a goniometer; ROM must be shown as indicative only.
3. **Physiotherapist review** of fault limits and exercise doses (never set by engineering).
4. **Owner's phone checks** of the built-but-off fixes (`?camlr=1`, `?camsu=1`, `?camrr=1`) and the leg-label display.

## 8. Further production blockers
- Thin labelled real data: 8 locked-set clips; calf raise has 1; several exercises none.
- Only one phone measured; no battery or 30-minute heat test.
- Real low-light and distance footage not tested (simulated proxies only).
- Detector licensing grey (COCO-trained) if a detector is ever added.
- Render staging not set up; PR #60 not merged (waits for the owner's approval).
