# Kynex development handover (13 Dec 2026)

This document lets any coding agent (Claude, ChatGPT, Codex, Copilot) or developer continue Kynex camera and movement
work without earlier conversations. Read AGENTS.md first, then this file.

## 1. Where things are

| What | Where |
|---|---|
| Single development branch | `dev/kynex-integrated` on github.com/Exit0Hero/kynex (the fork) |
| Copy in the original repository | `dev/kynex-camera-integrated` on github.com/Illuminidli/kynex (draft PR #46 into `main`, never merge without the owner) |
| Accepted code commit | `a226bd5` (background-track contamination fix, 13 Dec, QA PASS); earlier: `42807af` (person re-acquisition) |
| Upstream incorporated | Illuminidli `main` b8809e7 (docs/UPSTREAM-SYNC.md). Upstream main has 7 newer commits up to 21f833e, NOT yet reviewed or merged (one is the camera-screen restyle D-096) |
| Archived research | `archive/camera-research/*` and `archive/fork-history/*` branches on Illuminidli (section 6) |
| Detailed notes copied from local disk | `docs/dev-notes/2026-12-13/` (section 9) |
| Evidence and criteria per change | `docs/camera-evidence/*.md` |

Policy (AGENTS.md, docs/UPSTREAM-SYNC.md):
- Every feature branch starts from `dev/kynex-integrated` and returns to it only after verification.
- Fetch and review upstream before each milestone. Never merge into `main`, never force-push, never deploy to production.

## 2. Architecture (short)

- **Apps:** `artifacts/web` (React patient/clinician app, camera session `components/ExerciseRun.tsx`, camera pipeline
  `lib/pose.ts`) and `artifacts/api-server` (Express + Drizzle; dev mode uses PGlite in `.local-db`).
- **Two movement engines:**
  - `lib/motion`: the ORIGINAL engine. Protected: byte-identical to upstream and never edited.
  - `lib/motion-experimental`: our engine. Only test accounts can select it (Account > Motion engine; localStorage
    `kynex-motion-engine`), and real patients always get the original.
- **Pipeline (experimental):** camera -> MediaPipe Pose (main thread; worker inference exists but is off until W4–W6
  pass) -> person tracking (`artifacts/web/src/lib/subject-continuity.ts`, two-person detection) -> anatomical guards ->
  smoothing -> `ExerciseTracker` (`lib/motion-experimental/src/tracker.ts`) -> rep/hold records -> saved session.
- **Switches:** `artifacts/web/src/lib/camera-switches.ts` (EXPERIMENTAL_SWITCHES vs ORIGINAL_SWITCHES).
- **Diagnostics:** localStorage `kynex-camera-diag=1`; data accumulates in `window.__kynexDiag`.
- **Movement Lab** (`/lab`, test accounts only): extended anatomy, hand/face/regional tracking, 3D skeleton, secondary
  model verification.
- **Cognitive Care AI:** off unless the server sets `AI_CARE_ENABLED=1`; migration `0012_ai_cognitive_care`. The next
  free migration number is 0013.

## 3. Completed and accepted (all on dev/kynex-integrated)

TrueMotion phases 1–7 (Phase 7 mobile optimisation, head 1f9781e), plus:

| Area | Commit / criteria |
|---|---|
| Exercise-camera remediation, Defect A, Defect E4 | remediation 8e80e92; defect E attempt 4 |
| Consolidation of all accepted branches | 9c28b54, docs/CONSOLIDATION-2026-12-12.md |
| Upstream sync | 81c9256 |
| End set (a stalled set can be ended; not completed, no reps invented) | ff7786e |
| Start-only foot room 0.90 (lower-body framing) | e756aed |
| Neck face tracking in SHADOW mode (diagnostics only; face-assisted counting OFF) | 805da15, criteria 2026-12-12_neck-face-shadow-criteria.md |
| Prescription integrity R1–R11 (target source and engine saved; result groups counted / target reached but not counted / not reached / unverified) | 249d466, docs/PRESCRIPTION-INTEGRITY.md |
| Viewpoint integrity VP1–VP12 (a rep unseen >= 1 s across a wrong-view period becomes an unverified attempt) | 8086f76, 2026-12-12_viewpoint-integrity-criteria.md |
| Person re-acquisition RQ1–RQ18 (re-acquire a moved patient; background posters, TVs, mirrors and people never delivered when apart; fresh readiness before counting after re-acquisition) | 42807af, 2026-12-13_person-reacquisition-criteria.md |
| Background-track contamination BG1–BG16 (background-figure memory keeps its first-seen size; lock ambiguity judged per candidate; one isolated missed frame resumes within 250 ms if the lock is strong and the body size plausible; readiness after any resumption of >= 1 s, quick path included). 36-video live-chain benchmark: affected tracking-layer loss -75 %, longest rejection 25.5 s -> 3.3 s | a226bd5, 2026-12-13_background-contamination-criteria.md; bench/datasets/reports/kynex-camera-baseline-2026-12-13.md |

## 4. Pending physical verification (phone: iQOO Neo 9 over the HTTPS relay)

- **Targeted retest of 42807af:** docs/dev-notes/2026-12-13/plans/PHYSICAL-RETEST-REACQ-2026-12-13.md (person tracking A1–A8)
  plus PHYSICAL-RETEST-VIEWPOINT-2026-12-12.md (V1–V7). The build was served on 13 Dec; the results are not yet analysed.
- Defect E4 still needs a physical check. Batch 2 (the remaining 10 exercises) waits for these retests.
- **Phase 8A milestone:** physical engineering verification of all 25 exercises with independent rep counts (second-phone
  video or an observer). App counts are never ground truth.

## 5. Known limitations (documented, not fixed)

- **Person tracking:**
  - Spatial and body-size continuity only; no identity recognition.
  - A similar-sized person alone in view after a loss is re-acquired after 1 s (readiness required before counting).
  - **Same-sized substitution (a226bd5, QA-disclosed):** a person of the same image and body size stepping into the
    patient's exact spot within one missed frame (<= 250 ms) is delivered at once, without readiness: position and
    size cannot tell two such people apart. A differently-sized person triggers readiness. Not identity recognition.
  - Strictly alternating misses (P M P M) now deliver every other frame (the base delivered none).
  - A source overlapping the patient withholds 23–49 % of frames (simulated).
  - A person-like source in view from the start blocks the first lock.
  - A background figure unseen for 2 s is forgotten.
  - The 0.75–1.33x body-size range is provisional, from one person within sessions.
- **Viewpoint:** a rep can still count when its top passes during an unseen gap under 1 s (it is under-measured, not
  invented). VP8 tests only the debounce (backlog BL-10).
- **Calf raise:** no accepted architecture. Baseline attempts 1 and 2 and the option-B Stage 1 were all rejected. The
  12 Dec retest failure was the person-tracking defect, now fixed in code but not yet physically verified.
- **Pose model:** feet and ankles are unreliable side-on and at the frame edge (presence < 0.5 near the bottom). Neck
  exercises with the full-body model are poor; the face tracker was worse (yaw jumps up to 31°).
- **Performance:** about 11–14 poses/s on the phone; main-thread inference about 52–58 ms p50. Worker inference stays
  off until W4–W6 pass.
- **Shared library risks** (source-code audit, not failure rates):
  docs/dev-notes/2026-12-13/reviews/exercise-library-audit-2026-12-12.md and the backlog BL-1 to BL-10.
- **Internet dataset:** 67 Wikimedia/Internet Archive videos, no rep labels, robustness only. No RGB exercise dataset is
  cleared for commercial use. UI-PRMD (public domain, skeleton only) has a joint mapping.

## 6. Rejected or unaccepted work (preserved, never active)

On Illuminidli under `archive/camera-research/*`:
- the 175-commit multi-model pipeline;
- calf baselines 1 (bfeba83) and 2 (c905544);
- calf option B Stage 1 and trials R2/R3, including the rejected reference-free detector;
- calf measurement;
- lunge recovery 1 and 2;
- the perf day-1 switches;
- the calf phone test.

Older fork history (M1/M2 landmark reliability, the old movement-build line, the individual camera fix branches
already contained in the integration, the pose-subject-guard and multimodel-v2 branches, fork main) is under
`archive/fork-history/*`. None of it is to be merged without fresh evidence.

## 7. Commands (Windows, Git Bash; low-memory PC: run sequentially)

```sh
export TEMP=D:/dev/tmp TMP=D:/dev/tmp            # keep temp files off the full C: drive
npx -y pnpm@10.20.0 install
npx -y pnpm@10.20.0 -r --workspace-concurrency=1 run typecheck
cd lib/motion && node --test "test/**/*.test.ts"               # original engine (41)
cd lib/motion-experimental && node --test "test/**/*.test.ts"  # experimental engine (897)
cd artifacts/web && node --test "src/**/*.test.ts"             # web (301 pass, 3 todo)
npx -y pnpm@10.20.0 --filter ./artifacts/api-server test       # API
npx -y pnpm@10.20.0 --filter ./artifacts/web run build         # web build + check-dist
# 288 cross-exercise replays (must be identical unless a change is intended):
npx tsx docs/dev-notes/2026-12-13/scripts/analysis/ident2.mts <path>/lib/motion-experimental out.json   # compare base vs change
# Run for the phone (built web; DEMO_PASSWORD from a local file, never committed):
KYNEX_SERVE_BUILT_WEB=1 PORT=3000 DEMO_PASSWORD=... npx tsx artifacts/api-server/src/index.ts
node <relay>/proxy.mjs   # local HTTPS relay :3443 -> :3000 with a local CA (not in git)
```

Test patients sign in by mobile code; see the seed data and AGENTS.md. ident2.mts reads a local phone fixture that is not
in git: replace it with your own recording if you don't have it.

## 8. Local machine layout (NOT in git; private)

| Path | Contents |
|---|---|
| D:/dev/kynex | main clone (remotes: origin = fork, upstream = Illuminidli, push disabled) |
| D:/dev/kynex-wt/* | worktrees (integrated, reacq, view, presc, calf-b, …) |
| D:/dev/kynex-fixtures/* | private phone recordings and diagnostics (with SHA256SUMS.txt) |
| D:/dev/kynex-datasets | dataset pipeline, downloaded licensed videos (raw/), landmark cache (cache/); the code is copied to docs/dev-notes |
| D:/dev/reviews, D:/dev/*.md | analysis reports and plans (copied to docs/dev-notes) |
| D:/dev/archive | git bundles of all refs (kynex-all-refs-2026-12-12.bundle, kynex-all-refs-2026-12-13.bundle) |
| D:/dev/phone-https, D:/dev/phone-diag | HTTPS relay with a local CA (keys private) and phone diagnostics tools |

## 9. docs/dev-notes/2026-12-13 (sanitised copies)

- `reviews/`: calf architecture review, exercise-library audit and backlog, physical baseline, retest root cause,
  viewpoint audit.
- `plans/`: the 12 Dec handover and decision, the physical test protocol, retest plans, the 11 Dec test log.
- `datasets/`: README, recording protocol, registry (licences), manifest (sources and attribution), pipeline tools,
  UI-PRMD mapping and converter, benchmark and false-positive reports.
- `scripts/`: analysis scripts (replays, retest audit, body-size sensitivity, viewpoint), QA repros for person tracking,
  phone diagnostics tools.

Excluded: recordings, landmark caches, downloaded videos and thumbnails, email drafts, certificates and keys, password
files, raw calf trial outputs. The scripts reference local D:/ paths: adjust them before use.

## 10. How to resume

1. Clone the fork and check out `dev/kynex-integrated`, or check out `dev/kynex-camera-integrated` in Illuminidli.
2. Install, typecheck, run the suites (section 7). Expect 41 / 897 / 301 passing.
3. Fetch upstream `main` and review the 7 newer commits before starting a milestone (docs/UPSTREAM-SYNC.md).
4. Working rules (owner):
   - Freeze acceptance criteria before code.
   - One isolated branch per change.
   - Independent QA before integration.
   - Run the 288-replay check for any engine change.
   - Keep the original engine untouched and experimental behaviour test-account only.
   - Never treat pose output as ground truth.
   - No clinical or superiority claims.
5. Since 13 Dec, the owner supplies each task's goal, research, solution and acceptance criteria. Do not start new
   workstreams on your own.

## 11. Next priorities (owner's order; each waits for assignment)

1. Off-main-thread inference and camera responsiveness (next assigned workstream; briefing to come from the owner).
2. Analyse the 42807af physical retest (person tracking A1–A8, viewpoint V1–V7) against independent counts.
3. ~~Extend offline benchmarking to include the live person-tracking layer~~ done (bench/datasets/tools/benchmark/live-chain.mts).
4. Re-evaluate off-main-thread (worker) inference against the frozen W4–W6 criteria. Do not enable it for FPS alone.
5. ~~Evaluate the two disabled 3D guards~~ done on the 36 Multi-View videos: both rejected (jointJumpGuard suppresses genuine squat reps; limbSwapGuard no effect).
6. Measure landmark stability across the 67-video dataset.
7. Investigate the remaining foot and ankle tracking limitations (calf raise, lunge).
8. Then: calf-raise reliability, forward-lunge continuity, neck tracking, Phase 8A for all 25 exercises, batch 2.

**Deferred until the current camera phases and physical verification are complete:**
- SAM models.
- Anatomical Skeleton V2: thin colour-coded connections, small joint markers, torso and pelvis polygons,
  exercise-specific highlighting, optional alignment lines; no scores. It must keep the observed / derived / estimated /
  unreliable distinction (backlog file).
- New pose models.
- Face-assisted counting.
- Upstream's camera-screen restyle.
