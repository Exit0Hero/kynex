# Movement intelligence engine, Day 1 (28 Dec 2026): baseline, architecture, weaknesses, first improvement

Directive: "Kynex Movement Intelligence Engine, master engineering implementation directive" (28 Dec 2026).
Branch `consolidate/camera-reconciliation-2026-12-19` (PR #60), started at 45158cf (CI green), 212 commits since
19 Dec 2026 (the directive estimated about 209). Nothing merged, nothing deployed to patients.

## 1. What already exists (audit, SOURCE)

The directive's 12 engines are mostly present in `lib/motion-experimental` + `artifacts/web/src/lib`; the gaps are
evidence, not code volume:

| Directive engine | State in the code |
|---|---|
| 1 Camera and frame intelligence | GPU with 20 s CPU fallback, reconnect, framing/placement box, view gate, phone motion sensor in test diagnostics. No lighting or blur measure. |
| 2 Landmarks | Hidden-joint gate, PoseIntegrity outlier rejection, limb-swap and joint-jump guards (off), MediaPipe Full on GPU |
| 3 Stabilisation | Separate measurement smoother and display smoother; display tuning closed after 2 attempts |
| 4 Identity | One-person mode, re-acquisition forces re-placement; real two-person recordings still missing |
| 5 Calibration | Standing baseline per exercise, body-relative metrics; cm values are estimates |
| 6 Biomechanics | Shared geometry (`geometry.ts`, `anatomy.ts`, `movement.ts`) |
| 7 Reps | State machine with hysteresis, minimum time, hold, partial / uncertain / small-movement outcomes, gap handling |
| 8 Form | Fault rules per exercise, only from seen joints; all thresholds `draft` |
| 9 Confidence | Per-rep confidence, uncertain outcome, not-counting reasons; **new today: per-session assessment coverage** |
| 10 Coaching | English/Hindi Fola clips, cooldowns; unchanged |
| 11 Analytics | Session results, PDF, test-account diagnostics export with build id |
| 12 SDK boundary | Engine is a plain TypeScript library with no UI dependency; versioned interfaces not yet written down |

## 2. Baseline reproduced today (`node bench/camera/baseline.ts`, first row of `bench/results/history.jsonl`)

| Set | Tier | Result |
|---|---|---|
| 36 labelled clips (GPU Full landmarks, patient defaults) | RECORDED VIDEO, count labels made before engine output | 28/36 exact, total count error 24 (matches 22 Dec) |
| 13 negative clips | RECORDED VIDEO | 0 false reps |
| 2,160 synthetic sequences | SYNTHETIC | precision 100.0 %, recall 98.8 %, full ok 90.5 %, peak error 2.9 / 11.5 deg (median / p95) |

Per exercise (labelled clips excluding negatives): squat 5/10 exact (error 14), forward lunge 5/6 (1), shoulder flexion
2/3 (3), glute bridge 2/2, shoulder abduction 1/1, calf raise 0/1 (6).

**Not reproducible here:** the reported phone figures (shake about a quarter, 56 -> 33 ms, 20 lunges + 15 calf raises)
were measured on the owner's phone; they are quoted, not re-measured. Event-level precision/recall and angle error on
real video cannot be measured: there are no time-stamped human rep annotations and the angle marking set is incomplete.

## 3. The five highest-impact shared weaknesses (with evidence)

1. **Assessability, not counting, causes most errors.** 21 of the 24 count errors come from 5 clips where the camera
   could assess the movement for 0-22 % of the time (never placed, wrong view). On the well-assessed clips the error
   is 3. 16 of 65 clips never pass placement. Affects every exercise. (Found with today's coverage measure.)
   **Correction (Day 2, same day):** those 5 clips had already been classified on 25 Dec
   (`bench/results/2026-12-25-protocol-benchmark/`) as recordings that break the app's setup rules (edited with camera
   cuts, feet cropped, no still start), where refusing is the correct, safe behaviour. This is therefore not an engine
   weakness to fix. On valid recordings the real counting errors are squat-7 (-1), lunges-7 (+1) and squat-3 (-1; a
   borderline clip that reads 5 or 6 depending on whether the GPU or CPU produced the landmarks, not a regression).
2. **No independent time-stamped ground truth.** Only 6 of 36 exercises have any labelled recording; labels are counts,
   not rep times; no angle reference beyond a partial marking set. Precision, recall and angle error targets in the
   directive cannot be measured until this exists.
3. **Identity safety unverified on real video.** Controls exist (one-person mode, re-placement after re-acquisition),
   but no two-person recording has been made (protocol ready).
4. **Every threshold is a draft.** 36/36 exercises `draft`; no physiotherapist review. Blocks any clinical claim and
   any "correct form" outcome.
5. **Camera movement is not separated from patient movement.** The phone's motion sensor is now recorded (test
   diagnostics), but no rule uses it; the 27 Dec phone session had a camera move at about 69 s.

## 4. Implemented and pushed today

| Commit | Change | Evidence |
|---|---|---|
| fa95e80 | Frozen criteria for assessment coverage | – |
| 2ea8a6a | `SessionResult.coverage`: time in each tracker status, untracked time, gaps, re-acquisitions; in clip reports and diagnostic replays | All 4 rules pass: 65/65 clips add up; counts identical; 6 unit tests; `pnpm check` green |
| 8192dfc | 12 project skills; generated exercise capability matrix (+ test); baseline runner and benchmark history; safety and reference registers; document index | bench typecheck and matrix test pass |

## 5. Plan for days 2-7 (re-prioritised from the directive by the evidence above)

| Day | Focus | Concrete output |
|---|---|---|
| 2 | Weakness 1 on the **dev split only**: why `dr-shoulder-flexion-1` (22 % assessable) and the dev never-placed clips are refused; turn the coverage reason into the setup guidance the engine already emits (no layout change without mockups) | frozen criteria, before/after on dev + val, held-out reported untouched |
| 3 | Reps: fast partial reps missed (17/71 synthetic, ledger section 5); variable speed | criteria + synthetic + clips |
| 4 | Form framework: provenance field per threshold (who set it, approved or not) in the definitions; matrix shows it | generated matrix |
| 5 | Identity: replay challenge scenarios built from existing clips (synthetic second person) while two-person recordings are awaited; camera-motion detector prototype on the recorded sensor data (off) | criteria + results |
| 6 | Device/environment: lighting and blur measures from frames already captured (diagnostics only) | per-clip table |
| 7 | Locked comparison against this baseline, independent audit (fresh agent), GO / CONDITIONAL GO / NO-GO | final report |

Owner/physio inputs that unblock the most: time-stamped rep annotations (or 1 hour of marking with
`bench/annotation/`), two-person recordings, physio review of targets, more test phones.
