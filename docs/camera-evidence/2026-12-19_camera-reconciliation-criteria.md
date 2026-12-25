# Camera reconciliation 19 Dec 2026: frozen acceptance criteria (before implementation)

Base: `main` at `513a198` (PR #59, full upstream sync). Branch: `consolidate/camera-reconciliation-2026-12-19`.
Backup of the base: `backup/main-513a198-2026-12-19`.
These criteria were written after the audit and before any code change. They are not changed after implementation.
At most two attempts per item; a failed item is reverted and reported.

Evidence tiers as in `CAMERA_ROADMAP.md`: SOURCE, UNIT/SIMULATED, INTEGRATION, RECORDED VIDEO, PHYSICAL, CLINICAL.
Nothing in this work reaches PHYSICAL or CLINICAL evidence.

## Global gates (every commit)

- G1 `pnpm typecheck` passes for all packages.
- G2 All package tests pass (lib/motion, lib/motion-experimental, artifacts/web, artifacts/api-server); no existing test
  is changed or removed.
- G3 Web production build (`vite build` + `check-dist`) passes. The pose-model download step cannot run in this sandbox
  (network policy); this is recorded as a limitation, not a pass.
- G4 `bench:test` and `bench:typecheck` pass.
- G5 `lib/motion/` (original engine) is unchanged: `git diff 513a198 -- lib/motion` is empty.
- G6 No database migration, no API change, no change to patient (non-test) behaviour.
- G7 Public-fixture replay identity (`bench/camera/identity.ts`, 4 committed development clips x 25 exercises x 2 modes =
  200 replays): identical to the base unless the item below says which replays may change.

## R1. Recover lost regression tests (test-only)

From `feat/multi-model-movement-engine` (PR #14): `camera-dropouts.test.ts` (4 tests, Claude's dropout regressions) and
`display-presence.test.ts` (2 tests). Accept if: they pass unmodified against the base engine (SIMULATED); no source
change. Purpose: they guard behaviour that main already has but no test in main names.

## R2. Replay identity check that needs no private data

`bench/camera/identity.ts`. Accept if: two runs on the same code are identical (200/200); a deliberate behaviour change
is detected (non-zero changed count); runs in under 60 s on this machine.

## R3. Recover research evidence of 14 Dec branches (documents and bench tooling only)

From `feat/independent-movement-validation`, `feat/lightweight-person-detector`, `feat/rtmw3d-evaluation`,
`feat/anatomical-reliability-v2`, `feat/camera-bottleneck-isolation`, `feat/camera-performance-v2`,
`feat/adaptive-person-inference`. Accept if: only `docs/` and `bench/` files are added; no application or engine source
is added or changed; the rejected candidates' code (world-flip filter, LatestFrame worker path, adaptive two-instance
inference, SSD person detector, RTMW3D pilot) is **not** brought into the app; G4 still passes.

## R4. Side-view one-sided exercises: choose the side when the exercise starts (experimental engine)

Defect (SOURCE `lib/motion-experimental/src/tracker.ts:697-698`; SIMULATED): a one-sided exercise without an explicit side
locks the measured side on the first frame. If the person first faces the camera and then turns side-on, the locked side
is the far, hidden one: the set stays "not visible" and counts 0 of 3 reps (synthetic shoulder flexion). Without the
facing-camera start it counts 3 of 3. The same defect was fixed in the original line by `b9f5de0` (M2, never merged;
QUOTED from its commit message, not re-measured: a real side-view phone recording went from 0-1 of 7 to 7 of 7 reps).
Adaptation (not a cherry-pick; `lib/motion` is not touched):
- only `laterality: "unilateral"` exercises with `view: "side"` and no explicit side (single-leg stance, front view, is
  unchanged);
- before the first rep or hold starts, the side changes only when the other side is clearly more visible
  (`SIDE_MARGIN`) for `SIDE_SWITCH_MS`; this reuses the engine's existing side-continuity constants;
- the side is locked when the first rep becomes active or the first hold starts, and never changes after that.

Accept if:
- SL1 facing-camera start then side-on (far side visibility 0.05): 3 of 3 reps on the near side (SIMULATED);
- SL2 side-on from the first frame: unchanged, 3 of 3;
- SL3 explicit side: unchanged (a set prescribed for the left side never measures the right);
- SL4 after the first rep has started, a later visibility swap does not change the side;
- SL5 `single-leg-stance` and all non-side-view exercises: replays identical (G7);
- SL6 G7 replays may change only for the five side-view one-sided exercises; every change is listed in the report.

## R5. Care > Learn > Try it uses the same engine selection as prescribed sessions

Defect (SOURCE `artifacts/web/src/pages/TryItPage.tsx:1-12,141`): Try it imports the original engine directly and calls
`useCamera(onFrame)` with no engine, so test accounts never exercise the experimental engine, its switches or the
remediation work outside a prescribed session.
Change: Try it takes the engine from `useMotionEngine()` (the same gate as `ExerciseRun`). Real patients and staff get
the original engine exactly as today (fail closed); test accounts get the experimental engine with its default
switches; the screen layout is unchanged.
Accept if:
- TI1 non-test accounts: same tracker class, smoother and coach as before (UNIT on the selection helper);
- TI2 test accounts with the experimental choice: the experimental tracker, smoother, switches and coach;
- TI3 while the account is loading, nothing starts (no tracker with an unknown engine);
- TI4 no visual layout change (same components and classes; owner rule D-055 needs no mockup);
- G1-G6.

## Not in scope (owner decisions; see the reconciliation report)

- Image-plane measurement for side-view knee/elbow checks and front-view shoulder abduction (M2 `165acd7`, `21d44db`,
  `44f78bf`, `b9f5de0` measurement parts). The 14 Dec regional-depth findings recorded "evaluation only, not a
  substitution" until ground truth exists.
- A live range meter on the patient camera screen (PR #14 `range-feedback.ts`): a layout change (D-055 mockups first).
