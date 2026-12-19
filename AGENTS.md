# Working on this fork (Exit0Hero/kynex): two AI agents, one app

Two agents build on the same Kynex app. Keep to your own area, work on feature branches, and integrate into
`dev/kynex-integrated`, the one development build the owner tests on their phone.

**`dev/kynex-integrated` is the single source of truth for all Kynex development (consolidated 12 Dec 2026; see
`docs/CONSOLIDATION-2026-12-12.md`).**

> **Status 19 Dec 2026:** PR #59 (full upstream sync) was merged into `main` (`513a198`), so `main` is now 110 commits
> ahead of `dev/kynex-integrated` (`4ee1422`), which has nothing `main` lacks. Until the owner decides whether to
> fast-forward `dev/kynex-integrated` to `main` or retire it, branch new work from `main` and open PRs into `main`. Every new feature branch starts from the current `dev/kynex-integrated` and returns
to it only after verification (`pnpm check` passing sequentially, plus the 288-replay identity check for engine changes).
Older branches are kept for history only; do not build new work on them. Never force-push this branch.

**Upstream synchronisation (permanent policy).** Upstream = the original repository Illuminidli/kynex (remote `upstream`,
push disabled). Before every substantial new feature, camera development phase or release milestone:
1. Fetch upstream (`git fetch upstream`).
2. Check for new upstream changes (`git log dev/kynex-integrated..upstream/main`, `git cherry dev/kynex-integrated upstream/main`).
3. Review them and integrate the compatible improvements, in an isolated branch or worktree made from `dev/kynex-integrated`.
4. Resolve conflicts without giving up our camera work (TrueMotion, remediation, Defect A/E4, rep sync, diagnostics) and
   without bypassing either AI's safety gates. Never rewrite an applied migration.
5. Run the regression checks sequentially: install, typecheck, all package tests, build, bench, the 288-replay identity check.
6. Fast-forward `dev/kynex-integrated`, push, and continue development from it.
Never merge unreviewed upstream changes automatically. Record every sync, including the latest incorporated upstream
commit, in `docs/UPSTREAM-SYNC.md`.

| Area | Owner | Main places |
|---|---|---|
| Movement intelligence and camera: pose, rep counting, form checks, framing, camera lifecycle | Claude | `lib/motion-experimental/`, `artifacts/web/src/lib/{pose,engine,tilt}.ts`, `artifacts/web/src/components/ExerciseRun.tsx` |
| Cognitive, emotional and behavioural AI, the Robin-equivalent assistant | OpenCode | new modules of your own; coordinate before editing the files above |

Rules for both:
- `lib/motion/` is the original engine and the reference baseline. Do not change it. Engine changes go into
  `lib/motion-experimental/`, one evaluated change per commit. Test accounts choose the engine in Account > Motion engine;
  real patients always get the original.
- Keep existing UI, UX, the exercise library and patient workflows working. `pnpm check` must pass before you push.
- No merges into upstream (Illuminidli/kynex) main; upstream PRs stay in draft. No production deploys.
- Never commit credentials, patient data, restricted videos or APKs.
- Shared files (`App.tsx`, `V2Screens.tsx`, `api-server` routes, the database schema): keep edits small, and note them in the
  commit message so the other agent can merge them.

Run locally: `npx -y pnpm@10.20.0 install`, then `PORT=3000 DEMO_PASSWORD=<any> npx tsx artifacts/api-server/src/index.ts`
(development mode; local database in `.local-db/`). Test patients sign in with mobile +91 99999 00001..3 and code 123456.

## Database migrations (both agents)
- Migrations live in `lib/db/migrations` and are numbered in order. Before adding one, fetch the fork and check the highest
  number on `dev/kynex-integrated` and on open PR branches; take the next free number and name it in your commit message.
- Only backward-compatible changes: new nullable columns or new tables, `ADD COLUMN IF NOT EXISTS`; never drop or rename a
  column another area uses. Log each migration in `docs/DATABASE_SCHEMA.md`.
- Taken: `0010_session_exercise_capture` (Claude, 6 Dec 2026: `session_exercises.capture`, which engine and build produced a result);
  `0011_camera_range_level` (camera remediation); `0012_ai_cognitive_care` (cognitive care AI, renumbered from 0010 during the
  12 Dec consolidation). The next free number is 0013 (upstream had added no migrations at the 12 Dec sync; recheck upstream
  numbering at every sync).
- 19 Dec 2026: `0013_family_links` (Kin, PR #59) is taken. **The next free number is 0014.** Upstream's
  `0011_m6a_family.sql` was not imported (number clash, superseded by 0013); recheck upstream numbering at every sync.
