# Unified camera sprint — activation checkpoint (21 Dec 2026)

Base: PR #60, 8b4a588. This is a source/unit/integration-build checkpoint, not a clinical or physical sign-off.
Preserve the original engine as a frozen reference. No production merge, deployment, threshold or layout change.
The historical branch reconciliation is documented in CAMERA-RECONCILIATION-2026-12-19.md; its historical
activation table predates the owner-approved unified patient engine.

## Actual activation (source inspection plus focused regression tests)

PS = prescribed ExerciseRun; TI = Care/Learn Try it; ML = Movement Lab live panel. LI = lab Live Intelligence research tab.
"Default" means configured at source, not proven on every physical device.

| Capability | PS | TI | ML / LI |
|---|---|---|---|
| Counting engine | experimental for every patient | same engine for supported camera exercises | ML and LI share useCamera; LI uses reviewed patient defaults and is a read-only observer, not patient counting |
| MediaPipe Full | default, 2 candidates | same | ML same; LI patient VIDEO-mode primary |
| Subject continuity, reacquisition, anatomical outlier gate | default | same | ML and LI share subject selection and guard path |
| Measurement smoothing | default | same | ML same |
| Velocity-aware display smoothing | default; now instantiated at START even if account loaded after mount | now draws that display pose, not measurement pose | ML recreates smoother; LI uses patient drawing renderer |
| Old-overlay expiry and raw observed-point gating | existing, now common preview selection | now shares selection and expiry | LI shares patient preview selection and drawPose |
| Camera frame scheduling | default, rVFC where supported | same | ML same |
| Worker inference | test-account only plus device switch; real patients use main thread; previous phone gate not passed | same | ML test device switch; LI off (patient defaults) |
| Capture timestamps as tracker clock | off | off | research only |
| Rep peak refinement | on in prescribed tracker | same reviewed tracker option now wired | research varies |
| MoveNet Lightning / Thunder | optional verifier; off by default | same; now gets measured-joint focus | LI follows patient defaults; ML test switches |
| Limb swap, adaptive joint jump, measurement-side continuity | off by default; test overrides only | same; now provides relevant limb groups | research |
| Regional hands / face, anatomy, measurement-confidence channels | research overlay/face shadow only on authorised test sessions | not used | ML research; LI observation-only |
| RTMW3D | not installed/used | not installed/used | offline evidence, not deployed |
| Recording continuity/session report | existing segmented recorder and timeline; API tests | intentionally unsaved practice | research recording only |
| Exercises | 25 existing camera routes; 11 new engine definitions not activated for prescriptions | existing camera exercise routes | new definitions available for research |

References: engine.ts, camera-switches.ts, pose.ts, ExerciseRun.tsx, TryItPage.tsx, try-it-engine.ts,
SessionPlayer.tsx, MovementLabPage.tsx, LiveIntelligencePanel.tsx, models/live-orchestration.ts.

## First repair: display lifecycle and shared preview

The mount-time display filter could be null (account engine unresolved), stay in a prior configuration or retain the
wrong mode after a lab toggle. Camera start now creates a fresh filter using the selected session engine and switches.
The practice camera previously ignored the display-pose callback entirely, displaying the slower measurement signal
and leaving old overlays on screen during stalls. Both patient entry points now use a shared preview selection
function with the existing 200 ms freshness ceiling; practice also clears stale overlays on a timer/visibility/resize.
No changes to the counting or measurement filters, original engine, exercise thresholds, or clinical results.
New tests cover late engine availability, restart/toggle, separation of drawing and measurement, and stale hiding.
Existing historical overlay tests retained. The 200 ms expiry is not the desired <100 ms physical latency target.

## Evidence and limits

- Pinned pnpm 10.20.0 install, all workspace typechecks, web production build including downloaded hash-verified
  Pose Full, API production build: PASS. Existing large-bundle warning remains.
- Original motion 41/41; experimental 1213 pass / 1 skipped; web 504 pass / 12 skipped; API 221/221.
  The API test launcher `tsx` could not bind its Unix IPC pipe in this executor (EPERM); equivalent
  `node --import tsx --test --test-concurrency=1 "test/**/*.test.ts"` passed from artifacts/api-server.
- Bench tests 7/7, bench typecheck pass, phase13 overlay tests 6/6, replay identity from exact base 288/288.
  No new counting accuracy is inferred from identity.
- Browser smoke attempt blocked: installed chromium wrapper has no executable; Playwright browser download
  blocked. No actual camera-to-render or physical footage test in this checkpoint.
- Upstream main rules accessible through GitHub connector, but upstream git fetch requires authentication
  not available in executor. No upstream changes imported.

Open gates: current held-out 3/8 exact (two correct refusals) and 37% raw count recall from previous checkpoint,
13/13 negative clips with zero false counts. The 0.95 foot-room sweep is exploratory on already inspected clips,
not independent validation. Keep 0.90 until a new development set and fresh held-out/physical checks are available.
Do not count ambiguous shoulder movements from the front without distinguishable evidence. Do not enable the 11
additional exercises until individually validated. RTMW3D offline benchmark (bench/results/2026-12-21-rtmw3d)
shows no general count gain on 11 labels, weak depth, and invented obscured limbs; no production inclusion
without new evidence, phone cost and rights review. Remaining work: quantitative anatomical/display improvement,
common placement/guidance evaluation (practice stays unsaved), re-acquisition/occlusion on independent clips, real-device
latency, full session/PDF physical tests and the final acceptance suite.


## Second repair: common measurement options and research isolation

Practice now consumes the same tracker options (rep peak refinement by default, optional side continuity and
guard-suspect grace only for authorised research). This reuses the already validated peak refinement rather than
changing its algorithm. Prescribed options are extracted without altering values; clinician range, placement
and session recording stay specific to prescribed sessions. Both paths share the same default measurement policy.
The previous device-local worker flag and phase-two research override could affect a real patient after account
switching; the worker is now explicitly account-gated, and phase-two overrides require allowResearch. The original
engine and actual scoring implementation are unchanged. At that checkpoint, the separate laboratory LI orchestrator remained research (superseded below).

Second checkpoint: all workspace typechecks and production builds passed, web tests 506 passed / 12 skipped;
committed-input replay output is identical to the base. No new physical-device or accuracy evidence.

## Third repair: one live capture pipeline

Live Intelligence now uses `useCamera` with `motionEngine(false)` (reviewed patient defaults) rather than opening
its own IMAGE-mode model and independent 7.5 fps capture loop. Its separate drawing uses the same `drawPose` and
`previewPose` as the patient app. The original research orchestrator/adapters remain in source; recorded model
comparison and orchestration tabs remain available, and standard Movement Lab retains authorised research toggles.
This does not introduce a new patient screen or clinical scoring path. LI is an unsaved diagnostic monitor.

The confidence summary takes selected native and guard-checked observations through the existing bounded
`SessionEvidenceWindow` and `unifiedCameraIntelligence` view qualification, never display-smoothed coordinates.
Explicitly flagged suspect joints now cannot contribute even when the raw/checked values and visibility match.
A timed diagnostic separates browser capture, receive and inference timestamps. Drawing stages sample fresh
drawings only; processing stages sample all delivered frames, with stale skeletons counted separately.
No sensor-to-photon claim; unavailable timestamps remain unavailable.

Third checkpoint gates: workspace typecheck, web 511 passed / 12 skipped, production build, bench 7/7 + typecheck,
288/288 recorded-landmark replay identity, original 41/41, experimental 1213 passed / 1 skipped, API 221/221
using the equivalent Node tsx loader as above.
Upstream git fetch was retried but still requires authentication. No upstream or counting-engine modifications.

Browser lifecycle smoke: installed a temporary Chromium package outside git and used a local server with fictional
test account and prerecorded squat as the camera input. Start, frame delivery, stop, restart and stop passed, with
no uncaught page errors. First sample: 10 delivered, 2 tracked, 8 withheld, no fresh drawing latency samples on
software WebGL. This is not an accuracy or physical latency pass, and no private data were uploaded.
Repeat smoke with timing diagnostics: 10 delivered, 5 tracked/5 withheld, all 5 tracked skeletons stale;
8 processing samples gave p95 11,444 ms including cold startup. No capture-to-draw or fresh display timing
samples. Start/stop/restart succeeded again. Software rendering is unsuitable for a target-device speed claim.

## Fourth repair: subject history and display geometry evaluation

On subject reacquisition (including worker fallback), the existing patient camera now resets anatomy,
limb-swap and joint-jump history before checking the first new pose. The optional MoveNet verifier clears its
cached verdict and ignores an in-flight verdict from the previous subject epoch. It still accounts for model
cost/failures and allows subsequent requests. This applies to the shared `useCamera` path, not a second camera.
No new verification model or guard is enabled by default. A deferred-worker regression test covers cached and
in-flight verdicts and verifies that the model can still serve the new subject.

Display geometry was evaluated offline, not used to change the production drawing. Over 288 deterministic
synthetic pose sequences (6 motions × 3 aspect ratios × 4 frame rates × 4 seeds), a coherent-translation
prototype reduced mean bone-length RMS from 3.307 to 2.991 for horizontal translation (9.6%), and
4.476 to 3.559 for diagonal translation (20.5%), in thousandths of image height. Other modes and the
existing scalar-motion benchmark were unchanged. The stronger always-centered candidate increased squat-clip
jitter about 52%, so it was rejected. The hybrid retained the same measured jitter and integer-frame lag as
baseline on four committed public landmark clips, but failed the 20% horizontal improvement target and lacks
independent evidence that it helps the intended recordings. In fact the blend exceeded 1% on zero of
1,320 public-sample frames (maximum 0.68%): those clips do not validate the candidate when active.
Keep the reviewed display smoother active.

Reproduce the offline candidate:
- `node bench/camera/display-geometry.mjs`
- `node bench/camera/skeleton-stability.ts <pfDir> <map.tsv> <baseline.md>`
- `node bench/camera/skeleton-stability.ts <pfDir> <map.tsv> <candidate.md> coherent`

The recorded metric now breaks windows over missing frames instead of treating nonadjacent observations as
consecutive; it is not a full patient-pipeline replay or absolute landmark ground truth. The candidate never
feeds measurements. Compare it on new development and validation recordings with known geometry/visual
reference, report per-clip coverage and worsening, then freeze the policy before final held-out testing.

**Physical/data handoff:** use the existing PR head and private labelled datasets on the owner's laptop; no
restart or additional camera branch. Preserve the 0.90 framing threshold and current patient defaults pending
fresh evidence. Prioritise measured frame age, overlay stability and genuine camera-drop/save/recovery/PDF
on an actual phone, then independent lunge/shoulder/calf/chin/neck labels and the 11 inactive exercises.
Do not treat synthetic or committed development-sample identity as clinical accuracy or a TrueMotion claim.
