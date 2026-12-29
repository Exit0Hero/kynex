# PR #60 audit (29 Dec 2026, head d60ad19 before this commit)

Branch `consolidate/camera-reconciliation-2026-12-19` on the fork, unmerged. Merge base with the original repository's
main: b8809e7; the PR has 528 commits; the original's main has moved 133 commits since (a merge will need a sync).

| Check | Result |
|---|---|
| Frozen original engine `lib/motion/` | **no change** in the whole PR |
| Patient camera defaults vs Day 7 freeze (8595f79) | unchanged; only new switch is `wholeRepIdentity`, off for patients, on for test accounts |
| Experimental features default | every candidate built this sprint is off for patients (H13, D-FORM-2, reacquired reference, whole-rep); leg drawing and whole-rep on for test accounts only |
| Worker inference | switch reads on, but the worker starts only with a device opt-in; patients run on the main thread (phone 29 Dec: main-thread, GPU) |
| Secrets | none: passwords found are fixed values in tests and the eval harness (`eval-password-123`, `test-password-123`, `capture-stub`) |
| Private recordings, diagnostics, landmarks | none tracked (`data/`, diagnostics files, local database all outside git) |
| Binary assets added (39 videos, wake-word model) | all 39 also exist in the original repository's main (upstream sync), none ours |
| Personal data | no real emails or phone numbers; only `@kynex.test` and fictional +91 99999 numbers |
| Fork rules (CLAUDE.md) | no open-testing bypass (`open-testing.ts`, `care/starter.ts` absent); "Hey Kynex" opt-in guard test present |
| CI | 212 runs on the branch; current head and every commit since 25 Dec green except 8192dfc (cancelled, superseded) and e7b14a0 (failed, fixed by the next commit); 4 failures on 22 Dec, all fixed by later commits |
| `pnpm check` (29 Dec) | pass: motion 41, experimental 1296, web 664, api 230 |
| Untracked, left alone | `.local-db.lock`, `bench/results/2026-12-25-jitter/counts-np{1,2}.json` |

**Before any merge (owner's decision):** sync with the original's 133 newer commits and re-run `pnpm check`; the PR is
very large (1,787 files, mostly bench results and evidence), so a reviewer may want the evidence folders split out.
