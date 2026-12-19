# Independent QA, 19 Dec 2026: Defect A attempt 3 and PR #60

Reviewer: Claude (not the implementer of either). Base `main` `513a198`. Evidence tiers as in `CAMERA_ROADMAP.md`.
Run on Linux, Node 22.23.5, pnpm 10.20.0, sequentially.

## 1. Defect A attempt 3 (`3e50103`, in `main` since the 12 Dec consolidation)

The roadmap still lists A3-10 (replays/recordings) and A3-Q (full check, independent QA) as pending.

| # | Result | Evidence |
|---|---|---|
| A3-0..A3-9, A3-12..A3-14, A3-C | `sprint-a3.test.ts` 520/520 on `main` | SIMULATED |
| A3-10 (tests) | `sprint-e4` 10/10, `sprint-a` 8/8, `movement` 21/21, `tracker` 28/28; whole experimental suite 1107/1107 | SIMULATED |
| A3-11 | every engine test unchanged and passing (as above) | SIMULATED |
| A3-10 (replays) | engine at `3e50103^` vs `3e50103` on the 4 committed development clips x 25 exercises x 2 modes: identical 200/200 (no behaviour change on clips without a tracking gap) | RECORDED VIDEO (public development clips, no ground truth) |
| A3-Q full check | `pnpm typecheck`, all package tests, web build (vite + check-dist), `bench:typecheck`, `bench:test` 7/7: pass | tests |
| A3-R, E4-1/E4-2, E4-3 | **not run**: they need the owner's private phone recordings (`D:/dev/kynex-fixtures`, not in git) | - |

Verdict: every criterion that can be checked without the private recordings passes. Acceptance still needs the A3-R and
E4 replays on the owner's machine and the physical retest (CAMERA_ROADMAP PV-3).

## 2. PR #60 "Camera reconciliation" (draft, head `289ef6d`, 8 commits)

| Gate / item | Result | Evidence |
|---|---|---|
| G1 typecheck | pass | tests |
| G2 tests | lib/motion 41/41, lib/motion-experimental 1119/1119 (+12), web 446 pass + 12 skipped of 458 (+6), api-server 220/220; no existing test changed | SIMULATED |
| G3 build | `vite build` + `check-dist` clean; model download blocked in this sandbox (as the PR records) | tests |
| G4 bench | typecheck pass, 7/7 | tests |
| G5 | `git diff origin/main -- lib/motion` empty | SOURCE |
| G7 identity | PR engine vs `main` engine and vs `identity-baseline-513a198.json`: 200/200 identical; R2 tool runs in about 1 s | RECORDED VIDEO (public clips) |
| R4 side choice | SOURCE review: only `unilateral` + `view: "side"` + no prescribed side; re-chooses only before the first rep/hold, with the existing SIDE_MARGIN/SIDE_SWITCH_MS hysteresis; locks once a rep or hold is under way. No new constant. | SOURCE |
| R5 Try it engine gate | SOURCE review: fails closed (no engine yet: start disabled; experimental without the exercise: original path); real patients and staff keep the original tracker, coach and camera path | SOURCE |
| GitHub Checks | passed on the PR (first run of the workflow on this repository) | CI |

Verdict: no defect found; ready for the owner's review. Not verified: PHYSICAL (R4 on a real side-view recording).
