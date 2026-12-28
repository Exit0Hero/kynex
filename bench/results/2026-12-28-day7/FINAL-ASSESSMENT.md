# Kynex camera: final sprint assessment (28 Dec 2026, updated 29 Dec, evening)

For the project head. Evidence tiers in brackets: SYNTHETIC (computer-made movement), RECORDED (real videos replayed
through the engine), LAPTOP (measured on the laptop, charger + Turbo), PHONE (measured on the owner's phone),
CLINICAL (checked against a clinical instrument; **none exists**).

## 1. Bottom line
The camera is clearly better than the original Kynex camera at not inventing reps and at counting squats and lunges,
and it is steady and fast on the one phone tested. **It is not ready for unsupervised patients.** It could support a
**supervised clinical beta** (a clinician present, only the patient in view) once the blockers in section 8 are
closed. The largest open risk is still that a second person in view can be measured as the patient. Five ways of
preventing it failed their frozen rules. A sixth, the **whole-rep check**, passed: a rep is only counted, measured and
saved if the patient was confirmed for the whole of it. It is now built in, **on for test accounts only**, awaiting the
owner's phone check. It protects counted reps; it does **not** solve patient identity (section 6). No figure here is a
clinical measurement.

## 2. Original Kynex camera vs our camera (same videos, same landmarks)
| Measure | Original | Ours (patient setting) | Tier |
|---|---|---|---|
| Invented reps on 14 no-exercise videos | 2 | **0** | RECORDED |
| Exact counts, 23 labelled exercise videos (includes development videos) | 8 | **15** | RECORDED |
| Total count error on those | 47 | **24** | RECORDED |
| Locked test set, 8 labelled videos never used for tuning: exact / error | 3 / 23 | 3 / **19** | RECORDED |
| Reps found, 2,160 simulated sequences | 95.4 % | **98.8 %** | SYNTHETIC |
| Invented reps, simulated | 0 | 0 | SYNTHETIC |
| Peak depth error, simulated (median / 95th) | 2.9 / 11.6° | **1.7 / 7.5°** | SYNTHETIC |
| Videos where ours is worse | - | 2 (dr-squat-13, dr-shoulder-flexion-1) | RECORDED |

## 3. Before-and-after: what changed this sprint
| Change | Before → after | Tier | Patients |
|---|---|---|---|
| One-person mode | still jitter 0.0152 → 0.0021 (7x steadier); frame 55.8 → 32.8 ms | PHONE | **on** |
| Identity guard + pose integrity + peak refinement | 0 invented reps; recall 95.4 → 98.8 % | RECORDED, SYNTHETIC | **on** |
| Re-placement after a returning person | interrupted rep dropped, baseline re-captured | UNIT, SYNTHETIC | **on** |
| Left/right swap restore (H13) | false reps 30 → 0; wrong side 5.1 → 0 % | SYNTHETIC | built, **off** |
| Side-view squat faults reported "not assessed" (D-FORM-2) | silent "no fault" → "not assessed" | SYNTHETIC + RECORDED | built, **off** |
| Reacquired-person baseline (gap fix) | passed frozen rules | SYNTHETIC | built, **off** |
| Leg drawing correction (display only) | drawn swaps in lunges 15 → 3 | RECORDED (phone files) | test accounts |
| Robustness: distance, low-light proxy, speed, 10-60 fps | 0 invented reps in 120 conditions | SYNTHETIC | - |
| 30-minute session | 200/200 reps, flat time and memory | SYNTHETIC | - |
| Whole-rep check (measurement transaction) | wrong-person reps on composites 1 → 0; real clips unchanged (28/36, error 24) | RECORDED, SYNTHETIC | **test accounts**; patients off |
Full regression re-run 29 Dec evening: with the whole-rep check off (the patient setting), 65 clips, form/gap/occlusion
sweeps, environment matrix and the synthetic suite are identical to their frozen results.

## 4. Real-device performance
- **Phone (PHONE, one phone, Adreno 740, Chrome; 25 Dec, quoted):** about 33 ms per frame, 19 results/s
  (browser-capped at about 19-20/s), about 40 ms camera-to-result, no slow-down over 6 minutes.
- **Laptop (LAPTOP, charger + Turbo, 29 Dec):** pose model p50 / p95 / p99 = 8.2-9.1 / 9.5-11.8 / 10.7-14.5 ms per
  frame; JS heap 21-30 MB; processor about 11 % busy, graphics about 20 %. A person detector on every frame would add
  32-33 ms (pipeline about 22 fps); two-person mode would make the pose step 1.5-1.65x slower.
- **Not measured:** battery, heat and memory over 30 minutes on a phone; any second or low-end phone; real dim rooms.

## 5. Exercise-by-exercise accuracy (what the evidence supports)
| Exercise | Real labelled videos | Result | Comment |
|---|---|---|---|
| Squat | 10 | 5 exact, error 14 | best evidenced; misses whole clips (dr-squat-10, -12, -13) |
| Forward lunge | 6 | 5 exact, error 1 | side labels unreliable without H13 (off) |
| Glute bridge | 2 | 2 exact | few clips |
| Shoulder abduction | 1 | 1 exact | few clips |
| Shoulder flexion | 3 | 2 exact, error 3 | one regression vs original |
| Calf raise | 1 | 0 of 6 | **not usable yet** |
| Neck, side bend, back extension, sit-to-stand | 0 | simulation only | no real evidence |
| Range of motion (all) | - | never compared with a goniometer | angles near the edge of the allowed view read about 60 % of true (SYNTHETIC) |

## 6. Unresolved safety risks
1. **Wrong person measured (H1, open):** **196 wrong-person frames still reach measurement** in the composite
   benchmark, with or without the whole-rep check. Today 1 wrong rep (a same-spot swap); with the check, 0. The check
   only catches a takeover that passes through a tracking gap or a guard doubt: **a smooth, undetected takeover inside
   one rep is still counted** (observed in simulation). Between reps the live skeleton and corrections can still follow
   the other person. No real two-person recording exists. H1 stays open.
1a. **Live feedback during a rep** (fault pop-ups, live progress) is still immediate and is not withdrawn if the rep is
   later discarded; corrections never claim success, and counts, praise and saved results wait for the check.
1b. **Brief blips discard reps** with the check on: a 0.1-0.6 s loss mid-rep loses that rep (36 of 192 simulated
   cases; none in the 65 real videos). Holds (timed exercises) are not covered. The PDF was not rendered and checked
   (it is built from the same saved fields, which were tested).
2. **No clinical reference for angles:** ROM must be shown as indicative only.
3. **Left/right labels** on side-specific exercises (H13): fix built and off, awaiting a phone check.
4. **Side-view faults silently "fine"** (D-FORM-2): fix built and off.
5. **Calf raise counting** unusable; several exercises have no real evidence.
6. **Fault limits and doses** have not had physiotherapist review.
7. **Detector licensing** (COCO data; model card warns against medical use) if a detector is ever revisited.

## 7. Successful and failed experimental candidates
| Candidate | Outcome | Where |
|---|---|---|
| One-person mode (O4) | passed; on for patients | `2026-12-25-jitter/` |
| Identity guard, integrity, peak refinement, re-placement | passed; on | earlier rounds |
| Left/right swap restore (H13) | passed S1-S8; off pending phone check | `2026-12-28-limb-swap-restore/` |
| Side-mode "not assessed" (D-FORM-2) | passed (wording caveat); off | `2026-12-28-form-sweep/` |
| Reacquired reference (gap) | passed; off | Day 4 |
| Leg drawing correction | passed; test accounts | `2026-12-28-leg-label-rollout/` |
| Display-scale smoother | rejected (22 Dec) | memory/register |
| Worker inference | off for good (24 Dec) | register |
| Adaptive two-person checks | failed twice (24 Dec) | `2026-12-24_adaptive-inference-port.md` |
| Hybrid detector for speed (NanoDet) | closed after 2 (25 Dec) | register |
| Hardened recovery | failed (25 Dec) | identity P0 doc |
| Identity lock (two-person mode) | failed twice (25 Dec) | identity P0 doc |
| Pose-aware identity | failed (25 Dec) | `2026-12-25_pose-aware-identity-criteria.md` |
| Skeleton jitter filter fix | failed J1 (25 Dec) | jitter doc |
| Detector identity hold, NanoDet | failed twice (28 Dec) | `2026-12-28-detector-hold/` |
| Detector identity hold, EfficientDet-Lite0 | failed (29 Dec) | same |
| Scheduled / triggered detection | failed, 6 schedules x 2 detectors (29 Dec) | same |
| Skeleton signals for takeover (study) | no usable signal (29 Dec) | `2026-12-29-identity-signals/` |
| Native multi-person + whole-rep check | failed 6 of 8 rules, closed (29 Dec); whole-rep check itself removed every wrong-person rep | `2026-12-29-multi-person/` |
| Whole-rep identity check on the one-person camera | **passed all frozen rules**, attempt 1 and attempt 2 (29 Dec; attempt 2 also covers losses at the start of a movement): wrong-person reps 1 → 0, no single-person count changed. Built as a measurement transaction; on for test accounts, off for patients; phone check pending | `2026-12-29-whole-rep/` |
| Heavy model, MoveNet, RTMW3D | rejected (too slow / no gain) | reference register |

## 8. Supervised clinical beta: readiness and blockers
**Ready:** counting with no invented reps on our recordings; stable skeleton on the tested phone; safe behaviour when
the person leaves and returns.
**Blockers before a supervised beta:**
1. Wrong-person risk: supervision rule (only the patient in view) and real two-person recordings to measure the risk.
2. ROM shown as indicative only until a goniometer comparison exists.
3. Physiotherapist review of fault limits and doses.
4. Owner's phone checks of the off-by-default fixes (`?camlr=1`, `?camsu=1`, `?camrr=1`), the leg drawing, and the
   whole-rep check (protocol `bench/results/2026-12-29-whole-rep/PHONE-PROTOCOL.md`), then the owner's final approval
   before the whole-rep check reaches any patient.
**Further production blockers:** thin labelled data (8 locked videos, calf 1); one phone only; no battery/heat run;
no real low-light/distance footage; staging not set up; PR #60 awaiting approval.

## 9. Comparison with TrueMotion (Hinge Health), public material only
Kynex does not claim equivalence. Hinge Health publishes (company blogs, May 2025 to Mar 2026): 3D pose with 37
keypoints (later "100+ landmarks"), on the phone, 47 fps on a Pixel 3, rep counting, form feedback, range-of-motion
"Movement Analysis", and its own detector-tracker. Its accuracy test is company-run, not peer reviewed (5 people,
34 exercises, motion capture; figures only in a chart image). No rep-count accuracy, goniometer test, multi-person
handling or FDA status for TrueMotion is published.

| | TrueMotion (company claims) | Kynex (measured here) |
|---|---|---|
| Model | own 3D model, about 4 M parameters | Google MediaPipe Full, 33 points |
| Phone speed | 47 fps, Pixel 3 | about 19 results/s on a newer phone (browser-capped) |
| Accuracy evidence | 5-person motion-capture study (company) | none against a clinical reference |
| Rep counting | claimed, no figures | measured on 65 real clips and 2,160 simulated |
| Wrong-person safety | not published | known open risk; 5 preventions failed, whole-rep check passed on recordings (counted reps only) |

## 10. Prioritised post-sprint roadmap
**P0 – patient safety**
1. Real two-person recordings (protocol `docs/TWO-PERSON-RECORDING-PROTOCOL-2026-12-25.md`), with a locked held-out
   part: the only way to measure H1 honestly.
2. **Whole-rep check:** built, on for test accounts. Next: the owner's phone check, a Fola recording for the
   "tracking was interrupted" line (approved by ear), then the owner's decision for patients. Extend to holds.
3. Owner's phone checks of H13 restore, D-FORM-2 and the gap fix, then the owner's decision on enabling them.
4. Goniometer comparison for the main angles (squat depth, shoulder flexion/abduction, knee in lunge).
5. Physiotherapist review of fault limits and doses.

**P1 – exercise accuracy**
6. More labelled real videos per exercise (target at least 5 each), especially calf raise, neck, side bend, back
   extension and sit-to-stand.
7. Calf raise counting; the three squat clips missed by every engine; the shoulder-flexion regression.

**P2 – devices**
8. A second phone and a low-end phone; a 30-minute phone run with battery, heat and memory.
9. The browser frame cap (about 19-20 results/s on the phone).

**P3 – product and release**
10. Patient prompts for suspension and re-placement: mobile and PC mockups (D-055) and recorded Fola lines.
11. Render staging; legal answer on COCO-trained weights if a detector is revisited.
12. PR #60 merge after the owner's approval.

## 11. The seven-day sprint at a glance
| Day | Focus | Outcome |
|---|---|---|
| 1-2 | Baseline, unified pipeline, frozen criteria | one camera pipeline; original vs ours on the same landmarks |
| 3 | Identity and gaps | re-placement after a returning person (on); reacquired reference (off) |
| 4 | Form and sides | D-FORM-2 and H13 restore passed (off, phone check pending) |
| 5 | Detector identity hold, leg labels | NanoDet hold failed twice; leg drawing staged to test accounts |
| 6 | Environment matrix | 0 invented reps in 120 conditions; regression identical |
| 7 | Locked test set, final assessment | ours beats original on the held-out set (error 23 → 19, false reps 2 → 0) |
| 7+ (29 Dec) | EfficientDet, schedules, skeleton signals, multi-person | all failed and closed; whole-rep check passed and built for test accounts |

**Improvements on for patients:** one-person mode, identity guard, pose integrity, peak refinement, re-placement.
**Built, off for patients:** H13 restore, D-FORM-2, reacquired reference, whole-rep check (on for test accounts),
leg drawing (test accounts).
**Failed and closed:** 13 candidates (section 7).
**Readiness:** supervised clinical beta possible once section 8's blockers are closed; not ready for unsupervised use.
