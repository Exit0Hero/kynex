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

## 22 Dec 2026 · PR #60 update from 0086a3c

The following rows update the table above. Source and test evidence applies to the PR branch.
No physical sign-off or change to the patient exercise allowlist.

| Capability | Prescribed and Try it | Movement Lab | Evidence |
|---|---|---|---|
| Suspect joint isolation | Both filter paths hide flagged observations, including the unsmoothed peak path | Same shared filters | 0516ab7, filters-recovery tests |
| Subject reacquisition | Discard an open cycle and restart readiness on a new lock, including a short gap | Shared selection, tracker reset requires the live tracker options. LI observes only | 25aac0d, tracker-camera-options and reacquired-readiness |
| Wrist and ankle display | Same-frame high-confidence observed points bound display trailing to 1% of image height. Measurements unchanged by this rule | Shared useCamera when drawing with the display smoother | 460aeb6, display-trailing tests |
| Timing and optional model | Stamp submitted frame, leave unknown capture times empty, skip unavailable verification snapshot | Same camera hook | 460aeb6, frame-clock and camera-continuity tests |
| Worker, adaptive inference, MoveNet, translation-aware geometry, RTMW3D | No new defaults. Full remains primary, two candidates, optional verification off | Existing research switches or offline only | No basis here to promote them |

### Checks and limits

- 41 original motion, 1,217 experimental, 515 web and 221 API tests passed. 13 skipped. Another 144 phase checks and 11 benchmark tests passed. Typechecks and production build passed. Replay identity held for 288 combinations of four development recordings, 36 exercises and two modes. The live reacquisition rule has a separate regression case.
- Synthetic patient-filter run, 2,160 sequences. Precision 100%, recall 98.8%, zero false positives, 173 missed attempts, 98.8% correct full classification among matched full labels. Same as the stored patient baseline. Metric lag 115/130 ms median/p95 is a simulated signal comparison. It cannot establish camera-to-screen latency.
- Synthetic rapid wrist motion at 1.1 Hz, 15 Hz sampling, 960 by 720. Maximum distance to observed wrist fell from 7.62 to 7.20 px, RMS error against clean motion from 4.704 to 4.681 px. Stationary and slow traces unchanged. Local filter-only timing fell from about 32 to 21 microseconds per frame. No whole-app speed claim.
- Eight unlabelled repository demos at 10 Hz, MediaPipe Full CPU with two candidates. Median jitter in torso lengths was 0.0140 raw and 0.0048 drawn both before and after. The coherent geometry prototype also scored 0.0048. No demonstrated recording-level jitter gain. All eight passed initial placement. Moving foot room from 0.90 to 0.95 offline changed no counts or refusals, so retain 0.90.
- Full/partial counts were unchanged against 0086a3c. Squat 0/3, shoulder abduction 0/6, shoulder flexion 3/0, calf raise 0/3, ball squats 3/0, band rows 0/0, foam pad squats 0/3, wall push-ups 3/0. The old wall push-up diagnostic tested both arms together and rounded to 0%. The tracker used the selected side and marked 98% of submitted poses visible. Both measures are now reported. Band rows also had 98% tracker visibility despite no counts. These clips cannot certify the 11 inactive exercises.
- Headless Chromium, same 32 sampled squat frames, one model per page, all returned landmarks. Median/p95 inference ms were Full CPU 44.1/65.4 single pose, MoveNet Lightning WASM 32.0/58.8, Thunder WASM 126.8/165.4. Concurrent jobs, no device or accuracy inference.

### Private validation on the same branch

Use a frozen blind annotation file keyed by clip ID, with values following SequenceLabels in
bench/src/labels.ts, human-annotator source, clip-relative milliseconds, and explicit empty reps
for negatives. Keep videos, labels, predictions and diagnostics outside git. First use development
clips, then independently labelled validation, reserving the untouched final set for one frozen run.
The event scorer matches attempt peaks once within the predicted interval plus or minus 250 ms.
It reports class errors separately. A null percentage has no denominator. Check that every intended
clip appears in the annotation manifest. Placement refusals include all never-placed clips, regardless of cause.

```sh
node bench/camera/eval-videos.ts "$POSES" "$MAP" "$OUT/counts.md"
node bench/camera/score-events.ts "$OUT/counts.json" "$ANNOTATIONS"
node bench/camera/skeleton-stability.ts "$POSES" "$MAP" "$OUT/stability.md"
node bench/camera/display-trailing.mjs
node bench/camera/phase7-metrics.mjs "$PHONE_DIAG"
```

Test genuine occlusion, a second person, poor framing and camera disconnection on physical hardware.
Check resumed video pieces, save/reopen, recovery, report times and PDF rep measurements end to end.
Use an external high-speed recording for visible lag. Camera diagnostics only provide available timestamps.

### 23 Dec neck follow-up (PR #60)
The previously validated rotation/side-bend picture corroboration and head-level checks remain active in the unified
tracker. Head-and-shoulders framing was approved for **test accounts only** at 9f4af3a. Practice now consumes the same
account-aware framing and subject anchor for those two exercises as prescribed sessions; other practice options
are unchanged. Movement Lab remains a measurement/research surface, not a competing patient engine.
Face Landmarker verification and adaptive neutral calibration were rejected for the neck candidate and remain off.
See the false-rep and replay-integrity reports dated 23 Dec for recorded, simulated and pending physical evidence.
No new primary-model or clinical measurement claims.

### 23 Dec camera stream readiness follow-up
An automatic camera restart now requests the same fresh readiness as subject reacquisition, on the shared useCamera path.
The existing tracker handles interrupted cycles and neutral calibration; no algorithm, model, thresholds, UI, or account
eligibility changed. Eight simulated tests cover short restarts, ambiguous acquisitions, holds, and both neck framings.
Physical reconnect validation remains outstanding. See `camera-evidence/2026-12-23_stream-readiness-criteria.md`.

### 23 Dec session reliability (Claude, 4b913ae, 4daf563)
- Camera failure mid-exercise, "Count by tapping instead": the camera part (counted reps with measurements, holds,
  video segments, motion track) is finished and handed to tapping, which resumes at the same set and count. One saved
  result; tapped reps only in the totals and in `capture.manualReps` / `manualHolds` (additive optional fields), so
  manual and camera-measured work stay distinguishable. The test-account capture line shows the tapped count.
- Reload mid-exercise: after each accepted rep, hold or tap, the result so far replaces the same-tab checkpoint
  (stopped, no video, no track); the existing recovery offers it on reload. Experimental tracker gains read-only `peek()`.
- Evidence: UNIT (6 tests) plus full check. INTEGRATION (headless Chrome, CPU, local server at 4daf563, fake camera fed
  from a Drive squat recording, test accounts): camera counted 4, failure forced (getUserMedia rejected, tracks ended),
  automatic reconnect failed, tapping resumed at 4/10, 3 taps; saved repsFull 7, reps 4 (camera, with measurements),
  manualReps 3, cameraFallback kept; report shows "Tapped after camera failed: 3 reps". Reload mid-exercise (camera only
  and after fallback) recovered 2/10 and 4/10 on the feeling step; a replayed save returned the same id, one exercise.
  The PDF said "Complete reps: 7" with 4 rows and no mention of tapping; it now adds a note naming the tapped reps and
  the camera error (unit test). Pre-existing, not changed: a fault seen during the attempt in progress when the camera
  stops is tallied though that attempt is not a rep (tracker counts faults when they occur).
  Not tested: phones, failure during rest or a later set, holds, alternating exercises, a reconnect that succeeds.
- Neck side bend: the earlier "pose model under-reads large tilts" finding is withdrawn (3 frames re-checked; owner's
  tilts are about 30-35°, at the draft 35° target). Range level stays a clinician setting.

| Item | PS | TI | Evidence |
|---|---|---|---|
| Head-and-shoulders framing, neck rotation and side bend | test accounts only | test accounts only | RECORDED VIDEO (owner, development); physical pending |
| Neck false-rep checks (picture corroboration, head level) | every account | every account | RECORDED VIDEO; 74 non-neck clips identical |
| Camera-to-tapping carry-over (incl. PDF note) | every account | n/a (practice unsaved) | UNIT, INTEGRATION; PHYSICAL pending |
| Unfinished-exercise checkpoint | every account | n/a | UNIT, INTEGRATION; PHYSICAL pending |
| 11 inactive exercises | off | off | no recordings |

### 23 Dec owner exercise clips and consolidation (Claude 1fad137, 4cba61a; ChatGPT 9fdadf0)
- Calf raise: a raise held during the start no longer becomes the standing reference (`restFloor`, calf only).
  RECORDED VIDEO (owner, development, owner's counts): correct clip 0 -> 5 of 6; wrong clip unchanged; 90 Drive clips
  (13 calf negatives), owner neck and other clips identical. Details: `bench/results/2026-12-23-own-exercises/`.
- Owner clips, no change needed: shoulder flexion and abduction partial (arms 110-120° against 150°, a range-level
  setting); lunge 7 of 8 (clip ends mid-rep); chin tuck 0 of 4 (close-up framing, re-record needed).
- Wrong lunges (feet spacing, back knee): counted, as form flags never stop a count; only the forward lean is flagged.
  Spacing and depth checks wait for the physio's definition (questions sent via the owner).
- ChatGPT 9fdadf0: offline lunge geometry tool (`bench/camera/measure-lunges.ts`), command line only, no patient path.
  Smoke run on the owner's lunge clips (Claude, private, outputs outside git): values on all 21 sampled frames of the
  correct clip; refused the wrong clip when the annotated standing frame was not standing (as designed). Facing was
  annotated by Claude, not an independent annotator: not evidence of accuracy.
- Consolidation at 9fdadf0+: remote branches with commits not in PR #60 are all older than 19 Dec and classified in
  `CAMERA-RECONCILIATION-2026-12-19.md` (present, rejected or research-only); `main` has nothing PR #60 lacks.
  Replay identity 288/288 against 6e979e5 (before the calf change), bench tests 28/28, phase checks 144/144.

| Item | PS | TI | Evidence |
|---|---|---|---|
| Head-and-shoulders framing, neck rotation and side bend | test accounts only | test accounts only | RECORDED VIDEO (owner); physical pending |
| Neck false-rep checks | every account | every account | RECORDED VIDEO |
| Camera-to-tapping carry-over, unfinished-exercise checkpoint | every account | n/a | UNIT, INTEGRATION; PHYSICAL pending |
| Calf raise held-start reference fix | every account | every account | RECORDED VIDEO (1 owner clip); UNIT |
| Lunge geometry measurement | off (offline tool) | off | SIMULATED; smoke on owner clips |
| Lunge spacing / back-knee form checks | not built | not built | awaiting physio definition |
| Chin tuck head-and-shoulders evaluation | not started | not started | needs a head-to-hips re-recording |
| Worker inference, MoveNet, RTMW3D | unchanged (research / test switches) | unchanged | no new evidence |
| 11 inactive exercises | off | off | no recordings |
