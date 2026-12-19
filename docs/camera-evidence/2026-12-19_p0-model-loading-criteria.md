# P0: "Failed to parse model JSON … /models/secondary/movenet-lightning.json" (frozen before the fix)

Base: `consolidate/camera-reconciliation-2026-12-19` at `289ef6d` (PR #60). Written after reproducing the failure and
before changing code. Not changed afterwards. At most two attempts per item.

## Root cause (evidence)

1. **The files were never there.** MoveNet (`public/models/secondary/movenet-*.json/.bin`), the regional hand/face
   bundles and the TF.js WASM runtime are opt-in (`scripts/secondary-assets.mjs`); `pnpm dev`, `pnpm build` and
   `pnpm check` fetch only the primary pose model. A fresh clone or Codespace has none of them. (SOURCE: root
   `package.json` `dev`/`build`; `secondary-assets.mjs` header "never part of build".)
2. **The development server hides the 404.** Vite runs with `appType: "spa"` (`api-server/src/web.ts:15`), so any
   missing file is answered with `index.html`, status 200, `text/html`. TF.js then fails to parse HTML as model JSON.
   Reproduced on `289ef6d` with `pnpm dev`: `/models/secondary/movenet-lightning.json`, `-thunder.json`,
   `/models/regional/hand_landmarker.task`, `/tfjs/wasm/tfjs-backend-wasm.wasm` and (in this sandbox)
   `/models/pose_landmarker_full.task` all return `200 text/html 912 B <!doctype html>`. The production server answers
   404 for `/models`, but `/tfjs/` is missing from its static list (`web.ts:24`), so it also falls through to `index.html`.
3. **Movement Lab treats optional models as mandatory.** `createAdapters()` declares MoveNet and regional models
   `available` without checking; the squat plan (the Live Intelligence default) includes MoveNet Lightning as a
   verifier; `Orchestrator.setExercise` awaits every planned `init()` and the first rejection aborts the whole run
   (`orchestrator.ts:248`); `live-orchestration.ts:102,112` and `capture-readiness.ts:19` also stop on any model error.
   So a missing optional verifier stopped the primary model too.
4. Patient camera (prescribed sessions, Try it) is **not** affected: MoveNet there is off by default and its client
   resolves `{ ok: false }` without blocking the primary (`secondary/client.ts:12`).

## Acceptance criteria

- P0-1 Development server: a missing file under `/models/`, `/mediapipe/`, `/tfjs/`, `/avatar/`, `/exercise-videos/`
  returns 404, never `index.html`. Production: the same, including `/tfjs/`. App routes still get `index.html`.
- P0-2 Before a model is loaded, its asset is checked. A missing or HTML response gives a specific message naming the
  file and the command that installs it, not a parse error. A valid TF.js model JSON with existing weight files passes.
- P0-3 An optional model (anything but the planned primary) that fails to start is marked unavailable with its reason;
  `setExercise` completes; frames are delivered by the primary; the plan reports the model as unavailable.
- P0-4 A failing primary still fails `setExercise` with a clear message (no silent run without the primary).
- P0-5 An optional model that keeps failing during the run (3 consecutive errors) is switched off for the rest of the
  run; the run continues; the live test and its preflight stop only on primary errors.
- P0-6 The Live Intelligence panel shows which models are unavailable and why, and keeps running.
- P0-7 Regression tests for P0-1…P0-5, including the exact failure: an HTML body served for
  `/models/secondary/movenet-lightning.json`.
- P0-8 Asset integrity check: every model JSON present parses, every weight shard it names exists and has the size
  its manifest implies; WASM files start with `\0asm`; `.task` bundles are ZIP files. Runs in `check-dist` (build) and
  against a running server (browser E2E).
- P0-9 Browser: with MoveNet absent, Live Intelligence runs on the primary, shows MoveNet unavailable and delivers
  frames; with MoveNet installed, it loads. Real video, not synthetic landmarks.
- Gates: `pnpm typecheck`, all tests, web build, bench test/typecheck, replay identity 200/200 (no tracker change).
