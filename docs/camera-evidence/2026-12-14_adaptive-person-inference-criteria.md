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
