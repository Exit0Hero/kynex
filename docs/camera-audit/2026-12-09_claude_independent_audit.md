# Kynex camera engine: independent audit and top 20 opportunities

Author: Claude (Opus 5.5), independent engineering agent. Date: 9 Dec 2026.
Status: audit of source code plus synthetic experiments. Nothing here is a physical-device result or a clinical
validation, and no programme target has been achieved or measured on a phone by this audit.

## 1. Scope and exact revisions

| Item | Revision |
|---|---|
| Original repository (Illuminidli/kynex, main) | `8f7337c` |
| Improved repository (Exit0Hero/kynex), branch `feat/claude-baseline-simple-camera` | `6e9415b` |
| Claude's previous checkpoint, PR #11 head | `6a4f8da` (an ancestor of `6e9415b`; the branch is 5 commits further) |
| Parallel branch reviewed for overlap | `origin/feat/multi-model-movement-engine` `e66cdd5` (175 commits ahead of the baseline) |

Files read in full: `artifacts/web/src/lib/{pose.ts, pose-worker.ts, pose.worker.ts, pose-integrity.ts,
subject-continuity.ts, camera-continuity.ts, engine.ts}`, `lib/motion*/src/{filters.ts, geometry.ts, landmarks.ts,
reliability.ts}`, the tracker diff between `lib/motion` and `lib/motion-experimental`, the camera loop in
`ExerciseRun.tsx`, `AGENTS.md` and `CAMERA_ROADMAP.md` (1,477 lines). Line numbers below refer to `6e9415b`.

## 2. Tools available and limitations

- Shell with Node 22 and pnpm, git, code execution, web search. GitHub: read-only (public clone); no push or API
  access, so changes are delivered as patch files.
- No phone, camera or GPU browser: every phone figure is quoted from the repository's evidence files.
- No access to the private research repository (the 36 replay recordings), so no RECORDED VIDEO result was reproduced.
- The web build's model download (`pose-assets.mjs`) is blocked by the authoring sandbox's network allowlist;
  `vite build` itself was run and passes.

## 3. Evidence produced

| Evidence type | What | Result | Reproduce |
|---|---|---|---|
| Executed unit tests | Full workspace suite at `6e9415b` | 359 pass, 0 fail (original 40, experimental 175, web 45, API 99) | `npx -y pnpm@10.20.0 install --frozen-lockfile && npx -y pnpm@10.20.0 -r test` |
| Synthetic experiment (first pass) | Measurement smoother on a noise-free 90 deg squat | Peak knee depth lost 1.9-2.2 deg (3 s reps), 3.8-4.7 (2 s), 5.9-7.3 (1.5 s), 10.8-11.8 (1 s); peak 67-133 ms late | superseded by the filter study (patch 2) |
| Synthetic experiment | Shortest squat that counts (benchmark patch) | Full squats of 1.0 / 1.2 / 1.4 / 1.6 / >= 1.8 s total: counted 0 / 2 / 49 / 82 / 92 of 92. Fast partial squats under 1.7 s: never counted. Cause: the squat's `minRepMs: 900`, independent of the filter | `bench/` probe, see patch 4 |
| Synthetic experiment | Frame clock (patch 3) | Steady 30 fps capture, 15-70 ms processing delay: rep start error mean 51.3 ms (max 100.7) with the inference clock, 0.0 with capture time; rep duration error mean 19.6 ms (max 74.2) vs 0.0 | `artifacts/web/src/lib/frame-clock-consumers.test.ts` |
| Synthetic experiment | Second person in view (patch 5) | Patient frames delivered when the two are apart: withhold 32-65%, continuity selection 96.7-100%; intruder frames 0 | `artifacts/web/src/lib/subject-selection.test.ts` |
| Synthetic experiment | Measurement filter study (patch 2): 6 filters, tuned on seeds 1-4, evaluated on 1,728 held-out sequences per filter | Current filter: 90.6% of full reps scored full (79.0% fast, 85.1% at 10 fps), 115 ms median lag, 0 false positives, lowest still jitter. Tuned alternatives: 97.7-99.6% full, 5-35 ms lag, 0-11 false positives, more still jitter. No filter selected on synthetic data | `bench/filters/RESULTS.md` |

## 4. Findings that challenge current assumptions

1. **The A/B switch could not attribute results to any single change.** `engine.ts` tied display smoothing,
   per-camera-frame scheduling and the worker to one `experimental` flag, and `pose.ts` lines 133-137 tied
   two-person inference, subject continuity and outlier rejection to the same flag. Addressed by patch 1.
2. **`numPoses: 2` may cost latency** (`pose.ts` line 135, `pose.worker.ts` line 42). MediaPipe reuses the previous
   frame's region and runs its detector when tracking is lost; asking for two people while one is visible may keep the
   detector running. Hypothesis, not verified: phone protocol in patch 5.
3. **The subject guard withheld every frame with more than one candidate** (`subject-continuity.ts` line 15).
   A reflection, a poster or someone walking past stopped tracking. Option added in patch 5 (off by default).
4. **The measurement smoother's effect on accuracy had not been measured.** Studied in patch 2.
5. **Front-view knee angles are biased by 5-25 deg at standing** (roadmap Priority 4 study). The squat's
   `restAdapt: 20` (`lower.ts` line 79) compensates for counting; front-view ROM is not an absolute angle.
6. **The multi-model branch conflicts with two programme rules.** `feat/multi-model-movement-engine` adds MoveNet,
   RTMPose/RTMW and a face model in extra workers beside MediaPipe and edits `lib/motion/src/index.ts` (adds
   `lib/motion/src/subject.ts`). AGENTS.md says the original engine must not change; the programme says to avoid
   parallel models. The extra workers compete for the same phone GPU/CPU as the model already identified as the
   bottleneck. Recommendation: compare models offline (recorded video), not in the live app.
7. **There was no committed ground-truth benchmark.** Addressed in part by patch 4 (framework, synthetic labels, and
   support for human-labelled recordings). Real labelled recordings are still needed.

## 5. The 20 highest-impact opportunities

Ranked by expected impact on real-world accuracy, stability and latency, weighted by how cheaply the gain can be proven.

### 1. Committed, reproducible ground-truth benchmark (enabler)
- **Evidence:** every counting result in `CAMERA_ROADMAP.md` is labelled "no ground truth"; the replay harness lives in a
  private repository; owner counts are missing for several sets (PV-6, PV-7).
- **Approach:** a `bench/` harness in the fork: labelled recordings (blind annotation), cached landmark logs, scorer
  with confidence intervals, frozen train/dev/test split. Personal recordings stay off GitHub.
- **Benefit:** every later item becomes measurable; agents can verify each other.
- **Risk:** annotation effort; licence review for public datasets.
- **Acceptance:** >= 300 annotated reps across 5 exercises and 3 views, two annotators with agreement reported;
  `pnpm bench` reproduces the same numbers on a clean checkout; the test split is never opened in development.
- **Status:** framework in patch 4; labelled recordings outstanding.

### 2. Runtime switches per change (enabler)
- **Evidence:** `engine.ts` `motionEngine()`; `pose.ts` lines 133-137.
- **Approach:** one switch per change, recorded with every diagnostics run; patients always on the original engine.
- **Benefit:** a phone regression can be traced to its cause.
- **Risk:** more combinations; keep the patient configuration fixed.
- **Acceptance:** each switch changes only its own path (unit test); defaults equal the previous bundles; original
  engine unchanged.
- **Status:** patch 1.

### 3. Measure and remove the cost of `numPoses: 2`
- **Evidence:** `pose.ts` line 135; `pose.worker.ts` line 42; phone inference 29-37 ms (roadmap, 7 Dec profile).
- **Approach:** phone A/B with only `twoPersonDetection` changed; if slower, run one pose and check for intruders
  periodically.
- **Acceptance:** inference median and p95 for 1 vs 2 poses in one sitting (A, B, B, A); adopt the cheaper setting only
  if intrusion tests still pass.
- **Status:** switch in patch 1; protocol in patch 5; not run.

### 4. Subject selection by continuity instead of withholding
- **Evidence:** `subject-continuity.ts` line 15.
- **Approach:** keep the candidate continuous with the locked subject; withhold when ambiguous or overlapping; never
  choose at acquisition; never switch silently.
- **Acceptance:** recorded clips with a second person: patient tracked >= 95% of frames when apart; 0 frames on the
  intruder.
- **Status:** patch 5 (SIMULATED: 96.7-100% when apart, 0 intruder frames); recorded and physical checks outstanding.

### 5. Use the camera's capture time as the frame clock
- **Evidence:** `pose.ts` lines 237-238 and 250: frame time and MediaPipe timestamp are inference start; rVFC capture
  times (lines 293-294) reached diagnostics only.
- **Approach:** capture > receive > media time, locked per session, monotonic, estimated where missing.
- **Acceptance:** jittered-delivery simulation gives the same rep timings as no delay; phone diagnostics show the clock
  source on >= 99% of frames.
- **Status:** patch 3 (SIMULATED: 51 ms mean rep-start error removed); phone availability of `captureTime` unknown.

### 6. Lag-free rep measurements on the rep's own buffer
- **Evidence:** causal smoothing loses peak depth and delays the peak (Section 3); rep samples are already buffered
  (`m.samples`, experimental tracker).
- **Approach:** at rep close, recompute peak, ROM, phase times and speed from the rep's gated raw samples with a
  zero-phase smoother; decide counting on the same refined value.
- **Acceptance:** synthetic: refined peak within 1 deg of truth at 1-3 s reps, 15-30 fps, with noise; benchmark:
  partial accuracy not lower, full recall not lower.

### 7. Separate, measured filter settings for image and world landmarks
- **Evidence:** `filters.ts` lines 70-71 and 105: one `minCutoff 1.2 / beta 0.05` for normalised image coordinates and
  world metres; beta multiplies speed, so it means different things in each unit system.
- **Approach:** scale-invariant tuning (speed in body lengths per second), per space and joint group.
- **Acceptance:** on held-out data: still jitter <= current; lag <= 20 ms.
- **Status:** studied in patch 2 (synthetic tuning/evaluation split).

### 8. View-aware choice of measurement signal
- **Evidence:** roadmap Priority 4: standing knee 152-164 deg (world 3D, front) vs 175-178 deg (2D); front-view ROM
  10-35 deg lower than the side proxy; `restAdapt: 20` needed for counting.
- **Approach:** per exercise, declare which signal is valid in which view; a view-independent counting signal.
- **Acceptance:** counting not worse in any view; front-view squat recall with `restAdapt` off >= current with it on.

### 9. Anatomical side identification with continuity and swap detection
- **Evidence:** `tracker.ts` line 526 (`nearSide` every frame for bilateral exercises); `geometry.ts` line 177
  (`l >= r`, no hysteresis); no left/right swap check.
- **Approach:** hysteresis on the near side; swap test comparing limb chains with the previous frame.
- **Acceptance:** side accuracy >= 99% of frames on labelled side/diagonal clips; injected swaps detected >= 99%.

### 10. Draw the skeleton on the frame it was computed from
- **Evidence:** `ExerciseRun.tsx` line 491 draws over the live video, which already shows a newer frame
  (capture-to-drawn p95 73-89 ms, roadmap).
- **Approach:** optional frame-locked overlay (inferred frame and skeleton painted together).
- **Acceptance:** alignment error lower; capture-to-display p95 no worse than +10 ms; owner preference recorded.

### 11. Remove remaining main-thread work in the camera loop
- **Evidence:** `ExerciseRun.tsx` line 367 (`lightOf` reads pixels each second), line 386 (`createImageBitmap` every
  100 ms), React updates at 10 Hz; `pose.ts` line 358 (`getBoundingClientRect` per frame).
- **Acceptance:** phone profile: frames never inferred <= 3%; animation-frame gaps > 50 ms <= 1%.

### 12. Model variant and capture resolution chosen on the benchmark
- **Evidence:** `pose.ts` line 27 (`pose_landmarker_full.task`); line 143 requests 1280 x 960 for a 256 x 256 model.
- **Acceptance:** per model: counting, joint error vs annotations, phone inference median/p95; adopt only if accuracy is
  not lower and latency is lower (or the reverse with owner approval).

### 13. Camera exposure control for low light
- **Evidence:** roadmap R-LL: front camera 50 ms exposure, 20 fps at 30 requested; `camera-diag.ts` reads exposure
  settings, nothing sets them.
- **Acceptance:** PHYSICAL, dim light: fps and landmark jitter with and without constraints; adopt only if fps rises and
  still jitter does not.

### 14. Faster re-acquisition after loss
- **Evidence:** roadmap: skeleton absent 0.5-6 s after the person is lost; detection and tracking confidence 0.5
  (`pose.ts` lines 30-32).
- **Acceptance:** walk-out/walk-in clips: re-acquisition median and p95 reported; 0 accepted false poses in empty-room
  clips.

### 15. One confidence model for landmarks, with hysteresis
- **Evidence:** visibility floors 0.2 (`filters.ts`), 0.3 (`drawPose`), 0.5 (tracker), 0.65 (`pose-integrity.ts`
  line 8); visibility unsmoothed.
- **Acceptance:** published visibility-vs-error calibration; lower gate flicker on still segments.

### 16. Stronger anatomical integrity without reconstruction
- **Evidence:** `pose-integrity.ts` line 6 checks 8 limb links against their own running length; roadmap shows world
  bone lengths stay plausible for an invalid pose (model body prior).
- **Approach:** left/right length symmetry in image space, per-session proportions from placement, foot links; reject,
  never move a joint.
- **Acceptance:** injected distortions detected >= 95%; false rejections <= 0.5% of clean frames.

### 17. Rep segmentation that survives continuous and shallow reps
- **Evidence:** threshold machine (`enter 0.35`, `exit 0.15`, `tracker.ts` line 493) with special cases; P3-1 open;
  synthetic: fast squats under 1.4 s not counted (`minRepMs: 900`).
- **Approach:** turning-point segmentation on the refined signal; replace, not run beside, the current logic once
  proven.
- **Acceptance:** benchmark precision and recall >= current on every exercise and view; partial accuracy reported.

### 18. Counting unit for alternating exercises (P3-2)
- **Evidence:** roadmap: abduction, owner 6, app 11; count = min(left, right); repeated arm counted.
- **Approach:** product decision first (per arm or per pair), then use `sameAsPrevious` (LR2).
- **Acceptance:** owner's recordings counted exactly under the decided unit.

### 19. Use the phone's gravity sensor for 2D angles
- **Evidence:** `geometry.ts` `fromVertical`/`signedLean` assume an upright camera; `tilt.ts` gravity used only to
  pause (`ExerciseRun.tsx` lines 575-608).
- **Acceptance:** synthetic roll +-10 deg: lean within 1 deg of level; phone: roll recorded on >= 95% of reps.

### 20. Continuous-operation and regression rig
- **Evidence:** no test longer than a set; the programme requires 30 minutes; replay checks only in a private repo.
- **Approach:** CI replay of committed benchmark logs; 30-minute phone soak logging fps, inference, heap, drops.
- **Acceptance:** CI replay on every PR; soak: last 5 min fps and p95 inference within 10% of the first 5; heap growth
  < 50 MB; no crash.

## 6. Priority summary

| # | Opportunity | Main target | Effort | Status |
|---|---|---|---|---|
| 1 | Ground-truth benchmark | All accuracy targets | High | Framework: patch 4 |
| 2 | Per-change switches | Attribution | Low | Patch 1 |
| 3 | `numPoses` cost | Latency | Low | Protocol: patch 5 |
| 4 | Subject selection by continuity | Intrusion, stability | Medium | Patch 5 (synthetic) |
| 5 | Capture-time clock | Timing accuracy | Low | Patch 3 (synthetic) |
| 6 | Refined per-rep measurements | Depth accuracy | Medium | Open |
| 7 | Filter tuning | Jitter, lag | Medium | Study: patch 2 |
| 8 | View-aware signal | Measurement validity | Medium | Open |
| 9 | Side continuity and swap detection | Side >= 99% | Medium | Open |
| 10 | Frame-locked overlay | Perceived lag | Low | Open |
| 11 | Main-thread cleanup | FPS, latency | Low | Open |
| 12 | Model and resolution | Accuracy vs latency | Medium | Open |
| 13 | Exposure control | Low light | Low | Open |
| 14 | Re-acquisition | Availability | Low | Open |
| 15 | Unified confidence | Reliability | Medium | Open |
| 16 | Anatomical integrity | Outliers | Medium | Open |
| 17 | Turning-point segmentation | Precision/recall | High | Open |
| 18 | Alternating count unit | Count error | Low | QI Spine decision |
| 19 | Gravity-corrected 2D angles | Form accuracy | Low | Open |
| 20 | CI replay and soak | Regression, 30 min | Medium | Open |

## 7. Patches delivered with this audit (base `6e9415b`)

| Patch | Branch | Base | Content |
|---|---|---|---|
| 1 | `claude/p1-feature-switches` | `6e9415b` | Independent camera switches |
| 2 | `claude/p2-filter-study` | patch 4 | Measurement filter study (research code, no engine change) |
| 3 | `claude/p3-capture-clock` | patch 1 | Frame clock behind `captureTimestamps` |
| 4 | `claude/p4-benchmark` | `6e9415b` | Shared benchmark framework |
| 5 | `claude/p5-subject-selection` | patch 1 | Continuity subject selection behind `continuitySelection`; 1 vs 2 person protocol |
| 6 | `claude/p6-audit-doc` | `6e9415b` | This document |

Apply order where stacked: 1 then 3 and/or 5; 4 then 2. Patches 3 and 5 both edit `pose.ts` and
`camera-switches.ts`; apply one, then the other with `git am -3` (small, separate hunks).
