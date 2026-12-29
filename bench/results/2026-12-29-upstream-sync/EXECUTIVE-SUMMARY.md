# Kynex camera sprint and upstream integration: executive summary (30 Dec 2026)

For the project head. Labels: **MEASURED** (we ran it and give the number), **ESTIMATE** (worked out, not measured),
**UNVERIFIED** (claimed by others, or not tested). Detail: `bench/results/2026-12-28-day7/FINAL-ASSESSMENT.md`.
No figure here is a clinical measurement, and there is no TrueMotion-equivalence percentage.

## 1. Where things stand
- The accepted sprint is backed up: branch `backup/camera-sprint-2026-12-29` and tag `camera-sprint-2026-12-29` (da03898).
- All 136 newer changes from the original repository are merged (`420fcff`). Our camera engine, safety mechanisms,
  benchmarks, diagnostics and switches are kept. 22 upstream camera changes are listed and not taken
  (`docs/camera-evidence/2026-12-29_upstream-camera-overlap.md`).
- The sign-up no longer saves made-up age, height or weight (`7dca0e1`, see section 5).
- PR #60 now contains all of this (fast-forward, nothing rewritten). Not merged into main.
- After the merge, every frozen camera test gives exactly the same result as da03898 (`README.md` here). **MEASURED**

## 2. Original Kynex camera vs ours (same videos, same landmarks)
| Measure | Original | Ours (patients) | Label |
|---|---|---|---|
| Invented reps, 14 videos with no exercise | 2 | **0** | MEASURED, recorded video |
| Exact counts, labelled exercise videos | 8 | **15** | MEASURED, recorded video |
| Total count error on those | 47 | **24** | MEASURED, recorded video |
| 8 locked videos never used for tuning: exact / error / false reps | 3 / 23 / 2 | 3 / **19** / **0** | MEASURED (too few for a percentage) |
| Reps found, 2,160 simulated movements | 95.4 % | **98.8 %** | MEASURED, simulated |
| Peak angle error, simulated (median / 95th) | 2.9 / 11.6° | **1.7 / 7.5°** | MEASURED, simulated |
| Videos where ours is worse | - | 2 (one squat, one shoulder flexion) | MEASURED |

The original repository has since improved its own counting (not taken here, because it would switch on the 11
inactive exercises). On the 8 locked videos it gets 5 exact with error 13, but invents 4 reps on no-exercise videos
against our 0. **MEASURED**, small sample.

## 3. Laptop and phone
| | Laptop (charger, Turbo) | Phone (one Android phone, Chrome) | Label |
|---|---|---|---|
| Pose model per frame | 8.2-9.1 ms | 27-29 ms (was 55.8 ms) | MEASURED |
| Camera to result | not measured separately | 40 ms (was 82 ms) | MEASURED |
| Results per second | above the phone's | about 20 (browser cap) | MEASURED |
| Skeleton jitter, standing still | - | 0.0021 (was 0.0152: 7x steadier) | MEASURED |
| Battery, heat over 30 min; other phones | not measured | not measured | UNVERIFIED |

## 4. Accuracy by exercise, tracking recovery, measurement integrity
- **Squat:** 10 real videos, 5 exact, error 14; phone 36 of 36. **Lunge:** 6 videos, 5 exact. **Glute bridge:** 2 of 2.
  **Shoulder abduction:** 1 of 1, phone 10 of 10. **Shoulder flexion:** 2 of 3. **Calf raise:** 0 of 6, not usable.
  Neck, side bend, back extension, sit-to-stand: simulation only. **MEASURED** (few videos each).
- **Tracking recovery:** person leaves and returns: recovered on the phone. With the whole-rep check, 136 of 144 reps
  interrupted by a 0.1-0.6 s loss were discarded rather than half-measured; 0 invented reps in 120 distance, light, speed
  and frame-rate conditions; 200 of 200 reps over 30 simulated minutes. **MEASURED**
- **Measurement integrity:** a discarded rep leaves no count, angle, score or report line (unit tests). Range of motion
  has never been checked against a goniometer: show it as indicative only. Near the edge of the allowed view, angles can
  read about 60 % of the true value (simulated). **UNVERIFIED clinically.**

## 5. Sign-up data integrity (your rule of 29 Dec)
- Height and weight are either a number the patient set or "I don't know" (stored as unknown). The screen will not go on
  until each is answered. Nothing is pre-filled into the record.
- Age is never asked: it is worked out from the date of birth. Date of birth and gender are asked once, on the profile.
- No database change; existing records are untouched (the fork's earlier sign-up never pre-filled values).
- Nothing in the app calculates from height or weight (no BMI, no dose or exercise choice). Age only decides which
  questions show. Covered by new tests for skipped, confirmed, unknown and invalid values and for existing records.

## 6. Remaining safety risks (all open)
1. **H1: a second person measured as the patient.** The whole-rep check removes wrong-person reps that pass through a
   tracking gap, but a smooth takeover inside one rep is still counted. Real two-person phone tests: **pending**.
2. Palm-over-lens phone test: **pending**.
3. No goniometer comparison; fault limits and doses not reviewed by a physiotherapist.
4. Live corrections during a rep are not withdrawn if the rep is later discarded.
5. Left/right labels (H13) and side-view faults: fixes built, switched off.
6. Calf raise unusable; four exercises have no real-video evidence. Only one phone tested.

The whole-rep check and every other experimental feature stay off for regular patients.

## 7. Hinge Health TrueMotion: what is publicly documented (UNVERIFIED by us)
Company material describes 3D pose (37, later "100+" points) on the phone, 47 frames/s on a Pixel 3, rep counting,
form feedback, range-of-motion "Movement Analysis" and a company-run motion-capture accuracy study with 5 people
(figures shown only as a chart). It publishes no rep-count accuracy, no goniometer study, nothing on a second person in
view and no FDA status. Kynex has more published rep-count evidence (65 real videos, 2,160 simulated, 46 phone reps)
but no clinical-reference accuracy, and is slower (about 20 results/s, browser-capped). No equivalence is claimed.

## 8. Checks on the final tree (PR #60 head)
- Frozen camera regression: identical to da03898 for the 65 real videos (whole-rep check off and on), form, gap and
  occlusion sweeps, the 120-condition matrix (off and on), 2,160 simulated movements (off and on), composites
  (196 wrong-person frames; wrong-person reps 1 → 0 with the check) and the original engine. **MEASURED**
- `pnpm check` (type checks, tests, build): passed. motion 41, experimental 1296, web 887 + 13 pending + 12 skipped
  (private phone files), server 484 + 1 skipped. The 13 pending are the 12 upstream camera screens and 1 upstream
  first-rep test, documented; no other test is pending.
- Security: no secrets, no private recordings or data, no open-testing sign-in, the test code only for the listed demo
  numbers, "Hey Kynex" opt-in, patient defaults unchanged.
- GitHub CI on the PR #60 head: see the PR.

## 9. Decisions waiting for you
1. Approve the changed height and weight screen (mockups shown in chat, mobile and PC, D-055).
2. Whether to take any of the 22 upstream camera changes (each would need its own test).
3. Three upstream defaults kept as upstream set them: centre booking with sample free times on (marked test),
   voice pause 1 s (was 1.8 s), and the safety questions kept on here although upstream turned them off.
4. Two Hindi voice clips with the banned word are no longer used but still in the app folder: delete or keep.
5. Merging PR #60 into main: only on your explicit approval.
