# PR 67 (mobility baseline): pre-merge audit, 31 Dec 2026

Commit audited: d8ec3ecf, 17 commits on top of `main` 265647f7. **Not merged.** Kept apart from the skeleton redesign: nothing of it is here.

## Verdict
**Ready for the owner's review for test accounts, on two conditions:** PR 68 is merged and deployed first (see "Order"), and the
owner's phone check passes. **NO-GO for real patients**: no phone validation, no clinical validation.

## What was checked
| Area | Finding | Evidence |
|---|---|---|
| Who can use it | Test accounts only. The server refuses everyone else (403), not just the screen | source |
| Whose data | Patients see only their own; staff only patients they look after; role checks on every route; replies are not cached | source |
| Deleting | Results go when the journey is reset and when the account is deleted | source |
| Research neck measurement | `cervicalRom` is off for everyone. The face model runs on the device, only with the switch on; no recognition, no identity use, nothing sent | source |
| Pain during a test | Stops the test and is stored as a symptom report | source |
| Security advisories | Three high ones fixed: `ws` (GHSA-rx28-c24h-x234, GHSA-w7p6-25gg-jppr) and `js-yaml` (GHSA-2xrw-5p2q-h55j). 7 moderate and 2 low remain, all in development tools (esbuild, minimatch, glob), none in the running app | `pnpm audit` |
| Full check on GitHub | Passed, including the high-severity audit | [run 256](https://github.com/Exit0Hero/kynex/actions/runs/52872873911) |
| Together with Sprint 3 | A local trial merge of both passes the full check. Never pushed | `pnpm check`, exit 0 |

## Order: PR 68 first (a real risk, reproduced)
The database tool applies only updates dated later than the last one it applied. Sprint 3's update (0021) is dated **before** the two
here (0022, 0023). Tried on throwaway databases:

| Order | Result |
|---|---|
| PR 67 deployed, then PR 68 | 0021 is skipped without an error. The `session_exercises.measurement` column is missing, so **every session page would fail** |
| PR 68 deployed, then PR 67 | correct |
| Both in one deploy | correct |

If PR 67 must go first, 0021 has to be given a later date on the Sprint 3 branch before that one is merged.

## Conflicts with Sprint 3
Five files, each because both sides added a line in the same place. Keeping both lines is right every time:
`artifacts/web/src/lib/camera-switches.ts`, its test, `camera-test-link.ts`, `lib/db/migrations/meta/_journal.json`,
`lib/motion-experimental/src/index.ts`. GitHub will show them once PR 68 is merged; they are then resolved on this branch and the checks run again.

## Open before merging
1. Owner's phone check of the mobility test (never done on the final version).
2. The pull request has no description and is not marked draft.
3. The mobility angles are engineering estimates. Simulated and laptop evidence only. The neck face model has frozen limits it did not
   pass at first (picture rate, attempt 1) and one movement it may not show (C4); see `docs/cervical/2026-12-31-crom-results.md`.
4. Reference ranges from Technogym material may not be used without a licence.
