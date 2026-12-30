# PR #65 merge-readiness assessment (30 Dec 2026)

PR #65: `feat/sprint-2-movement-intelligence` into `main` (Exit0Hero/kynex), **draft, not merged; merging needs the
owner's approval.** Measured on the branch head before this architecture commit (0dc7a8ef) against `origin/main`
(341683d2).

## Facts
| Check | Result |
|---|---|
| Position | 19 commits ahead of main, 0 behind (no conflicts; fast-forward possible) |
| Size | 115 files, +4,617 / -25 lines (this commit adds documents only) |
| App code touched | 6 files in `artifacts/web` (+26 / -8 lines): two new switches and their test-link letters (`identityAnchor`, ?camia=1), the anchor wired into `pose.ts` behind that switch, the exercise id passed to the camera; tests updated |
| Engine code | `lib/motion-experimental`: new `assessment/` module (not wired), `identity-anchor.ts` (behind the switch), `limb-swap.ts` anchor check (only in restore mode, switch `limbSwapRestore`, off) |
| Original engine | `lib/motion/` unchanged |
| Server and database | unchanged (no migration, no API change) |
| Bench and documents | 64 result files, 15 Sprint 2 bench scripts, Sprint 2 reports, Sprint 3 and architecture proposals |
| Patient behaviour | unchanged: every new switch is off for patients; Sprint 1 frozen regression 12 of 12 identical on the final tree |
| Tests | `pnpm check` exit 0 (engine 1,320, web 888, server 487, original engine 41; 0 failures) |
| CI | success on 0dc7a8ef |
| Secrets, patient data, videos | none added (private recordings and landmarks stay outside the repository) |

## What merging would and would not mean
- **Would:** put the Sprint 2 engineering record, the off-by-default code and the proposals on `main`; the identity
  anchor test link becomes available to test accounts on any build made from `main`.
- **Would not:** switch anything on for patients, change counting, change the server or database, or close any safety
  risk. D5-1, D6-2 and L-1 stay recorded as failed; H1, H11 and the other open risks stay open.

## Assessment
**Technically ready to merge** (no conflicts, CI green, regressions identical, no patient-facing change). Recommendation:
merge only when the owner is satisfied with the Sprint 2 record, so that Sprint 3 can start from `main` with Sprint 2 as
its baseline; otherwise Sprint 3 can branch from the PR head. Staging (`consolidate/camera-reconciliation-2026-12-19`)
would need its own push and manual deploy after a merge; not part of this assessment.
