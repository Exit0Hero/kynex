# Handover: Movement Intelligence V1 (days 1–4 done, experimentally; day 4D accepted at 7a60e1a)

## Status and outstanding validation (read first)
Day 4 (4A–4D) is implemented experimentally. These are still outstanding:
- **Multi-person video validation:** the composited multi-person scenario was never run. Association and arbitration
  are covered only by unit tests (D-36).
- **Smartphone testing:** every Movement Intelligence V1 result so far is from desktop Chrome on recorded video.
  Nothing has run on the phone.
- **Independent anatomical accuracy validation:** none. Every figure is model output or disagreement between models,
  not accuracy (D-37). The physical reference protocol (feat/independent-movement-validation) still needs the owner's
  review.

**Next milestone:** day 5, advanced 3D intelligence. It waits for the owner's brief, under the task-briefing workflow.
The roadmap is unchanged.

This handover is for the next coding agent. Days 1–3 are done and accepted; day 4 (fusion) has not been started.

## Where the work is
- **Repository:** Exit0Hero/kynex.
- **Branch:** `feat/movement-intelligence-v1`, created from `dev/kynex-integrated` 4ee1422.
- **Accepted day 3 commit:** `929c76d`. This handover is committed on top of it.
- **Detail:** design and evidence are in `docs/camera-evidence/2026-12-14_movement-intelligence-v1-day1.md` (one file
  with sections for days 1–3). The defects are in `docs/camera-evidence/DEFECT-REGISTER.md`.

## Files
| Day | Purpose | File |
|---|---|---|
| 1 | Registry and observation contract | `lib/motion-experimental/src/models/registry.ts` (exported as `models`) |
| 1 | Browser adapters | `artifacts/web/src/lib/models/adapters.ts`: `createAdapters()`, `createModelRegistry()`, `videoFrames()` |
| 1 | Movement Lab tab | `artifacts/web/src/pages/lab/ModelComparePanel.tsx` |
| 2 | Anatomical interface | `lib/motion-experimental/src/models/anatomy.ts` (exported as `modelAnatomy`) |
| 3 | Orchestrator | `lib/motion-experimental/src/models/orchestrator.ts` (exported as `orchestration`) |
| 3 | Video runner | `artifacts/web/src/lib/models/orchestration-run.ts` |
| 3 | Movement Lab tab | `artifacts/web/src/pages/lab/OrchestrationPanel.tsx` |
| all | Tests | `lib/motion-experimental/test/model-{registry,anatomy,orchestrator}.test.ts` |

The tabs are mounted in `artifacts/web/src/pages/lab/MovementLabPage.tsx`.

Development only (not in the production build):
- Pages: `artifacts/web/dev/model-registry.*`, `model-compare.*`, `orchestration.*`.
- Drivers: `bench/models/registry-demo.mjs`, `bench/models/orchestration-demo.mjs`. They need `PLAYWRIGHT_DIR` (a
  folder where playwright-core is installed) and `CHROME`.
- Model files are git-ignored. Copy `public/models`, `public/tfjs` and `public/regional` from an existing local
  checkout.

## Interfaces
### Registry (`registry.ts`)
- **Model input:** `ModelInput { frameId, t, width, height, image, roi? }`.
- **Adapter:** `ModelAdapter { descriptor, init(), infer(input), dispose() }`.
- **Model output:** `ModelObservation { modelId, frameId, t, imageWidth, imageHeight, latencyMs, sets: LandmarkSet[], notes? }`.
  - `sets` is empty when nothing was found.
- **Landmark set:** `LandmarkSet { label, space, confidenceKind, instanceScore?, handedness?, landmarks }`.
  - `space`: `image-normalized`, `world-metric-hip-centred` or `world-metric-hand-centred`.
  - `confidenceKind`: `mp-visibility`, `movenet-score` or `none`.
- **Descriptor:** `ModelDescriptor { id, family, landmarkCount, landmarkScheme, spaces, confidenceKind, limitations, availability }`.
- **Model IDs:** `mp-pose-full`, `movenet-lightning`, `movenet-thunder`, `mp-hand`, `mp-face`, and `rtmw3d-x` (always
  unavailable).
- **`ModelRegistry`:** one active model, serialised calls, and `compare()` for running models one after another on the
  same frames.

### Anatomy (`anatomy.ts`)
- **`toAnatomical(observation)`** returns
  `AnatomicalObservation { points: AnatomicalPoint[], unavailable: id[], unmapped: native[] }`.
  - Identifiers are the Phase 6 schema's.
  - Each point has a `status`: `observed`, `uncertain` or `derived`.
  - Each mapped point has a `correspondence`: `native` or `approximate`.
- **`disagreements(observations)`** gives the pairwise image distance (px) per identifier and frame. It never averages.
- **`cropSetToFrame()`** maps crop coordinates back to the full frame.
- **Lookups:** `coverageOf(layout)` and `poseIdOf(index)`.

### Orchestrator (`orchestrator.ts`)
- **Policy data:**
  - `POLICIES` holds one entry per exercise (all 25): `{ regional, footDetail, rationale }`.
  - `requiredIds(exerciseId)` gives the exercise's required points.
- **`planFor(exerciseId, { models, budgetMs, estimatesMs, view? })`** returns `PlanEntry[]`, each
  `{ modelId, role, run, reason }`.
  - `role` is `primary`, `regional`, `verification` or `unavailable`.
- **Lifecycle:**
  1. `new Orchestrator(adapters, { budgetMs, onFrame, onSkip })`.
  2. `setExercise(id)`.
  3. `submit(input)`: the orchestrator takes ownership of the image and closes it.
  4. `flush()`.
  5. `stop()`.
- **Inspection:** `stats`, `estimates()`, `warmupMs`.
- **Per-frame output:** `OrchestratedFrame { frameId, t, exerciseId, generation, plan, executions, observations[{ role, target, observation }], anatomy, verification, disagreements }`.
- **Skips:** `SkipRecord.reason` is `superseded`, `stale`, `not-running`, `exercise-changed` or `stopped`.
- **Verification:** `VerificationRecord.secondary` is `not-run`, `missing` or `observed`. There is never a "verified"
  state.

## Existing fusion components to reuse on day 4 (`lib/motion-experimental/src/`)
- **Fusion graph:** `extended/graph.ts`, with a source per identifier (first available wins, never averaged). It
  includes `HandAttachment` (attaching a hand to a side by pose wrist, continuity or handedness).
- **Schema:** `extended/schema.ts` (130 identifiers; detected, derived or estimated).
- **Crops:** `extended/crop.ts` (`handRoi`, `faceRoi`, `cropToFrame`).
- **Regional analysis:** `extended/regional.ts` and `extended/temporal.ts`.
- **Regional scheduling:** `extended/scheduler.ts`.
- **Earlier secondary-model work:** `secondary/{arbitration,verifier,orchestrator,adapters}.ts`.
  - This comes from the Phase 3–5 secondary-model verification, which is off by default.
- **Reliability and filtering:** `movement.ts` (`RELIABLE_VISIBILITY` = 0.5) and `filters.ts` (`PoseSmoother`).
  - Don't change the smoothing: see D-11.

## Day 4A and 4B (done)
- **4A:** `src/models/fusion.ts` (exported as `fusion`) provides `arbitrate(primary, others, tolerancePx)`.
  - It keeps the primary point, with its model and origin.
  - Each point comes out as `compatible`, `conflicting` (the primary is kept but marked uncertain), `approximate`,
    `primary-only` or `unavailable`.
  - It rejects observations that are stale, from a different subject, from an unknown subject, or from a different
    image size.
- **4B:** setting `OrchestratorOptions.toleranceDiag` (0.005, 0.01 or 0.02 of the image diagonal; all experimental)
  adds `OrchestratedFrame.arbitration`.
  - Subject association: the primary model defines the subject; a regional crop placed from this frame's primary pose
    is associated with it; anything else is unknown (null) and never confirms.
  - The Orchestration tab has a tolerance selector and an outcome summary.
- **Tests:** `test/model-fusion.test.ts`, plus the day 4B test in `test/model-orchestrator.test.ts`.
- **Still open:** a continuity-based association for full-frame verification models (D-33), validation of the
  tolerance values (D-34), and phone runs.

## Day 4C (done)
- **Association module:** `src/models/association.ts` (exported as `association`).
  - `associate(primary, secondary, normRoi)` returns `same`, `different`, `ambiguous`, `insufficient` or `stale`.
  - It reuses the Phase 4 torso-anchor limits.
  - A crop is required, but it counts only as supporting evidence.
  - The anchors used for association are removed before arbitration, so they can't also confirm the primary.
- **Orchestrator:** the verifier now runs on `roiAround()` of the primary pose, through the MoveNet adapter's `roi`.
  - `OrchestratedFrame.association` records the decision.
  - Only `same` gets the primary's subject; `different` is a separate subject; everything else is unknown.
- **Finding:** COCO points stay "approximate" (D-35). MoveNet provides distances as support but never confirms.
- **Not done:** the composited multi-person run (D-36).

## Day 4D (done)
- **Module:** `src/models/measure-compare.ts` (exported as `measureCompare`).
  - `compareMeasurements(primaryAnat, secondaryAnat, association, view)` compares knee flexion, elbow flexion,
    shoulder inclination and torso inclination.
  - It uses 2D image-plane points only, aspect-corrected, and observed points only. The association must be "same".
  - The viewpoint must suit each measurement: flexion needs a side view; shoulder inclination needs a front view;
    torso inclination works in either, with its plane named.
  - Each record lists its approximate landmark definitions and whether it uses the association anchors.
  - It records disagreement only, and promotes neither model.
- **Orchestrator:** `OrchestratedFrame.measurements` is filled when the verifier is associated. The viewpoint comes from
  `setView()`, which the tab sets through its new Viewpoint selector.
- **Evidence:** D-37. The composited multi-person scenario is still not run (D-36).

## Day 4 integration points (original notes)
- **Input:** `OrchestratedFrame.anatomy`, which is per model and kept separate.
- **Where fusion goes:** a new module after `Orchestrator.process()`. Leave `toAnatomical` unchanged.
- **Source choice:** reuse the graph.ts "first available source, in priority order" rule. Don't average across models
  (an owner rule).
- **Disagreement:** keep `verification` and `disagreements` as evidence. Disagreement is not accuracy.
- **Display:** add any fused view to `OrchestrationPanel` (Movement Lab only).

## Constraints (owner rules)
- **Protected code:** don't change `lib/motion` (the original engine), the exercise camera, `ExerciseRun.tsx` or
  `pose.ts`. The 288 replays must stay identical to 4ee1422.
- **Access:** experimental features are for test accounts and Movement Lab only. Nothing reaches patients.
- **Scope:** no new models or dependencies, no SAM, no Skeleton V2, no training. Phase 7 (performance) and Phase 9
  (RTMW3D, A5 RAM gate) are paused.
- **Rejected candidates:** don't integrate GPU worker eb4ebaf, adaptive inference d29de3e, SSD detector 6fce4fd or
  world-flip candidate c883a1f.
- **Data:** don't invent landmarks or ground truth, and don't treat model output as truth. Leave held-out Multi-View
  subjects 19–26 untouched.
- **Git:** push only to the fork. No force-push, no merge to main, no production deployment. Never commit secrets,
  `.env` files or recordings.
- **Disk:** keep data and caches on D: (C: is nearly full). Use `TEMP=D:/dev/tmp`.
- **Commits:** keep LF line endings. Don't use TypeScript constructor parameter properties (`erasableSyntaxOnly`).

## Test commands
Always limit tests to two processes at a time (D-32).

| Check | Command |
|---|---|
| Experimental engine | `cd lib/motion-experimental && TEMP=D:/dev/tmp node --test --test-concurrency=2 --test-reporter=tap "test/**/*.test.ts"` (943 pass) |
| Original engine | `cd lib/motion && node --test --test-concurrency=2 --test-reporter=tap "test/**/*.test.ts"` (41 pass) |
| Web | `cd artifacts/web && node --test --test-concurrency=2 --test-reporter=tap "src/**/*.test.ts"` (313 pass, 3 todo) |
| Type-check | `node ../../node_modules/.pnpm/node_modules/typescript/bin/tsc -p tsconfig.json --noEmit`, in both packages |
| 288 replays | `npx tsx docs/dev-notes/2026-12-13/scripts/analysis/ident2.mts <ABSOLUTE path>/lib/motion-experimental out.json`, on this branch and on 4ee1422, then compare the two JSON files |

The replay script needs the local, private phone fixture `D:/dev/kynex-fixtures/phone-2026-12-11/diag.json.gz`.

## Defects and limitations (D-01 to D-37; D-33 and D-34 added on day 4B, D-35 and D-36 on day 4C, D-37 on day 4D)
Full evidence and status are in `docs/camera-evidence/DEFECT-REGISTER.md`.

### Person tracking
- D-01: stale background memory (fixed in a226bd5; not physically verified).
- D-02: same-sized person substitution.
- D-03: a mirror, TV or poster blocks the first lock.
- D-04: overlap withholds frames.
- D-05: provisional body-size range.

### Viewpoint
- D-06: a rep can count when its top passes during a gap under 1 s.

### Calf raise
- D-07: no accepted architecture.

### Pose model and measurement
- D-08: feet and ankles unreliable.
- D-09: far leg available 24 % of frames in side views.
- D-10: visibility gate admits joints at 0.2–0.5.
- D-11: smoothing attenuates movement peaks.
- D-12: 2D and 3D agree only in side views.
- D-13: world-frame flips.
- D-14: far heel unstable; thigh-length bias.

### Neck
- D-15: neck tracking poor; face-assisted counting disabled.

### Classification and library
- D-16: partial-rep classification unverified.
- D-17: shared exercise-library risks BL-1 to BL-10.
- D-18: physical retest, 2 of 9 exercises satisfactory.

### Performance
- D-19: 13–15 poses per second.
- D-20: auto-exposure caps the camera at about 20 fps.
- D-21: two-person inference costs.
- D-22: GPU worker rejected.
- D-23: adaptive inference and detector rejected.

### Fixed and awaiting physical confirmation
- D-24: End Set (fixed).
- D-25: framing (fixed; physical confirmation pending).

### Movement Lab
- D-26: MoveNet start-up 6–7 s.
- D-27: first-call warm-up of 1.6–5 s; frames superseded during it.
- D-28: unexplained stall on the day 1 cold run.
- D-30: hand handedness is the model's own label.
- D-31: one demo timeout, unexplained.

### Phase 9 and the dev machine
- D-29: RTMW3D blocked at the A5 gate.
- D-32: test suite stalls on low RAM; run it with `--test-concurrency=2`.

## Next action
Day 4 fusion needs the owner's brief first: under the task-briefing workflow, nothing starts automatically.
