# Sprint 2: movement intelligence, seven-day plan (proposal, 30 Dec 2026)

**Status: approved by the project head on 30 Dec 2026. Acceptance criteria below are now frozen.**
Branch `feat/sprint-2-movement-intelligence`, from `sprint-1-baseline-2026-12-30` (471ffd50). Every result is compared
with the frozen baseline in `bench/baselines/sprint-1/` (`regression.sh` must say "identical" on every line with the new switches off).

## Rules for the whole sprint (unchanged from Sprint 1)
- Acceptance criteria below are frozen **before** any build; they are not changed after results are seen.
- At most two attempts per item; a failed item is closed, written up, and stays off.
- Every change is a switch, **off for regular patients**; with it off, the frozen regression must be byte-identical
  to the baseline. Turning anything on for patients needs the project head's approval after phone checks.
- `lib/motion/` (original engine) is not changed. Engine changes go in `lib/motion-experimental/`.
- Held-out data is never used for tuning. Engine output is never used as ground truth.
- Evidence is labelled: SOURCE, UNIT, SIMULATED, RECORDED VIDEO, PHYSICAL (phone), CLINICAL.
- No face recognition and no identity data kept after a session. No model with unclear licensing.
- Patient-facing prompts need mobile and PC mockups and a Fola recording before they are built (D-055, D-074).

## Baseline (Sprint 1, measured, from the committed result files)
| Measure | Baseline | Source |
|---|---|---|
| 65 real clips, patient setting: exact / total error | 28 of 36 / 24 | `2026-12-29-upstream-sync/README.md` |
| False reps on 14 no-exercise clips | 0 | same |
| Locked held-out set (8 clips): exact / error / false reps | 3 / 19 / 0 | `2026-12-28-day7/FINAL-ASSESSMENT.md` |
| Wrong-person frames reaching measurement (composites) | 196 | `2026-12-29-whole-rep/` |
| Wrong-person reps (composites): check off / on | 1 / 0 | same |
| Injected 0.1-1.5 s losses (65 clips, check on): interrupted reps discarded / clean reps lost / invented | 136 of 144 / 6 / 0 | `RESULT-solo-interruptions.md` |
| Tracking-gap sweep with whole-rep check: failing cells | 36 | `gap-sweep-with-wr.txt` |
| Left/right swap set (96 sequences), switch off: false reps / side errors | 30 / 5.1 % | `2026-12-28-limb-swap-restore/RESULT.md` |
| Same, with `limbSwapRestore` on (built, off) | 0 / 0.0 % | same |
| Reps found, 2,160 simulated | 98.8 % | FINAL-ASSESSMENT |
| Peak angle error, simulated (median / 95th) | 1.7° / 7.5° | same |
| Phone: model time / camera-to-result / standing jitter | 27-29 ms / 40 ms / 0.0021 | same (PHYSICAL, one phone) |
| Calf raise, real clips | 0 of 6 | same |
| Goniometer comparison | none exists | - |

## Needed from the project head before or during the sprint
1. **A helper for two sessions** (days 1 and 7): the two-person recording protocol
   (`docs/TWO-PERSON-RECORDING-PROTOCOL-2026-12-25.md`) and the whole-rep phone protocol parts 6-8. Without real
   two-person recordings, identity results stay at the RECORDED/SIMULATED tier.
2. **Palm-over-lens test** (owner alone, 5 minutes, day 1).
3. **Decision on the second source of observation for identity** (day 2): Sprint 1 showed the patient's own skeleton
   cannot reveal a takeover. Options: a periodic two-person check (measured cost about 56 vs 33 ms per frame when
   on), or none (keep supervision rule "only the patient in view"). Cost, privacy and safety trade-off.
4. **A physiotherapist with a goniometer** for one 45-minute session (day 6), and later their review of limits.

## Day-by-day
### Day 1: baseline, data, measurement-level metric
- Record the frozen baseline (done at sprint start) and the locked splits of any new recordings.
- Build the bench metric Sprint 1 recommended: **measurements contaminated by another person** = counted reps, range
  peaks and faults that contain any wrong-person frame (not just wrong frames).
- Owner: palm-over-lens test; helper session 1 (two-person recordings, half kept as a locked held-out set).
- Acceptance: metric implemented with unit tests; baseline value computed and frozen; recordings labelled by hand.

### Day 2-3: patient identity and multi-person safety (H1)
- **2a. Identity confidence from the chosen second source** (only if the owner chooses one): offline first, on
  composites, then on the real development half.
- **2b. Whole-rep commitment, extended to range peaks and faults**, so no measurement survives a doubtful span.
- **2c. Withdraw live feedback for a rep that is later discarded (H16)**, without new screens.
- **Acceptance (frozen now):**
  - Contaminated measurements on composites: **0** (baseline: 1 rep with the check off; peaks/faults to be measured on day 1).
  - Contaminated measurements on the real two-person locked set: **0**; if any remain, H1 stays open and the
    supervision rule stays.
  - Wrong-person frames reaching measurement: **at most 50 % of baseline (98)**, or the item reports why not.
  - 65 single-person clips: counts unchanged (28/36, error 24, 0 false reps); reps discarded **at most 2 %**.
  - Phone: added model time **at most 5 ms per frame on average** (baseline 27-29 ms); camera-to-result at most 50 ms.
  - Off: frozen regression byte-identical.

### Day 4: left/right limb accuracy (H13)
- Phone check of `limbSwapRestore` (built in Sprint 1, off) on the alternating arm raise and lunges.
- Verify the 2 unverified lunge side changes by hand from the video.
- **Acceptance (frozen now):**
  - Swap set: false reps **0**, side errors **at most 1.9 %** (the 9 Dec mark), recall not below 98.3 %.
  - 65 real clips: counts unchanged; every side change it makes checked by hand: **at least 9 of 10 correct**, or the
    switch stays off.
  - Phone (owner, 20 alternating arm raises at 15 and 30 fps, video annotated by hand): **0 extra reps, at least
    95 % sides correct**.
  - No added delay (limit 0.05 ms per frame, as in Sprint 1).

### Day 5: tracking interruption recovery
- Reduce reps lost to very short blips with the whole-rep check on, without letting a takeover through.
- Palm-over-lens and stepping out: suspend, say why (existing words only), resume after re-placement.
- **Acceptance (frozen now):**
  - Injected losses on 65 clips: invented reps **0**; interrupted reps discarded **at least 136 of 144**; clean reps
    lost **at most 3** (baseline 6).
  - Gap sweep with the check on: failing cells **at most 18** (baseline 36), with no new invented rep in any cell.
  - Composites: contaminated measurements still **0**.
  - Phone, palm over lens 3 times in a set of 10: **0 reps counted from covered time**, counting resumes within
    **3 s** of uncovering.

### Day 6: biomechanical accuracy
- Goniometer session (physiotherapist): knee flexion in squat, shoulder abduction and flexion, hip flexion; 3 trials
  each, front and side view, phone and goniometer at the same moment.
- Standing-reference capture (H11) and turned-away view (H10): stricter readiness checks, offline first.
- **Acceptance (frozen now):**
  - Goniometer study done and reported as mean absolute difference with 95 % limits of agreement per joint (CLINICAL
    tier). **No clinical threshold is set by this sprint**: whether degrees can be shown as more than "indicative" is
    the physiotherapist's decision.
  - H11: on the gap sweep, standing references captured mid-movement **0** (cases traced in Sprint 1), counts on the
    65 clips unchanged.
  - Simulated peak error not worse than **1.7° / 7.5°**; reps found not below **98.8 %**.
  - Calf raise: only if at least 5 new labelled real clips exist; otherwise stays unusable and is reported as such.

### Day 7: locked validation and decisions
- Helper session 2: real two-person and interruption phone tests on the final build (test accounts only).
- Run everything against the baseline; one report with measured / estimated / unverified separated.
- Owner decides per item: stay off, test accounts, or (later, after phone checks) patients.

## Explicitly not in Sprint 2
Turning anything on for regular patients; the 11 inactive exercises; the 22 upstream camera changes (they may be
evaluated one at a time only if a day ends early, under the same rules); any server upload of recordings.

## Risks to the plan
- No helper: identity and multi-person results stay below the PHYSICAL tier; H1 stays open.
- No second source of observation chosen: 2a is skipped; 2b and 2c still reduce harm but cannot stop a smooth takeover.
- No physiotherapist session: day 6 is limited to H10/H11 and simulation; ROM stays "indicative".

## Additional requirements from the project head (approval message, 30 Dec 2026)
These apply to every day and override anything above that conflicts with them.
1. The Sprint 1 baseline (`bench/baselines/sprint-1/`, tag `sprint-1-baseline-2026-12-30`) is never changed.
2. All acceptance criteria are frozen before implementation and never relaxed to let a candidate pass. A criterion
   that turns out to be wrong is reported as such; the candidate stays off.
3. Repetition-counting accuracy, skeleton stability and phone performance must be kept or improved (each item's
   criteria include the 65-clip counts, the frozen regression and the phone budget).
4. Identity protection is investigated without assuming another AI model is the answer: every option, including
   options without a model, is compared on accuracy, latency, privacy and false interruptions (Day 2 study).
5. Development and validation recordings are separated before anything is tuned (`bench/sprint-2/SPLITS.md`).
6. No facial recognition, no persistent biometric identifier and no cloud identity processing without explicit
   approval.
7. Every experimental feature stays off for regular patients.
8. No fabricated results; a pending physical test is reported as pending, never as passed.
9. While waiting for physical tests, independent engineering continues.
10. Every meaningful, tested change is committed and pushed with accurate authorship (Exit0Hero, Claude co-author).
11. A draft pull request keeps GitHub CI running throughout.
12. A daily progress report (`docs/sprint-2/PROGRESS.md`): baseline, target, achieved, regressions, unresolved risks.
13. Day 7: a complete independent regression and safety assessment with a GO/NO-GO decision per feature.
No merge into main and no feature on for patients without explicit approval.
