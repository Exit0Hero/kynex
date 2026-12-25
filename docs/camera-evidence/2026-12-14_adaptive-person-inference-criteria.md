# Phase 7: adaptive person inference. Frozen criteria (2026-12-14)

**Frozen before any implementation.** Branch `feat/adaptive-person-inference` from `4ee1422`, the accepted integrated branch.
- **Bench tooling:** copied from `feat/camera-bottleneck-isolation`.
- **Unchanged:** W1–W8, P1–P8, BG, RQ, VP and R.
- **Default off:** no adaptive inference or manual exposure by default.
- **Scope:** no new models or dependencies; test accounts only; the original engine is untouched.

## Stage 1: feasibility (bench page, phone, never two inferences at once)

| ID | Requirement |
|---|---|
| S1-1 | **Option A, one instance with `setOptions({numPoses})` switching.** Measure the time of each `setOptions` call, the first model run after a switch, steady-state model ms for each mode, and long tasks. Signs of a graph reset: a time spike, or pose availability dropping right after a switch. |
| S1-2 | **Option B, two instances (numPoses 1 and 2) used alternately.** Measure load time, per-frame cost with each instance, and the cost of the first frame after alternating. |
| S1-3 | **Schedules.** Run the one-person instance on every frame, except the two-person instance once per verification interval V ∈ {100, 200, 300, 500} ms. Measure mean model ms per frame, analysed fps and long tasks. Experimental intervals, not safety thresholds. |
| S1-4 | **Memory and heat.** Chrome total PSS (from `dumpsys meminfo`), sampled during each run, plus battery temperature before and after. |
| S1-5 | **Feasibility gate.** Stage 2 starts only if the cheaper option reduces mean model ms per frame by ≥ 25 % against two-person-every-frame at V = 200 ms or longer, with no per-switch long task over 100 ms. |

## Stage 2: candidate (only if S1-5 passes)

- **Default verification:** a two-person check every V ms.
- **Immediate verification on:** tracking loss, a frame gap, anatomical discontinuity, a jump in position or size beyond the existing continuity limits, re-acquisition, and any uncertain continuity state.
- **One-person results are never evidence of absence.** Person-continuity logic treats them as primary-only observations. Background-person memory is updated only from two-person frames.
- **When association is uncertain:** nothing is delivered until a two-person frame confirms the subject.

## Stage 3: regression

| ID | Requirement |
|---|---|
| S3-1 | **Existing criteria.** All BG and RQ tests pass unchanged. The web suite and typecheck pass. |
| S3-2 | **Annotated RGB scenarios, real inference.** Person enters, crosses, substitutes, reflection, overlapping person, brief interruption. Newcomers include larger, closer, similar-sized, and entering between checks. Annotation comes from construction (composited real single-person videos, with each person's identity known per frame) or from human annotation of a physical recording. |
| S3-3 | **Metrics against the two-person-every-frame baseline:** time until a competing person is first detected; wrong-person frames delivered to the movement engine (must be 0 where the baseline has 0); availability within 2 percentage points; rep counts unchanged on the single-person development videos. |
| S3-4 | **Performance.** Model ms −25 % or better. Record actual inference fps and end-to-end latency. 27 fps stays the Phase 7 target. |

## Stage 4: camera exposure (separate)

Compare auto exposure against manual exposure at supported settings, in bright, normal and dim light. Record frame rate, mean luma, a motion-blur proxy (mean Laplacian variance of the frame), landmark availability and visibility. Exposure never becomes a default; auto is restored wherever manual produces unsuitable images.

---
## Stage 1 results (added after freezing; the criteria above are unchanged)

**Conditions:** iQOO Neo 9, front camera at 960 × 1280, auto exposure (about 20 fps), GPU, main thread. 45 s per run with 30 s pauses between runs; battery 36.2 → 37.1 °C. Raw data is on D: under `kynex-fixtures/phone-2026-12-14-adaptive`.

| Run | Analysed fps | Mean model ms per frame | One-person p50 | Two-person p50 | Two-person share | First frame after alternating (p50) | Availability | Long tasks per min | Chrome PSS (MB) |
|---|---|---|---|---|---|---|---|---|---|
| Two people every frame (baseline) | 17.6 | 54.0 | — | 54.3 | 100 % | — | 100 % | 783 | 3732 |
| Baseline repeat | 18.0 | 52.7 | — | 53.0 | 100 % | — | 99 % | 734 | 3662 |
| Option B, V = 100 ms | 18.7 | 41.8 (−23 %) | 31.0 | 55.1 | 43 % | 41.4 | 100 % | 384 | 4127 |
| **Option B, V = 200 ms** | 19.3 | **37.1 (−31 %)** | 31.1 | 54.8 | 23 % | 42.1 | 100 % | 212 | 4000 |
| Option B, V = 200 ms, repeat | 19.0 | 37.0 (−31 %) | 30.9 | 53.8 | 23 % | 41.9 | 100 % | 203 | 4979 |
| Option B, V = 300 ms | 19.4 | 35.6 (−34 %) | 31.8 | 55.4 | 16 % | 42.9 | 100 % | 145 | 3982 |
| Option B, V = 500 ms | 19.3 | 34.6 (−36 %) | 32.1 | 54.9 | 10 % | 43.4 | 100 % | 95 | 3984 |
| **Option A (`setOptions` switching), V = 500 ms** | **2.3** | **439** | 407 | 406 | 51 % | 407 | 58 % | 137 | 3650 |

### Findings

- **S1-1, Option A (one instance, `setOptions`): rejected.**
  - Each `setOptions` call takes 40–47 ms. Every model run after a switch then takes about 400 ms, so the graph is effectively rebuilt.
  - Availability falls to 56–58 %, with 101 long tasks over 100 ms.
  - The 8 s smoke test agreed: 3 fps and switches of 44–49 ms.
- **S1-2, Option B (two instances used alternately): feasible.**
  - Loading the second instance costs 165–223 ms, once.
  - The first one-person run after a two-person run is about 11 ms dearer than steady state (42 against 31 ms).
  - Neither instance shows a reset.
- **S1-3, schedules:** at V ≥ 200 ms, model cost per frame falls 31–36 %. At V = 100 ms it falls only 23 %, below the 25 % target.
- **Throughput:** analysed fps reached 19.0–19.4, which is the camera's auto-exposure limit (about 20 fps). The 27 fps target is not reachable unless exposure changes (Stage 4).
- **S1-4, memory:**
  - The second instance adds about 250–400 MB of Chrome PSS (3.66–3.73 GB rising to 3.98–4.13 GB).
  - One repeat read 4.98 GB; treat the PSS figure as a noisy total across all Chrome processes.
  - Temperature stayed between 36 and 37 °C.
- **S1-5 gate: met for Option B at V = 200, 300 and 500 ms.** The cut is at least 25 %, and Option B adds no long tasks over 100 ms: 2 per run, the same as the baseline, both at model load.

**Not yet shown:** that person-tracking safety is preserved. That is Stage 2 and Stage 3.

---
## Stage 2 (implemented, `b6a6564`)

- **Selection:** `SubjectContinuity.selectPrimaryOnly` treats one-person frames as primary-only evidence. It never acquires, recovers, re-acquires, learns or expires background figures, and never counts a frame as a miss. Any doubt withholds the frame without changing the lock and forces the next frame to be two-person.
- **Forced checks (`needsVerification`):** no lock; interrupted; soft miss; re-acquisition in progress; streak < 3; size doubt; any rejected one-person frame.
- **Inference:** a second one-person model instance is used on the main-thread path only, behind the device test switch `kynex-adaptive-persons` (experimental engine, off by default).
- **Tests:** AP1–AP5 added. The web suite has 318 passing and 0 failing, including every BG and RQ test unchanged. No file under `lib/` changed.

## Stage 3A results: composited RGB scenarios, real inference on the phone

**Method**
- **Patient:** development subject 1, squat (good, front view).
- **Newcomer:** development subject 2 (shoulder press, or squat for substitution), cut out as a rectangle using its cached landmarks and pasted with known geometry. The reflection is a mirrored patient copy at α = 0.55.
- **Frames:** 15 fps, 180 frames per scenario. The newcomer enters at frame `ke`; three entry phases (60/61/62) for background and substitution.
- **Models:** each configuration uses fresh model instances and a fresh SubjectContinuity on identical JPEG composite frames. Held-out subjects are blocked by the server.
- **Truth:** by construction (each pasted person's transformed cached torso). Rep counts come from running the delivered frames through `live-chain.mts`, configuration A.
- **Tools:** `bench/camera/adaptive/composite.html` and `analyze3a.mjs`. Raw data is on D: under `kynex-fixtures/phone-2026-12-14-adaptive-3a`.

**Results.** V = 0 is the two-person baseline. Wrong = frames delivering a non-patient. Blind = time from entry to the first two-person frame.

| Scenario | Wrong (V 0 / 200 / 300 / 500) | Availability % | Blind ms (200 / 300 / 500) | Interruptions | Mean model ms (0 → 200) | Reps, full (0 / 200 / 300 / 500) |
|---|---|---|---|---|---|---|
| alone | 0 / 0 / 0 / 0 | 100 / 100 / 97 / 94 | 133 / 133 / 200 | 0 / 0 / 2 / 3 | 60.7 → 48.0 (−21 %) | 5 / 5 / 5 / 5 |
| background (3 phases) | 0 in every case | 100 / 100 / 58–95 / 89–93 | 0–133 / 0–133 / 67–200 | 0 / 0 / 2–4 / 4–6 | 62.6–63.1 → 34.1–48.0 | (5,5,5) / (6,5,5) / (5,6,3) / (6,6,5) |
| crossing | 0 / 0 / 0 / 0 | 90 / 88 / 84 / 84 | 133 / 133 / 200 | 1 / 2 / 3 / 3 | 62.9 → 51.0 (−19 %) | 3 / 3 / 3 / 3 |
| substitution (3 phases) | **94–103 / 101–108 / 100–106 / 98–109** | 95–100 | 0–67 / 0–67 / 67 | 4–7 | 58.9–63.3 → 49.8–51.7 (−15 to −21 %) | (4,5,4) / (5,5,4) / (4,3,5) / (5,4,5) |
| larger | 0 / 0 / 0 / 0 | 100 / 100 / 96 / 98 | 133 / 0 / 200 | 0 / 0 / 3 / 1 | 54.9 → 49.1 (−11 %) | 6 / 5 / 5 / 5 |
| overlap | **9 / 7 / 11 / 4** | 51 / 59 / 70 / 78 | 67 / 133 / 200 | 7 / 9 / 13 / 9 | 62.9 → 56.7 (−10 %) | 2 / 3 / 2 / 3 |
| disappear and return | 0 / 0 / 0 / 0 | 97 / 97 / 93 / 89 | 133 / 67 / 67 | 2 / 2 / 5 / 6 | 61.0 → 49.3 (−19 %) | 3 / 2 / 3 / 2 |
| reflection | 0 / 0 / 0 / 0 | 100 / 100 / 98 / 98 | 133 / 133 / 200 | 0 / 0 / 1 / 1 | 68.2 → 49.6 (−27 %) | 6 / 6 / 5 / 6 |

Readiness confirmations: 1 in crossing and disappearance for every configuration, 2 in baseline overlap; otherwise 0.

## Stage 3A verdict: all three candidates rejected

**V = 200 (primary candidate): rejected.**
1. **More wrong-person frames** than the baseline in all three substitution phases (+5, +9, +7 frames). The baseline itself fails substitution: the known same-sized-substitution limitation.
2. **Model cost cut of only 10–27 %** (median about 19 %) on these 15 fps composites. That misses the 25 % target. Two-person frames are a 34–45 % share here, against 23 % in the live 20 fps Stage 1 run.
3. **Rep count changes against the baseline** in 5 of 12 scenarios, by ±1 rep. These can't be classed as false or correct without rep truth, and baseline run-to-run variation wasn't measured.

**V = 300 and 500: rejected.** Interruptions and availability losses appear in benign scenarios (alone 97 / 94 %; background down to 58 %), more wrong frames in overlap at V = 300, and the same substitution excess.

**Limitations**
- Composites are artificial: rectangular cut-outs and flat lighting.
- One run per configuration, so GPU non-determinism isn't quantified.
- The background newcomer (scale 0.55) was never detected even by the baseline, so that scenario tests only the patient's continuity.

**Stage 3B, physical testing: not started** (gated on Stage 3A passing). Adaptive inference stays off.
