---
name: kynex-camera-architecture
description: Map and guard the Kynex camera pipeline: module ownership, data flow, where a change belongs, and preventing duplicate implementations. Use before any change that touches more than one camera module.
---

# Kynex camera architecture

## When to use
Before adding or moving camera code; when a change seems to need a "new engine", "new lab" or a second tracker.

## Inputs
The proposed change; the current branch (`git log --oneline -1`).

## Outputs
Which module owns the change, its inputs/outputs, the tests that cover it, and a yes/no on duplication.

## Pipeline (verify against source before relying on it)
camera `artifacts/web/src/lib/pose.ts` (useCamera, MediaPipe PoseLandmarker, GPU with 20 s CPU fallback `gpu-setup.ts`)
-> `SubjectContinuity` (`lib/subject-continuity.ts`, one-person mode for patients since 51b5864)
-> `PoseIntegrity` (`lib/pose-integrity.ts`) -> `PoseSmoother` (measurement, `keepUnsmoothed`) / `DisplaySmoother` (drawing only)
-> `ExerciseRun.tsx` onFrame -> `ExerciseTracker.update` (`lib/motion-experimental/src/tracker.ts`)
-> events (rep / partial / uncertain / fault / placement / view ...) -> coach, `drawPose`, session results.
Exercise definitions: `lib/motion-experimental/src/exercises/`. Switches: `artifacts/web/src/lib/camera-switches.ts`.
Diagnostics export (test accounts): `artifacts/web/src/lib/camera-diag.ts`; replay: `bench/camera/replay-diag.ts`.

## Workflow
1. Grep for an existing implementation of the capability (`rg -n "<concept>" lib/motion-experimental artifacts/web/src/lib`).
2. Extend the owning module; add an optional field rather than a parallel type.
3. Keep `SessionResult` changes additive and optional (the server stores a summary, not the raw result).
4. Update `docs/CAMERA-ENGINE-INDEX.md` if a module boundary changes.

## Mandatory validation
`pnpm check`; replay of the labelled clips shows identical counts unless the change is meant to alter counting.

## Failure conditions
A second tracker, a second smoother in the patient path, or a module that bypasses SubjectContinuity.

## Safety restrictions (all Kynex camera skills)
- `lib/motion/` is frozen; engine changes go in `lib/motion-experimental/`. One unified engine; no parallel live camera path.
- New behaviour ships behind a switch in `artifacts/web/src/lib/camera-switches.ts`, off by default; failed candidates stay off.
- Freeze acceptance criteria in `bench/results/<date>-<topic>/CRITERIA.md`, commit and push them BEFORE results. At most
  two attempts per item (a third only with the owner's written approval). Never tune on held-out data.
- Never use the engine's own output or a model prediction as ground truth. Label every claim with its evidence tier:
  SOURCE / UNIT / INTEGRATION / RECORDED VIDEO / PHYSICAL / CLINICAL.
- No clinical threshold changes without physiotherapist approval. Never claim TrueMotion equivalence.
- Private recordings, diagnostics and landmarks stay outside git (`../data (next to the repo)/`). No secrets in commits.
- Never merge PR #60 or deploy to patients without the owner's explicit approval. `pnpm check` must pass before a push.
