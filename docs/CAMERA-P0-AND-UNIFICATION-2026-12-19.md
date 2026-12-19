# Camera P0 repair and one-engine unification (19 Dec 2026)

| | |
|---|---|
| Base | `consolidate/camera-reconciliation-2026-12-19` at `289ef6d` (PR #60) |
| Commits | 7 on top of `289ef6d` (section 11) · 28 files, +872 / −111 |
| `lib/motion/` | Unchanged (frozen offline baseline) |
| Database | No migration. API: one validation rule relaxed (U4) |
| Recommendation | **NO-GO for merging into main. GO for physical testing of this branch** (section 12) |

Evidence tiers: SOURCE, UNIT, INTEGRATION (browser on the running app, real video), PHYSICAL, CLINICAL. **Nothing here
reaches PHYSICAL or CLINICAL.**

## 1. Verified root cause

"Failed to parse model JSON … /models/secondary/movenet-lightning.json" had three layers. All three were reproduced and
are covered by regression tests.

1. **The MoveNet files were never installed.** MoveNet, the hand/face models, their worker and the TF.js WASM runtime
   are opt-in (`pnpm --filter @kynex/web secondary-assets [--regional]`). `pnpm dev`, `build` and `check` fetch only
   the primary pose model, so a fresh Codespace has none of them.
2. **The development server hid the 404.** Vite runs with `appType: "spa"`, so a missing file was answered with
   `index.html` (200, `text/html`), and TF.js reported a JSON parse error instead of "not found". Reproduced on
   `289ef6d`: every missing model file returned `200 text/html 912 B <!doctype html>`. Production returned 404 for
   `/models`, but `/tfjs/` and `/regional/` were not in its list, so they also got `index.html`.
3. **Movement Lab treated an optional verifier as mandatory.** Live Intelligence defaults to squat; the squat plan
   always includes MoveNet Lightning; `Orchestrator.setExercise` awaited every model's start and the first failure
   aborted the whole run, primary included. The live loop and its preflight also stopped on *any* model error.

Not affected: prescribed sessions and Try it (MoveNet is off there by default, and its client never blocks the primary).

Browser reproduction (INTEGRATION, real video): `289ef6d` showed your exact message, stopped while loading models, 0 frames.

## 2. Fixes

- Optional model failure no longer stops the camera. A model that cannot start is marked unavailable with its reason and
  the run continues. A model with 3 consecutive runtime errors is switched off. Only primary-model errors stop a run, and
  a primary that cannot start fails with a clear message. Readiness is reported per model (`modelStatus()`). Load
  timeouts are as before: 10 s MoveNet client, 30 s adapter guard.
- Clear errors. After a load fails (no extra request on success), the app checks what the server sent and names the file
  and the install command: 404, a web page, bad JSON, a missing weight file, a wrong `.task`/`.wasm` signature, or an
  unreachable server. Used for MoveNet, the hand/face models and worker, and the primary pose model (only after its CPU
  fallback also fails).
- The Live Intelligence panel shows "Continuing without N optional models; body tracking is unaffected" with the reasons.
- Both servers return 404 for missing files under `/models /mediapipe /tfjs /regional /avatar /exercise-videos`; app
  routes still get the page.
- Asset integrity check `scripts/check-model-assets.mjs`, run in `check-dist` on every build: model JSON, weight-file
  sizes against the manifest (exact on real MoveNet: 4,650,216 and 12,477,112 bytes), `.task` and `.wasm` signatures.
  A `--served` mode checks a running server.

## 3. Unified camera architecture (owner decision: "Experimental for all")

One engine (`lib/motion-experimental`) counts for every patient at every entry point: prescribed sessions, Care → Learn →
Try it, and the staff library's Try it. There is no Original/Experimental choice; the Account control is removed.
`lib/motion` stays unchanged in the repository as a frozen baseline for replays and benchmarks only.

camera (`useCamera`) → MediaPipe Pose Full (main thread) → subject continuity → pose integrity → measurement smoothing /
display smoothing → **one tracker** → events → coach, counter, saved result.

Research stays test-account only: camera-switch overrides, the research overlay, face-shadow diagnostics, the stepping
and worker test switches, and Movement Lab (multi-model orchestration, Live Intelligence). MoveNet, hand and face models
stay opt-in (owner decision).

The server previously refused experimental-engine results from non-test patients (HTTP 400). Without changing that rule,
every real patient's session would have failed to save after unification. It now accepts them; an unknown engine is still
refused.

Not done: deleting the original package or its imports used for screen texts (`explainExercise`, labels). Counting and
measuring no longer use it.

## 4. Modified files

`lib/motion-experimental/src/models/orchestrator.ts` · `artifacts/web/src/lib/models/{model-assets.ts (new),
live-orchestration.ts, capture-readiness.ts, adapters.ts}` · `artifacts/web/src/lib/secondary/movenet.worker.ts` ·
`artifacts/web/src/lib/pose.ts` · `artifacts/web/src/pages/lab/LiveIntelligencePanel.tsx` · `artifacts/web/asset-guard.ts`
(new) · `artifacts/web/vite.config.ts` · `artifacts/web/scripts/{check-model-assets.mjs (new), check-dist.mjs}` ·
`artifacts/web/src/lib/engine.ts` · `artifacts/web/src/components/{ExerciseRun.tsx, EngineSwitch.tsx}` ·
`artifacts/web/src/pages/patient/V2Screens.tsx` · `artifacts/api-server/src/{web.ts, routes/sessions.ts}`.
Tests: 5 new files, 3 changed. Docs: 2 criteria files and this report.

## 5. Model asset validation

| File (as served) | Dev before (`289ef6d`) | Dev after | Production after |
|---|---|---|---|
| `/models/pose_landmarker_full.task` | 200 | 200, `.task` signature OK | 200, 5,777,746 B, OK |
| `/mediapipe/wasm/vision_wasm_internal.wasm` | 200 | 200 | 200, 14,665,716 B, `\0asm` OK |
| `/models/secondary/movenet-lightning.json` (not installed) | **200 text/html** | 404 | 404 |
| `/models/secondary/movenet-thunder.json` (not installed) | **200 text/html** | 404 | 404 |
| `/tfjs/wasm/tfjs-backend-wasm.wasm` (not installed) | **200 text/html** | 404 | 404 (was `index.html`) |
| `/regional/regional.worker.js`, `/models/regional/*.task` (not installed) | **200 text/html** | 404 | 404 |
| MoveNet, hand, face, TF.js WASM (installed, hash-pinned npm) | – | 200, JSON/shard sizes OK | – |

Sandbox note: Google's model host is blocked here, so the primary model file is the **lite** pose model the repo already
pins (`59929e1d…`), copied into the full model's place for local testing only. It is git-ignored and not shipped.

## 6. Before / after runtime (browser, real video, this sandbox)

Video: Google tfjs-models `pose_squats.mp4` (13 s, about 5 squats per loop) via Chrome's fake camera, headless, software
GPU. Absolute speeds are far below a phone; compare within a row only.

| Run | Result |
|---|---|
| Live Intelligence, squat, MoveNet absent, `289ef6d` | your exact error; 0 frames |
| Same, this branch (development) | completes; 33/33 frames; 0 errors; MoveNet ×2 listed as not installed |
| Same, this branch (production build) | completes; 39/39 frames; 0 errors; 0 page errors |
| Live Intelligence, MoveNet installed | files load (200 JSON + shards), but both hit the 10 s load timeout under software rendering; run completes on the primary (28/28). **MoveNet loading not proven here** |
| Try it squat, test account, experimental | 10/10 reached in about 50 s; 83 frames (about 1.7 fps) |
| Try it squat, original engine (baseline) | 10/10 reached in about 48 s; 218 frames (about 4.5 fps) |
| Try it squat, **real (non-test) patient**, no setting, dev and production | experimental engine; 10/10 reached; same progression |

Finding: the experimental engine processed about 2.7× fewer frames than the original here. The likely cause is
two-person detection (`numPoses 2`); QUOTED from the 14 Dec phone measurements: +23 ms per frame. Software rendering
exaggerates it, but it is now the engine every patient will run, so measure it on a phone (section 9, item 6).

Counting caveat: at 1.7 fps about 17 squats passed while 9 were counted by 46 s. This is not an accuracy measure;
undercounting at this frame rate is expected.

## 7. Automated tests

| Gate | `289ef6d` | This branch |
|---|---|---|
| typecheck | pass | pass |
| lib/motion | 41/41 | 41/41 |
| lib/motion-experimental | 1119/1119 | 1124/1124 |
| artifacts/web | 458 (446 pass, 12 skipped) | 474 (462 pass, 12 skipped) |
| artifacts/api-server | 220/220 | 221/221 |
| web build + check-dist + model check | pass | pass (1370 files) |
| API build, bench test 7/7, bench typecheck | pass | pass |
| bench synthetic (2160 trials) | ALL: detection 100.0, full 95.4 | identical |
| replay identity (200) | baseline | 200/200 identical |

Regression tests for the exact failure: index.html served for `movenet-lightning.json` (diagnosis and integrity check),
the parse-error text failing MoveNet's start (orchestrator), the development server returning 200 `text/html` (fails
without the guard), production `/tfjs` (fails on the old `web.ts`), and a real patient's experimental save (fails on the
old rule). Rewritten tests: `engine-gate`, `try-it-engine` TI1 (they encoded "real patients get the original engine").

## 8. Browser end-to-end

Covered (development and production builds, real video, headless Chrome): app launch; test and non-test sign-in;
onboarding (consent, profile); camera permission; frames reaching inference; landmarks → knee angle → rep counter →
completion screen; Live Intelligence with absent and present optional models; served-file checks.

Not covered in the browser: a prescribed session saved and its report. A self-signed-up patient has no plan. Saving
and the report are covered at API level (the journey test saves a non-test patient's experimental result and generates
the finish report). Also not covered: exercise switching mid-session, long sessions, and phone hardware.

## 9. Physical testing required (owner, real phone, this branch)

1. In your Codespace: `pnpm dev` **without** `secondary-assets`. Movement Lab → Live intelligence → squat → Start. Expected:
   it runs, with an amber note naming the two MoveNet files and the command. No red error.
2. Run `pnpm --filter @kynex/web secondary-assets`, repeat. Expected: no note; MoveNet loads within 10 s on the phone.
3. Sign in as a **non-test** patient with a plan. Do one camera exercise, finish the session, open the report. Expected:
   saved, report shown, engine "experimental" in the details.
4. Try it on squat, calf raise and shoulder flexion with Side "Nearest" (facing first, then side-on).
5. Account (test patient): no engine toggle; "Camera tests" card shows only the laptop latency switch.
6. Frame rate on a mid-range Android: camera diagnostics on (`kynex-camera-diag = 1`), 60 s squat. Note fps and skeleton
   lag. This is the engine every patient will use.
7. The checklists in `docs/CAMERA-RECONCILIATION-2026-12-19.md` section 11 and the remediation handover.

## 10. Remaining defects and limitations

- **Real patients would receive an engine with no physical or clinical validation** (owner decision; see section 12).
- About 2.7× lower frame rate than the original in this sandbox (section 6); unmeasured on phones.
- MoveNet loading was not proven: software rendering exceeded the 10 s load timeout; the timeout path is proven.
- The Live Intelligence landmark diagram stays blank when inference latency exceeds 500 ms (it only draws fresh frames).
  This is a design choice; at sandbox speed it is always blank.
- The measurement-evidence panel supports only some exercise/view pairs (squat/front shows "no supported profile").
- During camera runs a request to `odml.pa.googleapis.com` was attempted (blocked here). Source not verified (MediaPipe
  logging or Chrome). Worth a privacy check.
- The development-server live-reload websocket fails in this sandbox (dev only; absent in production).
- The 20 real-world items (skeleton stability, latency, lighting, occlusion, multiple people and so on) were **not
  re-measured**: they need phone recordings with ground truth. No accuracy or Hinge Health comparison is claimed.
- Not pushed from here (GitHub not linked): delivered as a bundle that updates PR #60.

## 11. Commits (on top of `289ef6d`, branch `consolidate/camera-reconciliation-2026-12-19`, PR #60)

```
d291002 P0 model loading: root cause and frozen acceptance criteria
390ed74 P0: an optional model that fails can no longer stop the primary (orchestrator)
6760eee P0: name the missing model file instead of a JSON parse error; Live intelligence continues and reports it
50c4cef P0: missing asset files are 404 on both servers; model asset integrity check
67d526d One engine for every patient: owner decision and frozen criteria U1-U6
e303a12 One camera engine for every patient (owner decision, U1-U5)
(this report)
```

## 12. Recommendation

- **P0 repair: GO.** Root cause reproduced and fixed; regression tests fail on the old code and pass on the new; verified
  in development and production builds on real video.
- **Merging into main: NO-GO until physical testing.** After a merge every real patient runs the experimental engine,
  which has no phone or clinical evidence and ran about 2.7× slower than the original here. Run section 9 first; merge
  only if items 1–6 pass, especially the real-patient save (3) and frame rate (6).
