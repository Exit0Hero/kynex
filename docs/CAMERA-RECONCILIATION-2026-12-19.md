# Camera intelligence reconciliation (19 Dec 2026)

| | |
|---|---|
| Base | `main` at `513a198` (PR #59, full upstream sync). Backup branch: `backup/main-513a198-2026-12-19` |
| Branch | `consolidate/camera-reconciliation-2026-12-19` (8 commits, listed in section 12) |
| Criteria | Frozen before any code change: `docs/camera-evidence/2026-12-19_camera-reconciliation-criteria.md` (`d4f1bb3`) |
| `lib/motion/` | Unchanged (`git diff 513a198 -- lib/motion` is empty) |
| Database, API | Unchanged (no migration, no route change) |
| Real patients | Unchanged: every change is test-only, documentation, bench tooling, or behind the existing test-account engine gate |

Evidence tiers: SOURCE, UNIT/SIMULATED, INTEGRATION, RECORDED VIDEO, PHYSICAL, CLINICAL. **Nothing in this report reaches
PHYSICAL or CLINICAL.** Phone figures from earlier work are marked QUOTED: they come from earlier records and were not re-measured.

## 1. Summary

- **Nothing valuable was lost.** All 76 remote branches (main and 75 others) and 59 pull-request heads were audited. 53
  branches are fully merged into main. Of the 22 with unmerged commits, 20 are camera-related and were compared
  semantically. 2 are unrelated: cognitive AI (its AI commits are already in main) and the CI-trigger commits of the
  upstream sync.
- **Two genuine defects were found and fixed**, both affecting test accounts only:
  1. **Side choice (R4).** A side-view one-sided exercise locked onto whichever side the camera saw first. Facing the
     camera first, then turning side-on, gave 0 reps (SIMULATED). The fix existed only on an unmerged original-engine
     branch (`b9f5de0`). It has been adapted into the experimental engine.
  2. **Try it (R5).** Care → Learn → Try it always ran the original engine, so test accounts could never try the camera
     work outside a prescribed session. It now uses the same engine gate as prescribed sessions, and it is the
     prescription-free way to test (section 10).
- **Recovered:** 6 regression tests from PR #14 that guard behaviour main already has; 14 Dec research evidence from 7
  branches (27 files, documents and bench tools only); and a replay identity check that needs no private data.
- **Not recovered, by design:** PR #14's competing multi-model pipeline (owner decision of 12 Dec, still valid), every
  rejected candidate, and two items that need an owner decision (section 9).

## 2. Branch inventory

Merged into main (53; patches present, none reverted): `dev/kynex-integrated`, `feat/claude-baseline-simple-camera`,
`feat/truemotion-consolidated`, `-multimodel-v3`, `-multimodel-v4`, `-movement-lab-v5`, `-extended-anatomy-v6`,
`-mobile-optimization-v7`, `fix/exercise-camera-user-experience`, `fix/mobile-camera-foundation`,
`feat/movement-intelligence-v1` (Days 1–7), `delivery/day8b/8c/8e/9a/9b/9c/10a/10b/10c-*`, `delivery/v2-unified-camera`,
`delivery/v2-session-pdf`, `delivery/v3-full-session-timeline`, `feat/camera-evidence-phase1`, `feat/camera-phase2…13-*`,
`fix/session-recovery-camera`, `fix/skeleton-laptop-latency`, `feat/viewpoint-integrity`, `feat/background-contamination`,
`feat/regional-depth-reliability`, `feat/prescription-integrity`, `integration/camera-reliability-m1` and the M1 `fix/*`
branches, `feat/pose-subject-guard`, `feat/camera-performance-diagnostics`, and the `sync/*` branches. Main has 7 reverting
commits; each one is a documented rejection (fix 2.1, sprint A/B/E, Defect E attempt 3, P7.6).

Unmerged (22): see the matrix in section 3. Under "Patch" below, `+` counts commits with no patch-equivalent in main and
`−` counts commits that are equivalent (`git cherry`).

## 3. Commit and feature reconciliation matrix

Method: `git cherry` for patch equivalence. Files changed on each branch were then compared blob by blob against main.
Each branch's **own tests** were run against main's engine: a test that passes means the behaviour is present, even
when the patch is not. For installer branches, the files embedded in the installer were compared with main.

| Branch / commits | Patch | What it does | Classification | Evidence |
|---|---|---|---|---|
| `feat/multi-model-movement-engine` (PR #14), 175 | 170 + / 5 − | Second multi-model pipeline (RTMPose/RTMW via ONNX, MoveNet, MediaPipe Heavy escalation, hand/face specialists, regional fusion, studio UI) | **Implemented differently / superseded.** Main's TrueMotion v3–v7 + Movement Intelligence own this role. Owner excluded it on 12 Dec (`docs/CONSOLIDATION-2026-12-12.md`) | SOURCE: 63 files absent, 21 differ. Its `lib/motion/subject.ts` change breaks the protected-engine rule |
| ↳ recorder bounding, stop timeout (`0c9361f`, `4ed8233`) | – | Bounded local video recording | **Present and active** (identical code in `videos.ts`) | SOURCE |
| ↳ dropout regressions (`341923c`), display presence (`0c88c98`) | – | 6 tests | **Present; tests recovered (R1)** | UNIT: 6/6 pass unmodified on main |
| ↳ live range meter (`range-feedback.ts`, `session-view.ts`) | – | Target-range bar on the camera screen | **Genuinely missing. Owner decision** (layout change, D-055) | SOURCE |
| ↳ MediaPipe Heavy escalation; RTMPose/RTMW ONNX runtime | – | Precision escalation, whole-body specialist | **Unverified research.** Not recovered. QUOTED (`165acd7`): Heavy read one overhead arm 20° low on a real recording | SOURCE |
| ↳ hand crop specialist, distal anatomy, anatomical state, motion-cycle machine | – | | **Implemented differently** (`models/*`, `extended/*`, Movement Lab; tracker cycles) | SOURCE |
| `fix/experimental-camera-subject-parity` (PR #13), `experiment/anatomical-reference-layer` | 13 + / 2 − | First commits of the PR #14 line; diagnostic anatomical references | **Superseded / diagnostic only** (excluded 12 Dec) | SOURCE |
| `feat/landmark-reliability-m2` (PR #10): bone-length `06c9fbd`, 2D jump quarantine `58a7674` | 2 + | Original-engine guards | **Rejected** in the original line by `9cef973` ("made real-camera tracking worse"); the concern is **implemented differently** in experimental `PoseIntegrity` + `joint-jump.ts` | UNIT: M2 tests fail on the experimental API, by design |
| `dev/movement-build`, `fix/tracking-regression`: `9cef973` dropouts | 9 + | Removes rejection layers; dropout tests | **Present** | UNIT: 4/4 of its dropout tests pass on experimental |
| ↳ `c08cb7c` squat counts when a straight knee reads short of 168° | | | **Present (implemented differently)** | UNIT: 6/6 of its tests pass on experimental |
| ↳ `b9f5de0` side chosen at exercise start | | | **Genuinely missing → recovered (R4)** | UNIT: its side test failed on experimental (0 of 3); now 3 of 3 |
| ↳ `b9f5de0`/`165acd7`/`21d44db`/`44f78bf` image-plane measurement | | Side-view knee and elbow checks and front-view abduction measured in the image plane | **Genuinely missing. Owner decision** (conflicts with the 14 Dec "evaluation only, not substitution" record) | UNIT: false "keep elbow/knee straight" cues reproduce under a world-depth error |
| ↳ `6f80fdf` oblique forward flexion vs side lean | | | **Implemented differently** (D-FORM-1 3D trunk lean, `9fc89fe`) | SOURCE |
| `candidate/defect-e4`, `dev/defect-e4-integrated` | 1–2 + | Defect E attempt 4 | **Present** (`trackedCycle` in main through `6a4f8da`) | SOURCE |
| `perf/day1` | 3 + | Capture-size and async light-check switches | **Rejected / superseded**: no phone measurement; the light check was replaced by FIX-02 | SOURCE |
| `feat/truemotion-multimodel-v2` | 0 | Merge commit only | **Present** | `git cherry`: nothing new |
| `delivery/day8a-installer`, `day8d-installer`, `day9c-readiness` | 1 + each | Installer scripts only | **Present** (installer artefacts only) | SOURCE: embedded tests and docs identical in main; sources evolved further |
| `feat/independent-movement-validation` | 2 + | Validation criteria, results, physical reference protocol, annotation tool | **Unverified research → evidence recovered (R3)** | |
| `feat/anatomical-reliability-v2` | 3 + | World-flip handling | **Rejected** (fails AR1/AR2/AR3/AR5) → docs and benchmarks recovered; code not | RECORDED VIDEO (in its doc) |
| `feat/camera-performance-v2` | 4 + | LatestFrame worker path | **Rejected** (PHYSICAL, QUOTED: latency +25–40 ms p50) → docs recovered | |
| `feat/camera-bottleneck-isolation` | 3 + | Phone bottleneck diagnostics D1–D6 | **Research → evidence and tools recovered** | QUOTED PHYSICAL: 20 fps = auto-exposure mode; second person +23 ms/frame |
| `feat/adaptive-person-inference` | 5 + | Alternating one/two-person models | **Rejected** (more wrong-person frames) → docs and tools recovered | |
| `feat/lightweight-person-detector` | 2 + | SSD MobileNetV2 detector | **Rejected** (D-3: ~52 ms vs 8.7 ms budget) → docs recovered | |
| `feat/rtmw3d-evaluation` | 2 + | RTMW3D feasibility | **Unverified research, blocked at the A5 RAM gate** → criteria recovered; pilot stays on its branch | |
| `feat/cognitive-care-ai` (PR #12) | 2 + / 9 − | AI layer | Not camera; AI commits already in main | |
| `sync/full-upstream-2026-12-19` | 2 + | CI trigger commits | Not camera | |

## 4. Recovered functionality (this branch)

| Item | Commit | What changed | Evidence |
|---|---|---|---|
| R1 | `4006996` | `camera-dropouts.test.ts`, `display-presence.test.ts` from PR #14 (unmodified) | UNIT 6/6 |
| R2 | `042d665`, `e59bf87` | `bench/camera/identity.ts` + baseline for 513a198: 200 replays (4 committed clips × 25 exercises × app/plain) | Same code twice: 200/200 identical. Original vs experimental engine: 200/200 flagged, exit 1. ~2 s |
| R3 | `041659c` | 27 files from 7 research branches: docs and bench tooling only | `bench:typecheck`, `bench:test` pass |
| R4 | `05110a6` | Experimental tracker: side-view one-sided exercises choose their side when the first rep/hold starts (hysteresis: `SIDE_MARGIN` for `SIDE_SWITCH_MS`) | UNIT: SL1–SL4 6/6 (SL1 failed before the fix). Identity 200/200; `sideRechosen` = 0 on all 20 side-view one-sided replays |
| R5 | `212c2d0` | `try-it-engine.ts`; Try it uses `useMotionEngine()` | UNIT: TI1–TI3 + fail-closed 6/6. INTEGRATION (headless Chrome, fake camera, test patient): `engine = experimental` with that choice and `original` with the other, model on the main thread, 0 page errors, identical setup screen |

## 5. Already present (no action)

Recorder bounding; dropout robustness; display-presence preservation; squat straight-knee rule; Defect E4 and Defect A
attempt 3; remediation FIX-01…15; Days 1–10 Movement Intelligence (in Movement Lab); V2 unified camera, V3 timeline and
PDF; Phases 1–13; session recovery; viewpoint integrity; background contamination BG-M; `a29337a` (replay omits
unreliable joints), which the 12 Dec record still listed as a candidate.

## 6. Rejected experiments (kept on their branches, not reintroduced)

Fix 2.1 display filter (A1 missed); 2.4 frame scheduling physical (QUOTED: S3 81%, S4 6.0% missed); sprint A/B/E attempts;
Defect E attempt 3; P7.6 duty cap; M1/M2 rejection layers (`9cef973`); perf day 1; world-flip filter; LatestFrame worker
(PHYSICAL); adaptive person inference; SSD person detector; calf baseline attempts 1–2, Trial O, lunge candidates
(12 Dec record); PR #14 as a whole pipeline.

## 7. Runtime feature activation matrix

Paths: **PS** prescribed session (`SessionPlayer` → `ExerciseRun`); **TI** Care → Learn / library → Try it; **ML** Movement Lab
`/lab` (test accounts only), including the Live Intelligence, Orchestration and Model-compare tabs. Real patients always get
the original engine in PS and TI. Test accounts default to experimental (Account → Motion engine).

| Capability | Real patient (PS, TI) | Test account PS | Test account TI (after R5) | ML |
|---|---|---|---|---|
| MediaPipe Pose Full, main thread | yes | yes | yes | yes (primary) |
| Pose in a Web Worker | no | no: switch on, but also needs device switch `kynex-pose-worker` (off; PHYSICAL rejection 14 Dec). 24 Dec: keeps the newest frame (d6ef3d7); link `?camworker=1`. Phone A/B 24 Dec (built app): +11 % frames analysed and the main thread freed (long tasks 14/s → 0.1/s), but skeleton delay estimated ~12 ms (p50) / ~28 ms (p95) longer, so P2 fails; 5-minute run not done. Attempt 2 (fresh-frame scheduling, camera time on every frame): delay now measured, 87–89 / 127 ms against 84 / 121 on the main thread, frames 12.9–13.4 against 13.9. P1 and P2 fail, so it stays off (no further attempt). The worker only loads in the built app, never in the development server. | same | – |
| MediaPipe Heavy / RTMPose / RTMW / RTMW3D | no | no | no | RTMW3D listed as unavailable |
| MoveNet Lightning/Thunder secondary | no | off (`secondary*` switches) | off | yes (research) |
| Hand / face specialists | no | face shadow for neck exercises (diagnostic) | no | yes (regional worker) |
| Unified anatomy, fusion, joint ownership, biomechanics, compensation, measurement confidence, viewpoint evidence | no | research overlay only (`allowResearch`) | no | yes |
| Subject continuity, two-person detection, continuity selection | no | on | on | yes |
| Pose integrity (outlier rejection) | no | on | on | – |
| Joint-jump guard, limb-swap guard, side continuity, peak refinement | no | off (switches) | off | – |
| Measurement smoothing | original | experimental | experimental | – |
| Display smoothing, camera-frame scheduling | no | on | on | – |
| Rep classification (completed / partial / uncertain), squat corroboration, range levels | old rule | yes | yes (no range level: practice) | – |
| Side chosen at exercise start (R4) | no | yes (sides "both"/"left"/"right" are explicit, so applies when a plan item has no side) | yes ("Nearest") | – |
| Setup sheet, spirit level, edge glow, guidance caps, correction pop-up (FIX-01…14) | no | yes | no (Try it keeps its own simpler screen) | – |
| Movement / floor / head pattern recognition | no | diagnostics only, never dosing | no | – |
| Session recovery, timeline, PDF, saved engine + build (0010) | yes | yes | nothing saved (practice) | recordings local |

**Added 24 Dec 2026** (all off for everyone unless a test account turns them on with the link shown; nothing here is on
for real patients):

| Capability | Real patient | Test account default | Test link | Status (evidence) |
|---|---|---|---|---|
| Display stabiliser, full candidate (DT) | no | off | `?camstab=1` | Failed the frozen gate twice (RECORDED VIDEO). Stays off. |
| Hip-anchored leg identity, drawing only (LI) | no | off | `?camlegs=1` | Passes on development clips (lunge1: 41 → 8 drawn leg swaps, no clean clip worse). Fresh phone validation 24 Dec: **passes the frozen gate** (fresh lunges 15 → 3 drawn swaps; all 9 clean clips identical; no lag; no leg drawn away from the real legs on video). Proposed for activation; off until the owner decides. |
| Camera asks for 30 fps (F3) | no | off | `?camfps=30` | A refusal falls back to the normal request (df525ae, UNIT). Phone A/B 24 Dec: request granted but the camera still gives 20 fps (50 ms exposure), alone or with the worker. No gain, no harm. Stays off. |
| Worker + 30 fps together | no | off | both links | Phone 24 Dec: same as the worker alone (15.3 fps analysed); 30 fps adds nothing. Stays off. |
| Adaptive single-person inference | no | not wired in | – | Ported and tried twice on composites (RECORDED VIDEO, real inference). Wrong-person problem fixed, but availability, one rep and the speed target fail. **Stays off** (docs/camera-evidence/2026-12-24_adaptive-inference-port.md). |
| Patient-camera diagnostics | no | off | `?camdiag=1` | Opt-in, test accounts; nothing is uploaded. |
| Red fault joints follow a drawn leg exchange | no | follows LI | – | UNIT only. |

## 8. Before and after

| Gate | Base `513a198` | This branch |
|---|---|---|
| `pnpm typecheck` | pass | pass |
| lib/motion | 41/41 | 41/41 (unchanged) |
| lib/motion-experimental | 1107/1107 | **1119/1119** (+6 recovered, +6 R4) |
| artifacts/web | 452: 440 pass, 12 skipped | **458: 446 pass**, 12 skipped (+6 R5) |
| artifacts/api-server | 220/220 | 220/220 |
| Total failures | 0 | 0 |
| Web build (`vite build` + `check-dist`) | pass (1369 files) | pass (1369 files) |
| API build | pass | pass |
| `bench:test` / `bench:typecheck` | 7/7, pass | 7/7, pass |
| `bench:synthetic` summary rows (2160 trials) | ALL: detection 100.0, full 95.4 | identical |
| Replay identity (200) | baseline | 200/200 identical |
| `lib/motion` diff | – | empty |

`pnpm build` runs `pose-assets.mjs` first, which downloads the pose model from `storage.googleapis.com`. This sandbox's
network policy refuses that host (HTTP 403), so the build was verified with `vite build` + `check-dist` and the model
step skipped, on both base and branch. Expect it to pass on a normal network. The 288-replay check needs a private
phone recording and was not run; the 200-replay public check stands in for it here.

## 9. Owner decisions needed (not implemented)

1. **Image-plane measurement for side-view knee/elbow checks and front-view abduction** (M2 `165acd7`, `21d44db`, `44f78bf`,
   measurement parts of `b9f5de0`). In the experimental engine, a world-depth error on a straight arm or knee still raises
   "keep your elbow/knee straight" (SIMULATED). Since FIX-09 this no longer loses the rep, only gives a false cue. QUOTED
   (M2, one real recording): false elbow cues 16 → 0, full reps 23/42 → 42/42. The 14 Dec regional-depth record says
   "evaluation only, not a substitution" until ground truth exists. Options: (a) keep as is; (b) a frozen-criteria
   evaluation-only comparison on recordings; (c) adopt for the form checks only, behind a test switch.
2. **Live range meter on the patient camera screen** (PR #14 `range-feedback.ts`, tested logic, presentation only). It
   changes the layout, so per D-055 it needs mobile and PC mockups and approval first. Try it already shows a progress bar.

## 10. Test-account workflow (no prescription needed)

1. Run locally: `npx -y pnpm@10.20.0 install`, then
   `PORT=3000 DEMO_PASSWORD=<your own, 10+ chars> TEST_SIGN_IN_CODE=<your own code> npx tsx artifacts/api-server/src/index.ts`.
   Keep both values in your own environment; never commit them.
2. Sign in as a test patient: +91 99999 00001 (or 00002, 00003) with your `TEST_SIGN_IN_CODE`.
3. Account → Motion engine: Experimental (the default for test accounts) or Original, to compare.
4. **Any exercise without a prescription:** Care → Learn → choose the exercise → "Try it with the camera". Nothing is saved.
   Side: "Nearest" exercises R4.
5. **Full patient flow:** have the test physio add the exercise to the test patient's plan, then Home → session.
6. **Research:** `/lab` (Movement Lab; test accounts only). Camera switches: localStorage `kynex-camera-switches`
   (see `camera-switches.ts`); diagnostics: `kynex-camera-diag = 1`.

## 11. Physical testing checklist (owner, real phone; Experimental engine; diagnostics on)

1. **R4:** Try it → shoulder flexion, Side "Nearest". Start facing the phone for 3 s, then turn side-on with the right arm
   nearest; 5 reps. Expected: counted on the right; no long "Can't see your …". Repeat with the left arm. Repeat for hip
   extension, hamstring curl, seated knee extension and straight-leg raise.
2. **R4 lock:** after 2 reps, turn round and do 2 reps with the other arm. Expected: not counted (side stays locked).
3. **R4 regression:** single-leg stance (front view) behaves as before.
4. **R5:** sign in as a test patient with no prescription; Care → Learn → squat → Try it. Counts appear. Switch Account →
   Motion engine to Original, repeat, compare counts.
5. **R5 real patient:** with a non-test account, Try it behaves exactly as before.
6. Carry-over items not yet physically confirmed: remediation FIX-01…15 checklist (`claude/camera-remediation-handover.md`),
   Defect E4, Defect A attempt 3.

## 12. Final camera architecture and commits

camera (`pose.ts` `useCamera`) → MediaPipe Pose Full (main thread; worker double-gated off) → `SubjectContinuity` →
`PoseIntegrity` → `PoseSmoother` (measurement) / `DisplaySmoother` (drawing) → **one tracker**
(`lib/motion-experimental/src/tracker.ts` for test accounts, `lib/motion` for patients) → events → coach, counter, saved
result. Engine choice in one place (`engine.ts`), now used by both prescribed sessions and Try it. Multi-model,
specialist and fusion work runs only in Movement Lab or behind off switches: one authoritative live model, as required.

```
d4f1bb3 Camera reconciliation: freeze acceptance criteria R1-R5 before implementation
042d665 Bench: replay identity check on committed development clips (R2)
4006996 Recover dropout and display-presence regression tests from PR #14 (R1)
041659c Recover 14 Dec camera research evidence: documents and bench tooling only (R3)
e59bf87 Bench identity check: run on the original engine too (decoder fallback)
05110a6 Experimental engine: side-view one-sided exercises choose their side when the exercise starts (R4)
212c2d0 Try it uses the same engine gate as prescribed sessions (R5)
(this report)
```

## 13. Limitations

- No PHYSICAL or CLINICAL evidence for R4/R5; R4 is SIMULATED only. The development clips face the camera, so the
  identity check cannot exercise R4.
- The browser smoke test was desktop headless Chrome with a fake camera and **no pose model** (download blocked), so no
  live counting was observed. It shows only the engine routing and screens.
- Not pushed: the session's GitHub account is not linked. Delivered as a bundle with a publish script.
- `CLAUDE.md` refers to `artifacts/api-server/src/auth/open-testing.ts`, which does not exist at `513a198`. Open-testing
  behaviour after the upstream sync was not re-verified.
- Windows not run here.
