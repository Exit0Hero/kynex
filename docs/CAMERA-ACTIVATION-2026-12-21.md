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
| Counting engine | experimental for every patient | same engine for supported camera exercises | ML shares useCamera; LI is a separate research orchestrator, not patient counting |
| MediaPipe Full | default, 2 candidates | same | ML same; LI primary adapter |
| Subject continuity, reacquisition, anatomical outlier gate | default | same | ML same; LI independent orchestration |
| Measurement smoothing | default | same | ML same |
| Velocity-aware display smoothing | default; now instantiated at START even if account loaded after mount | now draws that display pose, not measurement pose | ML now recreates display smoother; separate overlay rendering |
| Old-overlay expiry and raw observed-point gating | existing, now common preview selection | now shares selection and expiry | separate research display |
| Camera frame scheduling | default, rVFC where supported | same | ML same |
| Worker inference | test-account only plus device switch; real patients use main thread; previous phone gate not passed | same | ML test device switch; LI adapters differ |
| Capture timestamps as tracker clock | off | off | research only |
| Rep peak refinement | on in prescribed tracker | same reviewed tracker option now wired | research varies |
| MoveNet Lightning / Thunder | optional verifier; off by default | same; now gets measured-joint focus | LI optional models, ML test switches |
| Limb swap, adaptive joint jump, measurement-side continuity | off by default; test overrides only | same; now provides relevant limb groups | research |
| Regional hands / face, anatomy, measurement-confidence channels | research overlay/face shadow only on authorised test sessions | not used | ML/LI research |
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
common placement/guidance evaluation (practice stays unsaved), unified LI observation feed, re-acquisition/occlusion on independent clips, real-device
latency, full session/PDF physical tests and the final acceptance suite.


## Second repair: common measurement options and research isolation

Practice now consumes the same tracker options (rep peak refinement by default, optional side continuity and
guard-suspect grace only for authorised research). This reuses the already validated peak refinement rather than
changing its algorithm. Prescribed options are extracted without altering values; clinician range, placement
and session recording stay specific to prescribed sessions. Both paths share the same default measurement policy.
The previous device-local worker flag and phase-two research override could affect a real patient after account
switching; the worker is now explicitly account-gated, and phase-two overrides require allowResearch. The original
engine and actual scoring implementation are unchanged. The separate laboratory LI orchestrator remains research.

Second checkpoint: all workspace typechecks and production builds passed, web tests 506 passed / 12 skipped;
committed-input replay output is identical to the base. No new physical-device or accuracy evidence.
