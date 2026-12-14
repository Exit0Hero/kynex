# Kynex TrueMotion consolidation: camera engine status, 9 Dec 2026

Branch `feat/truemotion-consolidated`, based on `6e9415bb5c9d9bcb99179afd9bbebf63784a84d2`
(`feat/claude-baseline-simple-camera`, 125 commits ahead of `dev/kynex-integrated`, re-verified today).
Author: Claude (Opus 5.5). Evidence tiers follow AGENTS.md: SOURCE, UNIT/SIMULATED, INTEGRATION, RECORDED VIDEO,
PHYSICAL, CLINICAL. Nothing in this document is PHYSICAL or CLINICAL evidence produced today.

## 1. Blockers (exact)

| Blocker | Effect | What unblocks it |
|---|---|---|
| This Claude account has no GitHub link (`check_repo_access`: `github_link_required`, push and private read) | Cannot push this branch, open the draft PR, or read `Exit0Hero/kynex-rnd` | Connect GitHub in claude.ai connectors with access to both repositories |
| `kynex-rnd` (36 validation recordings, FREEZE.json, protocols, replay, blind annotation packages) not readable | Section 4 of the brief (independent validation) cannot run: **NO VERDICT** for every recorded-video comparison | As above. Not present on the linked Windows PC either (no `D:\dev`; nothing Kynex-related in Documents, Desktop, Downloads, OneDrive) |
| ChatGPT's `07-measurement-side-continuity.patch` | Not on any branch or PR of `Exit0Hero/kynex` and not uploaded: not reviewed, not integrated | Upload it or push it to a branch |
| `pnpm build` downloads the MediaPipe model from storage.googleapis.com (HTTP 403 from this sandbox) | The `pose-assets` step of `pnpm check` cannot run here; every other step ran | Run `pnpm check` on a normal network (the identical failure occurs on the unpatched base) |

## 2. Integrated patches

Applied from `kynex-claude-patches-6e9415b.tar.gz`, all checksums verified (`sha256sum -c SHA256SUMS`: 7 OK), in the
specified order, each with `git am -3`, no conflicts. Patch 05 was **not** applied (05b instead).

| Order | Patch | Commit on this branch |
|---|---|---|
| 1 | 01-feature-switches | `c9c0f2a` |
| 2 | 03-frame-clock | `53cb371` |
| 3 | 05b-subject-selection-after-03 | `9efd68f` |
| 4 | 04-benchmark-framework | `698b237` |
| 5 | 02-filter-study | `61a1d29` |
| 6 | 06-audit-document | `5acf601` |
| new | Rep peak refinement (`repPeakRefinement`) | `799adf8` |
| new | Left/right limb swap guard (`limbSwapGuard`) | `d67eadd` |
| new | This report | (this commit) |

None of these existed on any newer commit of `Exit0Hero/kynex` (checked all branches and PR heads, 9 Dec 18:20 IST).

## 3. Inventory: camera work of the last two weeks

### 3a. Already committed on `feat/claude-baseline-simple-camera` (125 commits; detail in CAMERA_ROADMAP.md)

| Area | Main items (experimental engine unless noted) | Evidence level reached |
|---|---|---|
| Session records | Engine, versions and tracking losses saved with each result (1.8); app build on skipped exercises | PHYSICAL (phone sessions E7, E8) |
| Instrumentation | Camera measurement instrumentation (Phase 2), phone profiling, camera settings and brightness logged, replayable diagnostics (MR5) | PHYSICAL |
| Display | Fix 2.1 faster display filter (2.0 / 20), drawing only | RECORDED VIDEO + PHYSICAL (A1 not met by original protocol; restored for testing) |
| Scheduling | Fix 2.4 one inference per camera frame; fix 2.5 Web Worker (off by default, owner's decision) | PHYSICAL (S3, S4 not met; W1-W8 results) |
| Framing | Fix 2.2 per-exercise framing, presence-based crop detection, EN/HI guidance | RECORDED VIDEO |
| Timing robustness | R-LL-1/2 fault and dropout timing by elapsed time; defect A tracking-gap rep abandonment; sprint C 0.5 s re-placement; hold break on long gaps | SIMULATED + RECORDED VIDEO |
| Form | FA1/FA2 unseen checks "not assessed"; D-FORM-1 picture-plane lean guard; Phase 3 per-rep analysis; Phase 4 per-rep biomechanical measurements, compensations, reliability record | RECORDED VIDEO (no ground truth) |
| Counting | Defect E fix (`trackedCycle`), restAdapt continuous reps, stepping rule behind a test switch | RECORDED VIDEO (no ground truth) |
| Lifecycle | Camera stream leak fix, lifecycle guard, stale worker frames, resource release, worker init races | SIMULATED (20-cycle lifecycle) |
| Subject and anatomy | Subject continuity (single subject), pose integrity outlier rejection, hidden joints kept out of filter history | UNIT |
| Replay | Form-fix replay buffer and bounded video recorder | UNIT |

### 3b. Added by this consolidation (all behind development switches, OFF for real patients)

| Switch | What | Evidence |
|---|---|---|
| (all) | Each experimental change has its own switch; config recorded in diagnostics and benchmark metadata | UNIT |
| `captureTimestamps` | Capture/media/presentation/inference clocks kept apart; capture time as frame clock | SIMULATED: rep start error 51.3 ms -> 0.0 |
| `continuitySelection` | Keep the continuous subject when a second person is in view | SIMULATED: 96.7-100% availability when apart (vs 32-65%), 0 intruder frames |
| `repPeakRefinement` | Rep peak from the rep's unsmoothed metric (local quadratic fit) at rep close | SIMULATED: full reps correct 90.6% -> 98.8%, partial 100%, 0 false reps |
| `limbSwapGuard` | Left/right label exchange marks the limb group not observed | SIMULATED (injected exchanges): false reps 13 -> 2, side errors 1.9% -> 0.6% |
| `bench/` | Shared benchmark (synthetic + diagnostics runs + labels), filter study | Harness tests |

`lib/motion` (original engine): **0 lines changed** (`git diff --stat 6e9415b -- lib/motion` empty). Patient workflows,
exercise library, UI, engine selection: unchanged; new behaviour requires a test account on the experimental engine
and an explicit `kynex-camera-switches` override.

## 4. Tests (this branch, Node 22.23.5, pnpm 10.20.0)

| Step | Result |
|---|---|
| `pnpm typecheck` | Pass (all packages) |
| `pnpm test` | lib/motion 40/40; lib/motion-experimental 188/188; artifacts/web 64/64; artifacts/api-server 99/99 |
| `pnpm build` | `pose-assets` step: model download blocked (sandbox network). `vite build` (web): pass. API server build: pass |
| `pnpm bench:test` / `bench:typecheck` | 7/7 / clean |
| Patch application | All 6 patches + stated combinations apply on clean `6e9415b` |

## 5. Engine comparison

### 5a. Recorded-video validation (protocol in kynex-rnd): **NO VERDICT**

The frozen protocol, sealed test split, 36 recordings and blind annotations are in the private research repository,
which this session cannot read. No recorded-video, rep-precision, form-correction or measurement-validity verdict is
given for any engine. No annotations were invented; no retracted result is used.

### 5b. Synthetic benchmark (SYNTHETIC only; identical input; seeds 101-108; 1,728 sequences per engine)

| Engine | Commit | Precision | Recall | False reps | Partial correct | Full correct | Peak abs error med / p95 | Live lag med | Still SD |
|---|---|---|---|---|---|---|---|---|---|
| A. Original engine | lib/motion @ this branch (= base) | 100.0% | 95.0% | 0 | 100.0% | 90.6% | 2.9 / 11.5 | 115 ms | 1.13 |
| B. Committed experimental | `6e9415b` | 100.0% | 95.0% | 0 | 100.0% | 90.6% | 2.9 / 11.5 | 115 ms | 1.13 |
| C. Consolidated (refinement on) | this branch | 100.0% | 95.0% | 0 | 100.0% | **98.8%** | **1.7 / 7.6** | 115 ms | 1.13 |
| D. Alternatives (filter study) | this branch | 99.8-100% | 94.6-95.6% | 0-19 | 98.6-100% | 97.7-99.6% | 1.4-2.5 / 7.7-10.0 | 0-35 ms | 1.34-2.40 |
| E. Multi-model branch (tracker) | `e66cdd5` | 100.0% | 95.0% | 0 | 100.0% | 90.6% | 2.9 / 11.5 | 115 ms | 1.13 |

Interpretation: A, B and E are genuinely different engines (verified: only the experimental tracker emits per-rep
analysis; squat definitions differ) but score identically here, because the synthetic person has none of the problems
their differences address (3D standing-knee bias of 142-157 deg that `restAdapt` exists for, tracking gaps, placement).
**The synthetic benchmark cannot rank A, B and E; only the recordings can.** E's MoveNet/RTMPose/face models run only in
a browser with model files and were not evaluated. Recall 95% for all: fast partial squats (< 1.7 s) never count
because of the squat's `minRepMs: 900` (filter-independent finding).

With injected left/right exchanges (96 sequences): A and B 13 false reps, 1.9% side errors; C with `limbSwapGuard`
2 false reps, 0.6% side errors.

Not measurable here: latency on a phone, inference FPS, tracking continuity on real video, form-correction accuracy,
joint-angle validity.

## 6. Research repository

Not inspected (blocked). Directories and files requested in the brief (experiments/validation/*, FREEZE.json,
BENCHMARK_RESULT_2026-12-06b.txt, x1_cv/BENCHMARK_PROTOCOL.md, EXPANDED_RESEARCH/92_CV_BENCHMARKING_REPORT.md, ...) remain
unread. Whether improvements exist only there is unknown. `bench/` was built to complement, not replace, that
infrastructure: `bench/run-recording.ts` reads the app's diagnostics runs; it should be pointed at the research
repository's replay data rather than duplicating it.

## 7. Requires independent human annotation

Rep boundaries and full/partial labels for rep precision/recall and partial-rep accuracy; left/right labels for side
identification; form-fault labels for form-correction accuracy; frequency of model left/right exchanges on our
videos (decides `limbSwapGuard`); occlusion and second-person episodes (decides `continuitySelection`).

## 8. Requires physical-device testing

Whether Chrome on the owner's phone supplies `captureTime` (one diagnostics session); one- vs two-person inference
cost (protocol: docs/camera-evidence/2026-12-09_subject_selection.md); `repPeakRefinement` A/B with the owner's counts;
low-light frame rate with exposure constraints; 30-minute soak (fps, inference, heap); frame-locked overlay preference;
second-person intrusion check.

## 9. Remaining defects and limitations

- `limbSwapGuard` causes tracker interruptions while limbs are hidden (62 over 96 synthetic sequences with frequent
  exchanges); justified only if real exchanges are frequent.
- `repPeakRefinement` raises slow-rep median peak error 1.6 -> 2.0 deg (unsmoothed noise).
- Fast partial squats under ~1.7 s never count (`minRepMs: 900`); fast full squats under ~1.4 s rarely count.
- Measurement smoother lag 115 ms median; no alternative filter selected (synthetic only).
- Front-view knee angles biased 5-25 deg at standing (roadmap); ROM from front views is not an absolute angle.
- P3-1, P3-2 (alternating count unit), D-FORM-1 follow-ups, defect E awaiting physical confirmation (roadmap).
- No ground truth for any recorded result; no clinical validation.

## 10. Prioritised camera roadmap (updated)

| # | Item (brief's list) | Status | Next acceptance test |
|---|---|---|---|
| 1 | Benchmark on the 36 recordings with frozen protocol (20) | Blocked (access) | Replay A/B/C/E per FREEZE.json; NO VERDICT without annotations |
| 2 | Physical session: captureTime, 1 vs 2 person, refinement A/B (7, 17, 13) | Ready | Protocols in docs/camera-evidence |
| 3 | Measurement-side continuity (1) | Awaiting patch 07 review | Side label accuracy >= 99% on labelled side/diagonal clips |
| 4 | Left/right swap guard (2) | Implemented, off | Real exchange frequency from recordings; enable if > 1 per minute |
| 5 | Unified landmark confidence (3) | Open | Visibility-vs-error calibration curve on annotated frames |
| 6 | Anatomical integrity (4) | Partial (pose-integrity) | Injected distortions >= 95% detected, <= 0.5% false rejection |
| 7 | Subject continuity (5) | Implemented, off | Intrusion clips: >= 95% availability when apart, 0 intruder frames |
| 8 | Occlusion recovery (6) | Partial (gap rules) | Walk-out/walk-in re-acquisition median and p95 |
| 9 | Measurement vs display smoothing (8) | Done (separate filters) | - |
| 10 | View-aware measurements (9) | Open | Front-view squat recall with restAdapt off >= current |
| 11 | Frame-synchronised rendering (10) | Open | Overlay alignment error lower, +10 ms max display delay |
| 12 | Segmentation, continuous/partial, fast/slow reps (11-13) | Partial (refinement) | Labelled recall/precision >= 98%, partial >= 95% |
| 13 | Compensation and asymmetry (14) | Partial (Phase 4) | Labelled compensation episodes |
| 14 | Gravity-aware measurements (15) | Open | Synthetic roll +-10 deg within 1 deg |
| 15 | Low light (16), mobile inference (17), lifecycle (18), 30-min (19) | Physical | Soak and dim-light protocols |

## 11. TrueMotion maturity, by evidence tier

Public information on TrueMotion is company-published, not peer-reviewed. Hinge Health describes an on-device 3D pose
model benchmarked against Apple Vision and MediaPipe on an internal OptiTrack motion-capture set (5 participants,
34 exercises, about 83 minutes), reporting 37 landmarks at 47 FPS on a Pixel 3 and claiming higher accuracy than
MediaPipe; a research post describes a ~4M-parameter model with partial-view training (out-of-frame PCP 45.4% -> 63.3%).
Hinge also announced Movement Analysis (joint angles, symmetry, endurance). No independent clinical validation of
TrueMotion measurements was found.

| Dimension | Kynex today | Highest evidence tier | What it would take to approach TrueMotion |
|---|---|---|---|
| Pose estimation | MediaPipe Pose Landmarker Full (public model) | SOURCE | Measured landmark error vs motion capture on our exercises; any model change chosen on identical recordings |
| Landmark accuracy | Not measured | none | Motion-capture or goniometer reference (VP1 protocol) |
| Temporal stability | Filters separated; lag 115 ms (synthetic) | SIMULATED + PHYSICAL (display lag) | Real-video jitter and lag on annotated clips |
| Rep counting | Mature state machine, many fixes | RECORDED VIDEO without ground truth | Frozen labelled benchmark: precision/recall >= 98% |
| Form correction | Rules + per-rep analysis | RECORDED VIDEO without ground truth | Clinician-labelled fault episodes; agreement statistics |
| Biomechanics | Per-rep measurements, compensations, reliability record | UNIT / RECORDED VIDEO | View-aware validity per exercise |
| ROM measurement | Angles reported; front-view bias known | RECORDED VIDEO | Goniometer agreement (bias, limits of agreement) |
| Functional assessment | Not implemented as a product | none | Defined assessments + validation |
| Mobile performance | 29-37 ms inference, ~20 fps in low light on owner's phone | PHYSICAL (one phone) | Device matrix; 30-min soak |
| Real-world robustness | Many guards; intrusion/swap/occlusion simulated | SIMULATED + PHYSICAL (limited) | Recorded robustness matrix with labels |
| Clinical validation | None | none | Prospective study against reference instruments |

No parity percentage is assigned: there is no shared metric measured on both systems. What blocks each level, as
measurable criteria:

- **To claim ~60%** (comparable engineering basis): frozen labelled benchmark run on the 36 recordings with rep
  precision and recall >= 95% and partial accuracy >= 90% (reference-relative); p95 capture-to-render <= 150 ms and
  >= 20 fps on two Android devices; 30-minute soak without crash or > 10% fps decay.
- **To claim ~80%**: precision/recall >= 98%, partial >= 95%, side identification >= 99% on labelled side and diagonal
  views; joint-angle agreement with a goniometer within +-5 deg (95% limits) for the six priority exercises in their
  recommended view; robustness matrix (low light, occlusion, second person) passed on recordings.
- **Competitive parity**: landmark accuracy measured against motion capture on our exercises at least matching
  MediaPipe Heavy, which Hinge reports TrueMotion exceeds; out-of-frame robustness; a published or independently
  reviewed validation; a device matrix including low-end phones. This likely requires either a better public model
  chosen on recordings (RTMPose/RTMW are Apache-2.0 and run on Android; licences of converted assets must be checked
  per distribution) or a proprietary model trained with partial-view augmentation, which is a research programme, not
  a patch.

## 12. Pose model feasibility (SOURCE: public documentation only; nothing benchmarked today)

| Option | Licence | Mobile | Fit |
|---|---|---|---|
| MediaPipe Lite / Full / Heavy | Apache-2.0 | Web and Android; Heavy markedly slower | Current family; Lite vs Full vs Heavy is the cheapest experiment (same API) |
| MoveNet Lightning / Thunder | Apache-2.0 | TF.js / TFLite, real time on phones | 17 keypoints, 2D only: no feet or depth; loses heel/toe checks |
| RTMPose (s/m) | Apache-2.0 (source); some converted mobile assets carry their own licences | Android (ncnn, LiteRT, Qualcomm) | Strong 2D accuracy/speed; top-down needs a person detector; 2D only |
| RTMW whole-body | Apache-2.0 (source) | Android LiteRT conversions exist | 133 keypoints incl. hands/feet; heavier; more landmarks are not evidence of better measurement |
| Anatomical constraints, temporal refinement, view-aware selection, confidence-aware filtering | n/a (our code) | n/a | Where today's gains came from; continue |
| Lightweight multi-model verification | n/a | Doubles inference cost | Only with measured benefit on recordings; not in live sessions |
| Proprietary model | Own | Own | Long-term; needs labelled data and motion-capture reference |

Recommendation: run the 36 recordings offline through MediaPipe Lite/Full/Heavy first (identical API, identical
landmarks, no product change), then RTMPose-m with the same downstream engine where 2D suffices, scoring each with the
frozen protocol. Do not run several models live.
