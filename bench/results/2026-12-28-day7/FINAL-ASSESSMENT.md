# Kynex camera: seven-day sprint final assessment (final version, 29 Dec 2026)

For the project head. Evidence tiers in brackets: SYNTHETIC (computer-made movement), RECORDED (real videos replayed
through the engine), LAPTOP (measured on the laptop, charger + Turbo), PHONE (measured on the owner's phone),
CLINICAL (checked against a clinical instrument; **none exists**). No figure here is a clinical measurement.

## 1. Bottom line
- The camera is clearly better than the original Kynex camera: it invents no reps, counts squats and lunges far more
  accurately, and is about 7x steadier and 40 % faster per frame on the tested phone.
- **It is not ready for unsupervised patients.** It could support a **supervised clinical beta** (a clinician present,
  only the patient in view) once the blockers in section 9 are closed.
- The largest open risk is still a second person being measured as the patient (H1, **open**). Five prevention
  approaches failed. The sixth, the **whole-rep check**, passed on recordings and in a solo phone session (36 of 36 reps
  counted, none wrongly discarded). It is **on for test accounts only and off for regular patients**. It protects counted
  reps; it does not solve patient identity.
- **Real-world two-person tests are pending, not passed** (no helper available yet).

## 2. Original Kynex camera vs our camera (same videos, same landmarks)
| Measure | Original | Ours (patient setting) | Tier |
|---|---|---|---|
| Invented reps on 14 no-exercise videos | 2 | **0** | RECORDED |
| Exact counts, 23 labelled exercise videos (includes development videos) | 8 | **15** | RECORDED |
| Total count error on those | 47 | **24** | RECORDED |
| Locked test set, 8 labelled videos never used for tuning: exact / error / false reps | 3 / 23 / 2 | 3 / **19** / **0** | RECORDED |
| Reps found, 2,160 simulated sequences | 95.4 % | **98.8 %** | SYNTHETIC |
| Peak depth error, simulated (median / 95th) | 2.9 / 11.6° | **1.7 / 7.5°** | SYNTHETIC |
| Still-standing skeleton jitter, phone | 0.0152 (two-person) | **0.0021** (7x steadier) | PHONE, 25 Dec |
| Phone frame time / camera-to-result | 55.8 ms / 82 ms | **28-33 ms / 40 ms** | PHONE, 25 and 29 Dec |
| Videos where ours is worse | - | 2 (dr-squat-13, dr-shoulder-flexion-1) | RECORDED |
8 locked videos is far too few for a percentage: a direction, not an accuracy figure.

## 3. What changed this sprint (before → after)
| Change | Before → after | Tier | Who has it |
|---|---|---|---|
| One-person mode | jitter 7x lower; frame 55.8 → 32.8 ms | PHONE | **patients** |
| Identity guard, pose integrity, peak refinement | 0 invented reps; recall 95.4 → 98.8 % | RECORDED, SYNTHETIC | **patients** |
| Re-placement after a returning person | interrupted rep dropped, baseline re-captured | UNIT, SYNTHETIC | **patients** |
| Whole-rep check (measurement transaction) | wrong-person reps on composites 1 → 0; solo phone 36/36, 0 wrong discards | RECORDED, PHONE | test accounts |
| Leg drawing correction (display only) | drawn swaps in lunges 15 → 3 | RECORDED | test accounts |
| Left/right swap restore (H13) | false reps 30 → 0 | SYNTHETIC | off, phone check pending |
| Side-view squat "not assessed" (D-FORM-2) | silent "no fault" → "not assessed" | SYNTHETIC + RECORDED | off |
| Reacquired-person baseline | passed frozen rules | SYNTHETIC | off |
| Robustness | 0 invented reps in 120 distance/light/speed/fps conditions; 200/200 reps in 30 min | SYNTHETIC | - |

## 4. Whole-rep check: validation status
| Scenario | Evidence | Outcome |
|---|---|---|
| Normal solo exercise (squat, shoulder abduction) | **PHONE**, 29 Dec | 36 of 36 counted on the solo parts (46 of 46 overall); 0 wrongly discarded; depths and speed unchanged |
| Step out of view and back | **PHONE** | recovered; 3 + 3 counted |
| Tracking losses 0.1-0.6 s at the start / middle / end of a rep | RECORDED (losses inserted into 65 real clips) | 136 of 144 interrupted reps discarded (the 8 kept had already finished before the loss); 0 invented; 6 clean reps lost where a loss ran into their start |
| Long losses (1.5 s), repeated interruptions, re-acquisition mid-rep, exercise switch, 200-rep session | RECORDED + SYNTHETIC | behave as designed (`RESULT-attempt2.md`, `RESULT-solo-interruptions.md`) |
| Wrong-person takeover, same-spot swap | RECORDED composites | the one wrong-person rep discarded |
| Saved results, summary, clinician report | UNIT | a discarded rep leaves no count, angle, form score, fault or report line |
| Phone palm-over-lens interruption | PHONE | **pending**: the hand waves in session 1 never broke tracking |
| **Real second person, swaps** | PHONE | **pending, not passed** (needs a helper) |
| **Smooth takeover with no gap** | SYNTHETIC | **not caught** (known limitation) |
| Timed holds | - | not covered |

## 5. Real-device performance
- **Phone (one phone, Android 10, Adreno 740, Chrome, GPU, main thread):** model time 27-29 ms per frame (p95 37-38),
  about 20 results/s (browser-capped), camera-to-result 40 ms (p95 66-71), no slow-down over 6 minutes (25 Dec).
- **Laptop (charger, Turbo):** pose model 8.2-9.1 ms p50, p99 10.7-14.5 ms; JS heap 21-30 MB; processor about 11 %
  busy, graphics about 20 %. A person detector every frame would add 32-33 ms; two-person mode 1.5-1.65x slower.
- **Not measured:** battery and heat over 30 minutes on a phone; any second or low-end phone; real dim rooms.

## 6. Exercise-by-exercise accuracy
| Exercise | Real labelled videos | Result | Phone 29 Dec | Comment |
|---|---|---|---|---|
| Squat | 10 | 5 exact, error 14 | 36/36 (incl. parts 3-4) | best evidenced; misses whole clips (dr-squat-10, -12, -13) |
| Forward lunge | 6 | 5 exact, error 1 | - | side labels unreliable without H13 (off) |
| Glute bridge | 2 | 2 exact | - | few clips |
| Shoulder abduction | 1 | 1 exact | 10/10 | few clips |
| Shoulder flexion | 3 | 2 exact, error 3 | - | one regression vs original |
| Calf raise | 1 | 0 of 6 | - | **not usable yet** |
| Neck, side bend, back extension, sit-to-stand | 0 | simulation only | - | no real evidence |
| Range of motion (all) | - | never compared with a goniometer | - | angles near the edge of the allowed view read about 60 % of true (SYNTHETIC) |

## 7. Unresolved clinical safety risks
1. **Wrong person measured (H1, open).** 196 wrong-person frames still reach measurement in the composite benchmark,
   with or without the whole-rep check. The check removes reps where the takeover passes through a tracking gap or a
   guard doubt; **a smooth, undetected takeover inside one rep is still counted**, and between reps the live skeleton
   and corrections can follow the other person. No real two-person recording exists.
2. **No clinical reference for angles:** ROM must be shown as indicative only.
3. **Live feedback during a rep** (fault pop-ups, live progress) is immediate and not withdrawn if the rep is later
   discarded. Corrections never claim success; counts, praise and saved results wait for the check.
4. **Brief blips discard reps** with the check on (a 0.1-0.6 s loss inside a rep). None happened in 46 phone reps.
5. **Left/right labels** (H13) and **side-view faults** (D-FORM-2): fixes built, off.
6. **Calf raise** unusable; four exercises have no real evidence.
7. **Fault limits and doses** have not had physiotherapist review.
8. **Detector licensing** (COCO data; model card warns against medical use) if a detector is ever revisited.

## 8. Successful and failed candidates
| Candidate | Outcome | Where |
|---|---|---|
| One-person mode (O4) | passed; patients | `2026-12-25-jitter/` |
| Identity guard, integrity, peak refinement, re-placement | passed; patients | earlier rounds |
| Whole-rep check | passed attempts 1 and 2 and solo phone; test accounts | `2026-12-29-whole-rep/` |
| Leg drawing correction | passed; test accounts | `2026-12-28-leg-label-rollout/` |
| Left/right swap restore (H13) | passed; off pending phone check | `2026-12-28-limb-swap-restore/` |
| Side-mode "not assessed" (D-FORM-2) | passed; off | `2026-12-28-form-sweep/` |
| Reacquired reference | passed; off | Day 4 |
| Display-scale smoother | rejected (22 Dec) | register |
| Worker inference | off for good (24 Dec) | register |
| Adaptive two-person checks | failed twice (24 Dec) | `2026-12-24_adaptive-inference-port.md` |
| Hybrid detector for speed (NanoDet) | closed after 2 (25 Dec) | register |
| Hardened recovery | failed (25 Dec) | identity P0 doc |
| Identity lock (two-person mode) | failed twice (25 Dec) | identity P0 doc |
| Pose-aware identity | failed (25 Dec) | criteria doc |
| Skeleton jitter filter fix | failed (25 Dec) | jitter doc |
| Detector identity hold, NanoDet | failed twice (28 Dec) | `2026-12-28-detector-hold/` |
| Detector identity hold, EfficientDet-Lite0 | failed (29 Dec) | same |
| Scheduled / triggered detection | failed (29 Dec) | same |
| Skeleton signals for takeover (study) | no usable signal (29 Dec) | `2026-12-29-identity-signals/` |
| Native multi-person + whole-rep check | failed 6 of 8 rules (29 Dec) | `2026-12-29-multi-person/` |
| Heavy model, MoveNet, RTMW3D | rejected | reference register |
No further identity architecture will be tried this sprint (owner, 29 Dec).

## 9. Supervised clinical beta readiness
**Ready:** no invented reps on any recording; stable, fast skeleton on the tested phone; safe behaviour when the person
leaves and returns; with the whole-rep check, unverified reps never reach records (test accounts).
**Blockers before a supervised beta:**
1. Real two-person phone tests (pending) and a supervision rule: only the patient in view.
2. The owner's decision on the whole-rep check for patients, after the palm-over-lens and two-person phone parts.
3. ROM labelled indicative only until a goniometer comparison exists.
4. Physiotherapist review of fault limits and doses.
5. Phone checks and decisions on H13, D-FORM-2 and the reacquired reference.
**Further production blockers:** thin labelled data (8 locked videos, calf 1); one phone; no battery/heat run; no real
low-light/distance footage; staging not set up; PR #60 unmerged (needs a sync with 133 newer original commits).

## 10. Comparison with TrueMotion (Hinge Health), public material only
Kynex claims no equivalence. Hinge Health publishes 3D pose (37, later "100+" landmarks), on-phone, 47 fps on a Pixel 3,
rep counting, form feedback, "Movement Analysis" ROM, its own detector-tracker, and a company-run 5-person motion-capture
accuracy study (figures in a chart image only). It publishes no rep-count accuracy, goniometer test, multi-person
handling or FDA status.

| | TrueMotion (company claims) | Kynex (measured here) |
|---|---|---|
| Model | own 3D model, about 4 M parameters | Google MediaPipe Full, 33 points |
| Phone speed | 47 fps, Pixel 3 | about 20 results/s, newer phone (browser-capped) |
| Accuracy evidence | company motion-capture study | none against a clinical reference |
| Rep counting | claimed, no figures | 65 real clips, 2,160 simulated, 46 phone reps |
| Wrong-person safety | not published | open risk; whole-rep check protects counted reps |

## 11. Engineering checks at sprint end
- Final regression (`2026-12-29-final-regression/README.md`): patient setting identical to every frozen result
  (65 clips, form/gap/occlusion sweeps, environment matrix, synthetic suite); test-account setting identical counts on
  all 65 clips and the composite result above.
- PR #60 audit (`2026-12-29-final-regression/PR60-AUDIT.md`): original engine untouched, no secrets or private data,
  patient defaults unchanged, CI green on the head.
- `pnpm check`: motion 41, experimental 1296, web 664, api 230, all pass.

## 12. Prioritised post-sprint roadmap
**P0 – patient safety**
1. Real two-person phone tests with a helper (protocol `2026-12-29-whole-rep/PHONE-PROTOCOL.md` parts 6-8) and the
   recording protocol `docs/TWO-PERSON-RECORDING-PROTOCOL-2026-12-25.md` with a locked held-out part.
2. Solo palm-over-lens interruption on the phone (owner alone, 5 minutes).
3. Owner's decision on the whole-rep check for patients; a Fola recording of "tracking was interrupted" approved by ear.
4. Goniometer comparison of the main angles; physiotherapist review of limits and doses.
5. Phone checks and decisions on H13, D-FORM-2 and the reacquired reference.

**P1 – exercise accuracy**
6. At least 5 labelled real videos per exercise, starting with calf raise, neck, side bend, back extension, sit-to-stand.
7. Calf raise counting; the squat clips missed by every engine; the shoulder-flexion regression; holds in the whole-rep check.

**P2 – devices**
8. A second and a low-end phone; a 30-minute phone run with battery, heat and memory.
9. The browser frame cap (about 20 results/s).

**P3 – product and release**
10. Patient prompts for suspension and re-placement (D-055 mockups, Fola lines).
11. Render staging; legal answer on COCO-trained weights if a detector is revisited.
12. Sync PR #60 with the original repository, then merge only on the owner's approval.

## 13. The seven days at a glance
| Day | Focus | Outcome |
|---|---|---|
| 1-2 | Baseline, unified pipeline, frozen criteria | one camera pipeline; original vs ours on the same landmarks |
| 3 | Identity and gaps | re-placement (patients); reacquired reference (off) |
| 4 | Form and sides | D-FORM-2 and H13 passed (off) |
| 5 | Detector identity hold, leg labels | NanoDet hold failed; leg drawing to test accounts |
| 6 | Environment matrix | 0 invented reps in 120 conditions |
| 7 | Locked test set | ours beats original on held-out videos (error 23 → 19, false reps 2 → 0) |
| 7+ | Identity research; whole-rep check | detectors, schedules, multi-person failed; whole-rep check passed, test accounts, solo phone 36/36 |
