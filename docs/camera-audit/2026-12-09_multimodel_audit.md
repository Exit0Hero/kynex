# Audit: existing multi-model implementation (`feat/multi-model-movement-engine` @ `e66cdd5`)

Auditor: Claude (Opus 5.5), 9 Dec 2026. Evidence: SOURCE (code read) and UNIT (its tests executed here:
web 145/145, experimental 203/203, original engine 44/44, all pass). No model was executed: model assets
(Kaggle MoveNet, OpenMMLab RTMPose/RTMW) cannot be downloaded from this sandbox, and no browser or phone was available.
Nothing below is a measured accuracy or latency result for any secondary model.

## Summary

The branch is careful engineering in many places (staleness, subject matching, no invented depth, failure fallback,
a latency-pressure scheduler). Its problems are (1) two arbitration behaviours that contradict the programme's rules,
(2) per-inference model reloading, (3) no per-model switches, (4) edits to the original engine, and (5) no measured
evidence that any secondary model improves anything.

## Component verdicts

| Component | Verdict | Evidence |
|---|---|---|
| `multi-model.worker.ts`: optional model loading | **Functional design.** Each model is offered only if its asset exists; failures are reported per model; no models -> "unavailable" | SOURCE |
| `multi-model-live.ts`: failure handling | **Functional.** A failed model is removed and the others continue; the worker can be stopped; 30 s init timeout | SOURCE |
| `multi-model-live.ts`: cadence | **Functional.** At most one inference in flight, no queue, >= 800 ms apart; backs off after > 200 ms inference | SOURCE |
| `specialist-scheduler.ts` (`SpecialistScheduler`) | **Functional, keep.** Admits a specialist capture only after warm-up frames of healthy primary cost and frame gaps; pauses on pressure | SOURCE |
| `compareModels` staleness/subject checks | **Functional, keep.** <= 250 ms, same aspect, torso anchors consistent, exactly one matching candidate or "ambiguous" | SOURCE + UNIT |
| `movenet-adapter.ts` decode/letterbox | **Functional.** COCO-17 -> MediaPipe-33 mapping, z = NaN (no invented depth), out-of-range points rejected | UNIT |
| `rtm-adapter.ts` SimCC decode/projection | **Functional, unvalidated.** Shape-checked decode; responses are not calibrated probabilities (the code says so); RTM excluded from live samples ("research-only") | UNIT |
| `compareModels` "agreed" path | **Defective for this programme.** Moves the primary point 25% toward the secondary's point (capped). The overlay then shows coordinates no single model produced | SOURCE (`multi-model.ts`) |
| `arbitrateModels` | **Defective for this programme.** Averages coordinates across model families ("blind averaging") | SOURCE |
| `regional-fusion.ts` | **Partially functional, unvalidated.** Bounded crop corrections with edge-length consistency; still a blend of coordinates; research display only | SOURCE + UNIT |
| `regional-movement.ts` | **Partially functional, diagnostic.** Relative yaw/tilt proxies with a captured reference; thresholds stated as arbitrary; not used for counting | SOURCE + UNIT |
| `regional-face.worker.ts` | **Functional, scoped.** 12 face anchors for head-orientation proxies; no identification | SOURCE |
| Heavy model in the worker | **Defective (performance).** Created and closed for every inference (~30 MB load per call) | SOURCE (`heavyCandidates`) |
| `RTMRuntime` | **Defective (performance).** ONNX session released after every inference (`finally rtm.release()`), so each call reloads the model | SOURCE |
| "lite" as a verifier | **Weak evidence.** MediaPipe Lite shares architecture and training with the primary (Full); its agreement is not independent confirmation (the code treats only MoveNet as independent, correctly) | SOURCE |
| Model enablement | **Missing control.** Availability depends on which asset files exist, not on per-model switches | SOURCE |
| Triggering | **Missing.** Secondaries run on a timer whenever due; nothing ties them to low primary confidence, anatomical inconsistency or exercise needs | SOURCE |
| Integration into `pose.ts` | **Unnecessarily coupled.** The primary model reads from the specialist's captured canvas on frames where a specialist is admitted; diverges from the consolidated `pose.ts` (switches, frame clock, subject selection) | SOURCE |
| `lib/motion` changes (`subject.ts`, index export) | **Violates the constraint** that the original engine is not modified | SOURCE |
| Tracker robustness changes in `lib/motion-experimental/src/tracker.ts` | **Plausibly useful, separately reviewable**: reject non-monotonic timestamps; reset placement/baseline after a gap; do not count on frames known to be out of place; break holds after long gaps | SOURCE + UNIT |
| Evidence of benefit | **None.** No recorded-video or physical comparison shows any secondary model improving counting, angles or continuity | - |

## Decisions for `feat/truemotion-multimodel-v2`

1. Do not merge the branch. Do not touch `lib/motion`.
2. Reuse, unchanged, the pure and tested pieces: COCO-17 mapping and letterbox/decoding (MoveNet), SimCC decoding
   (RTM), and the latency-pressure idea of `SpecialistScheduler`.
3. Replace coordinate blending with **veto-only arbitration**: a secondary model can confirm a primary joint or make it
   unavailable; it never moves a coordinate, never supplies depth, and never fills in a joint the primary did not
   observe.
4. Replace the timer with **need-triggered orchestration**: secondary inference only when required joints are
   low-confidence, anatomically inconsistent or swap-flagged, or at a low audit rate if switched on; hard budgets
   suspend all secondaries; one in flight; per-model switches, all off by default.
5. Keep models loaded between calls (no per-inference reload) and exclude MediaPipe Heavy from live use (load cost),
   pending phone measurements.
6. Live wiring of model runtimes is left for a session with a browser and the model assets: the orchestration and
   arbitration core is platform-independent and tested; the worker integration needs INTEGRATION and PHYSICAL testing.
