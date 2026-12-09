# Measurement filter study: results (9 Dec 2026)

**Evidence: SYNTHETIC only.** Generator labels, simulated landmark noise. These numbers rank filters under controlled
perturbations; they are not real-world accuracy and do not select a filter for the engine. Raw reports and tuning
logs: `results-2026-12-09/`. Code: `filters.ts`, `study.ts` (protocol in its header, fixed before evaluation).

## Protocol

- Every filter runs at the engine's measurement-smoother position (model output -> filter -> the experimental
  `ExerciseTracker`, unchanged) and applies the engine's hidden-joint gate (visibility < 0.2 or presence < 0.5 ->
  visibility 0, filter state cleared). No filter reconstructs a joint.
- **Tuning** (grid search, objective J in `study.ts`): seeds 1-4; squat and shoulder abduction; slow, normal, fast;
  15 and 30 fps; perturbations noise, spikes, irregular, occlusion. 192 sequences per configuration.
- **Evaluation**: seeds 101-108; 10, 15, 20, 25, 30 and 60 fps; all speeds; all perturbations including `combined`
  (never seen in tuning, higher noise). 1,728 sequences per filter, about 8,600 labelled movements.
- Squat rep durations: slow 4.5 s, normal 2.8 s, fast 1.8 s (+-15%); abduction 4.0 / 2.4 / 1.4 s.

| Filter | Tuned parameters (tuning J) | Grid size |
|---|---|---|
| Unfiltered | none | - |
| Current engine One Euro | minCutoff 1.2 Hz, beta 0.05 (per coordinate unit) | not tuned (the engine as is) |
| Tuned One Euro (scale-invariant) | minCutoff 0.5 Hz, beta 5 (body lengths/s) (13.15) | 20 |
| Confidence-aware One Euro | as above + cutoff x visibility^1, innovation gate 8 (12.56) | 8 |
| Velocity-adaptive low-pass | 1-8 Hz, switch at 4 x noise speed (12.94) | 18 |
| Kalman, constant velocity | q 8, r 0.04 (body lengths), visibility-weighted, gate 4 (13.06) | 24 |

## Overall (evaluation set)

| Filter | Precision % (95% CI) | Recall % (95% CI) | False-positive reps | Partial correct % | Full correct % | Peak abs error med / p95 (deg) | Lag med / p95 (ms) | Still metric SD (deg) | Still landmark jitter (% body height) |
|---|---|---|---|---|---|---|---|---|---|
| Unfiltered | 99.8 (99.7-99.9) | 94.6 (94.2-95.0) | 19 | 98.6 | 99.3 | 2.4 / 10.0 | 0 / 10 | 2.40 | 0.78 |
| **Current engine One Euro** | 100.0 (100.0-100.0) | 95.0 (94.6-95.4) | 0 | 100.0 | **90.6** | 2.9 / 11.5 | **115 / 130** | **1.13** | 0.37 |
| Tuned One Euro | 99.9 (99.8-99.9) | 95.4 (95.0-95.7) | 11 | 99.3 | 98.4 | 1.6 / 8.9 | 25 / 45 | 1.67 | 0.42 |
| Confidence-aware One Euro | 100.0 (100.0-100.0) | 94.9 (94.5-95.3) | 0 | 100.0 | 97.7 | 1.6 / 8.1 | 35 / **115** | 1.34 | 0.42 |
| Velocity-adaptive | 99.9 (99.9-100.0) | 95.5 (95.2-95.9) | 6 | 99.7 | 98.5 | **1.4 / 7.7** | 25 / 80 | 1.58 | 0.48 |
| Kalman CV | 100.0 (99.9-100.0) | **95.6** (95.2-96.0) | 2 | 99.7 | **99.6** | 2.5 / 8.0 | **5 / 15** | 1.79 | 0.66 |

Recall is about 95% for every filter because of a filter-independent counting rule: fast partial squats (under about
1.7 s) never count, since the squat's `minRepMs: 900` is measured between its start and return thresholds. Full
squats need a total duration of about 1.6 s or more (benchmark probe: 1.4 s counts 49 of 92).

## Where the differences are (full reps scored correctly %, lag median ms)

| Condition | Current | Tuned One Euro | Confidence-aware | Velocity | Kalman |
|---|---|---|---|---|---|
| Fast reps | **79.0**, 105 | 97.0, 20 | 95.2, 35 | 97.0, 25 | 99.2, 10 |
| 10 fps | **85.1**, 115 | 95.9, 35 | 92.6, **93** | 97.1, 20 | 98.3, 5 |
| 60 fps | 93.6, 115 | 99.6, 20 | 99.5, 20 | 99.2, 60 | 100.0, 5 |
| Shoulder abduction | **85.5**, 115 | 97.2, 20 | 95.9, 30 | 97.6, 25 | 99.3, 5 |
| Combined (held-out) | 89.2, 115 | 96.8, 25 | 95.9, 35 | 96.4, 40 | 99.2, 5 |

False-positive reps by condition: unfiltered 19 (all on slow reps; 10 in `combined`, 7 in `spikes`); tuned One Euro 11;
velocity 6; Kalman 2; current and confidence-aware 0.

## What this shows (synthetic)

1. **The current measurement smoother is the main cause of full reps scored as partial in this simulation**: 9.4% of
   full reps overall, 21% of fast reps, 15% at 10 fps, 14.5% of arm raises. It lags 105-135 ms in every condition.
   Its strengths are real: no false-positive reps and the lowest still jitter (1.13 deg).
2. **Every tuned alternative removes most of that loss** (full correct 97.7-99.6%) with 5-35 ms median lag, at the
   cost of 20-60% more still jitter (1.34-1.79 deg) and, for some, a few false positives on slow movements.
3. **Kalman CV** has the lowest lag (5 ms) and the best classification, an unbiased peak (bias +0.2 deg), but the
   highest jitter of the tuned filters and a larger median peak error (2.5 deg) than the One Euro variants.
4. **The confidence-aware gate is not frame-rate aware**: at 10 fps real movement makes large per-frame steps that the
   gate holds, giving 93 ms median and up to 135 ms p95 lag. It needs a gate scaled by the frame interval before
   any further consideration.
5. **Unfiltered peaks are biased**: the extreme of a noisy signal overshoots (peak abs error 3.8 deg at 60 fps against
   1.9 at 10 fps). Low peak error alone can therefore flatter a laggy filter whose attenuation cancels that bias.

## What this does not show

- Real MediaPipe noise (heavier tails, view- and pose-dependent, left/right correlated) is not simulated; neither are
  holds, form-fault checks, side views or the display path.
- Parameters were tuned on synthetic data and may not transfer.
- Nothing here measures clinical accuracy.

## Recommendation

No engine change from this study alone. Next step, in order:
1. Replay the owner's saved diagnostic runs and any labelled recordings (`bench/run-recording.ts`) through the current
   filter, tuned One Euro, velocity-adaptive and Kalman CV, scored against the owner's counts.
2. If one alternative is at least as good as the current filter on false positives and better on full-rep scoring
   on those recordings, add it to `lib/motion-experimental` behind the `measurementSmoothing` switch as a third
   setting, and run one PHYSICAL session (A/B in one sitting, owner's counts as reference).
3. Independently of the filter choice, opportunity 6 (recompute each rep's peak on its own buffer after it closes)
   would remove attenuation from reported depth without changing live lag.

## Reproduce

```
node bench/filters/study.ts tune oneEuro        # then oneEuroConf (uses oneEuro's best), velocity, kalman
node bench/filters/study.ts eval                # writes bench/out/filter-eval.md
```
Each tuning process holds its 192 sequences in memory (about 2.3 GB); run at most two at once on an 8 GB machine.
Full study on 2 cores: about 1.5 hours.
