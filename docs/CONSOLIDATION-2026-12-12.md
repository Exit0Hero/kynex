# Branch consolidation into `dev/kynex-integrated` (12 Dec 2026)

`dev/kynex-integrated` is now the single development branch for Kynex. This file records what went into it, what was
left out and why, how conflicts were resolved, and what was verified. Old branches are kept unchanged for history.

## 1. Base and method

- **Base:** `feat/truemotion-mobile-optimization-v7` (Phase 7), head `1f9781e`.
- **Previous `dev/kynex-integrated`:** `5e3caab`. It is an ancestor of both Phase 7 and the camera remediation branch, so
  the new head is a fast-forward of it. No history was rewritten and nothing was force-pushed.
- **Method:**
  - Each branch's commits were compared with the candidate by patch identity (`git cherry`, `git patch-id`). Commits
    already present in another form were not applied again.
  - Each remaining group was judged on its evidence, as listed in section 3.
  - Accepted work was merged or cherry-picked with `-x`, so every picked commit names its original.
  - No conflict was resolved by blanket "ours" or "theirs"; section 4 lists each resolution.

## 2. What the branch contains

| Commit(s) | Content |
|---|---|
| `1f9781e` and ancestors | TrueMotion Phases 1-7 (`feat/truemotion-consolidated`, multimodel v2-v4, movement lab v5, extended anatomy v6, mobile optimization v7), the experimental-engine camera line, Defect A attempt 3, Defect E attempt 4 (integrated at `6a4f8da`, QA PASS E4-1..E4-8), mobile camera foundation, camera conflict resolution, `feat/claude-baseline-simple-camera`, `checkpoint/final-sprint-start` |
| `5e5b7c4` | Merge of `fix/exercise-camera-user-experience` (`8e80e92`): camera remediation FIX-01..FIX-14, the squat and lunge step-room guidance, the range level (migration 0011) and the per-rep classification record |
| `772bdd2`..`ae4ac0a` | Cognitive care AI from `feat/cognitive-care-ai` (11 commits, cherry-picked with `-x`). It runs only when the server has `AI_CARE_ENABLED=1`; with the flag off every `/api/ai` route except `/api/ai/status` is refused. |
| `915d6bb` and this commit | Consolidation documentation: migration renumbering, `AGENTS.md`, this report |

**Original engine:** `lib/motion/` is byte-identical to the original reference engine `3512231`, and identical to Phase 7.

**Experimental engine:** reachable only by test accounts, through Account > Motion engine
(`artifacts/web/src/lib/engine.ts`, `motionEngine()`). Real patients always get the original engine.

## 3. Branch-consolidation matrix

Statuses:
- **In:** contained in the new head.
- **Equivalent:** the same patches are already in the head in another form.
- **Excluded:** kept on its branch and not active in the head.

| Branch (head) | Status | Reason / evidence |
|---|---|---|
| feat/truemotion-mobile-optimization-v7 (`1f9781e`) | In (base) | Owner-designated foundation; verified head |
| feat/truemotion-consolidated, -multimodel-v3/v4, -movement-lab-v5, -extended-anatomy-v6 | In | Ancestors of `1f9781e` |
| feat/truemotion-multimodel-v2 (`cd242fe`) | Equivalent | 0 new patches |
| fix/exercise-camera-user-experience (`8e80e92`) | In (merge `5e5b7c4`) | Camera remediation with its own QA record |
| dev/kynex-integrated (old, `5e3caab`), fix/mobile-camera-foundation (origin `6a4f8da`), fix/camera-conflict-resolution, feat/claude-baseline-simple-camera, checkpoint/final-sprint-start | In | Ancestors |
| dev/defect-e4-integrated, candidate/defect-e4, local fix/mobile-camera-foundation (`1c4e933`) | Equivalent | The E4 fix (`trackedCycle`) is in the head through `6a4f8da`. The only other difference is a roadmap note. |
| dev/defect-a-recovery (`ed34789`) | Equivalent | Defect A attempt 3: 0 new patches |
| feat/cognitive-care-ai (`349988c`) | In (AI commits only) | Feature-flagged and off by default; 204 API tests pass. Its 7 inherited M1 commits are excluded (next row). |
| main, integration/camera-reliability-m1, fix/camera-session-lifecycle, fix/camera-replay-reliability, fix/camera-framing-readiness, fix/landmark-reliability, fix/temporal-landmark-outliers, fix/tracking-gap-safety, fix/tracking-regression, feat/landmark-reliability-m2, feat/pose-subject-guard, feat/camera-performance-diagnostics, dev/movement-build | Excluded | Milestone M1/M2 line built on the original line (`3512231`). Most of it changes `lib/motion/`, the protected original engine; `dev/movement-build` itself records that some of these layers made real-camera tracking worse. The web-side pieces (stream release, inference diagnostics, replay joint filtering, snapshot bounding, pose subject selection) target the old camera code. The head implements those concerns separately in the experimental camera line and Phase 7 profiling, and most of the patches no longer apply. Candidate for later review: `a29337a` (replay omits unreliable joints) still applies cleanly but has no QA record. |
| feat/multi-model-movement-engine (`e66cdd5`, 175 commits since `6a4f8da`) | Excluded | A second, competing multi-model pipeline: RTMPose/RTMW, MoveNet, MediaPipe Heavy, hand and face specialists, regional body inference, a new studio UI, and Codespaces origin handling. It overlaps Phase 7's own multi-model and arbitration work in `pose.ts`, the pose workers and `ExerciseRun.tsx`; it changes `lib/motion/` (subject guard); and its roadmap marks the work as diagnostic or evidence-gated, without independent validation. Merging it would replace or duplicate the Phase 7 pipeline without evidence that it is better. |
| fix/experimental-camera-subject-parity, experiment/anatomical-reference-layer | Excluded | The first commits of the multi-model line (same reasons). Anatomical references are diagnostic only. |
| perf/day1 (origin `7b5cb75`, local `02fd0d3`) | Excluded | Test switches with no phone measurement and no default recommendation (`PERF_DAY1.md`). The light-check switch targets the brightness check that remediation FIX-02 replaced, so it would need redesign, not consolidation. |
| dev/calf-baseline (`a328793`), dev/calf-baseline-2 (`d2e878b`) | Excluded | Rejected calf baseline attempts 1 (`bfeba83`) and 2 (`c905544`) and their evidence |
| dev/calf-measurement, dev/calf-measurement-2, test/calf2b-phone | Excluded | Calf research and evaluation branches; not accepted |
| dev/calf-engine-b (`e81ab7e`) and trial/r2-*, trial/r3-* | Excluded | Calf architecture Stage 1 is not accepted; the reference-free detector (Trial O) was rejected |
| dev/lunge-recovery, dev/lunge-recovery-2 | Excluded | Rejected or unaccepted lunge candidates |
| dev/prescription-integrity (`f99b3e6`) | Excluded | Frozen criteria only (R1-R11); no implementation |

Excluded local-only branches are kept in the local repository, together with an offline Git bundle archive. Personal
recordings and diagnostic evidence stay outside Git.

## 4. Conflict resolutions

1. **bench/** (`README.md`, `run-synthetic.ts`, `src/pipeline.ts`, `src/synthetic.ts`, `tsconfig.json`): both sides added
   these files from the same original. The remediation copy was byte-identical to that original and Phase 7 had extended
   it, so Phase 7's version was kept. This was checked file by file.
2. **`ExerciseRun.tsx` imports:** union of both sides' imports.
3. **`lib/motion-experimental/src/tracker.ts`**, 5 hunks, each keeping both sides:
   - The `RepRecord` fields: Phase 7's `peakMethod` and `causalPeak`, plus remediation FIX-09's classification,
     corroboration and observations.
   - `TrackerOptions`: Phase 7's peak refinement, side continuity and suspect grace, plus the remediation `range`.
   - Side choice: Phase 7's continuous side for bilateral or attributed exercises.
   - Per-frame data: Phase 7's raw series, plus the remediation side votes and observations.
   - Personal best: Phase 7's refined peak (off by default), plus the remediation rejection reason.
   - One doc-comment opener lost in the concatenation was restored.
4. **`FormFix.tsx` deletion:** kept. Remediation removed it deliberately, Phase 7 never changed it, and nothing references it.
5. **Migration collision:** the AI migration `0010_ai_cognitive_care` clashed with the existing `0010_session_exercise_capture`
   and `0011_camera_range_level`.
   - It was renamed to `0012_ai_cognitive_care`, with journal index 12 and timestamp 1797000000000, which is later than
     0011. Drizzle applies migrations by timestamp.
   - No existing migration was edited, and the SQL is unchanged and idempotent.
   - A local development database created on the AI branch already has these tables. Because the SQL is idempotent, the
     migration runs on it as a no-op.
6. **`lib/db/src/index.ts`:** union of both export lists (local-database lock helpers and AI schema enums).
7. **`artifacts/api-server/package.json` test script:** kept `--test-concurrency=1` from the camera line. Both sides aimed
   to reduce memory use, and 1 is the safer setting on low-RAM machines.

## 5. Verification (actual results on the consolidated tree, run one at a time)

| Check | Result |
|---|---|
| `pnpm install --frozen-lockfile` | Pass (lockfile up to date) |
| Typecheck, all 7 packages | Pass |
| `lib/motion` tests (original engine) | 40 / 40 pass |
| `lib/motion-experimental` tests (including camera, lifecycle, sprint and calf rows of the integrated engine) | 880 / 880 pass |
| `api-server` tests (including AI flag-on and flag-off suites) | 204 / 204 pass |
| `web` tests | 254 pass, 0 fail, 3 todo |
| Full build (web, then api-server) | Pass |
| `bench:typecheck`, `bench:test` | Pass; 7 / 7 |
| Replay identity: 25 exercises, 288 combinations, phone recording of 11 Dec, against the frozen reference | 288 / 288 identical |
| Original-engine protection: `git diff 3512231 -- lib/motion` | Empty |
| Migrations on a fresh database | All 13 applied; 6 AI/knowledge tables created |
| Migrations on a database already at 0011, then a re-run | 0012 applied once; the re-run applies nothing |
| Experimental-engine gating | Code check: `motionEngine()` returns the original engine unless the account is a test account. Not a runtime test. |
| Outgoing content | No credentials, keys, recordings or diagnostic logs. Phone numbers in tests are the fixed fake test-account numbers. |

These checks are SIMULATED and RECORDED VIDEO evidence. They are not physical validation and not clinical validation.

## 6. Remaining limitations

- The multi-model branch, the M1/M2 line and perf day 1 are not integrated (see section 3). If any of them is wanted,
  bring it in as a new feature branch from `dev/kynex-integrated`, with its own evidence.
- Calf raise: there is no accepted new calf architecture. The integrated engine's calf behaviour is the pre-existing one,
  with known defects documented in the calf reviews.
- Defect E4 still needs physical confirmation, and lunge recovery remains open.
- Cognitive care AI is evaluated on its own synthetic datasets only. It is off by default and makes no clinical claim.
- The three `todo` web tests are pre-existing placeholders.
- No claim of clinical validation, or of parity with or superiority over any other product, is made.

## 7. Phone testing

1. Check out `dev/kynex-integrated` and run `npx -y pnpm@10.20.0 install`, then
   `npx -y pnpm@10.20.0 run build`.
2. Start the server so that it serves the built web app:
   `KYNEX_SERVE_BUILT_WEB=1 PORT=3000 DEMO_PASSWORD=<10+ characters> npx tsx artifacts/api-server/src/index.ts`.
3. Phone browsers allow the camera only over HTTPS, so reach the server through the local HTTPS relay on the LAN address.
   Install the local test CA on the phone; never commit the CA's private key.
4. Sign in as a test patient (mobile +91 99999 00001, development code 123456).
5. To use the experimental engine, choose it under Account > Motion engine. Real patients always use the original engine.
6. The AI assistant stays off unless the server is started with `AI_CARE_ENABLED=1`, with its provider credentials set
   only in the server environment.

## 8. From now on

All new work branches from `dev/kynex-integrated` and returns to it after verification (`AGENTS.md`). Before merging any
change to the experimental engine, run the 288-replay identity check. Do not merge into `main` or upstream, and do not
deploy to production.
