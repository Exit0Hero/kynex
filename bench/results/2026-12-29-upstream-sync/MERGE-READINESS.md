# PR #60: final merge-readiness report (30 Dec 2026)

Head checked: `25ba546` (camera sprint + upstream merge + sign-up fix + regression record + executive summary).
Summary of results: `EXECUTIVE-SUMMARY.md`. PR #60 is **not merged**; merging into main needs the project head's approval.

## Checks
| # | Check | Result | How it was checked |
|---|---|---|---|
| 0 | GitHub CI | **passed** on `9b47281` and on the head `25ba546` (Actions runs 52597583069, 52597948013) | GitHub checks API |
| 1 | Movement Lab hidden from patients, blocked for them | **yes**: the link (`V2Screens.tsx`) and the `/lab` route (`App.tsx`) exist only for test accounts; a patient opening `/lab` gets no page. The Lab has **no server address**: recordings stay on the device (IndexedDB), and it only downloads the public model files | source read |
| 2 | Patients cannot turn on experimental camera features by URL | **yes**: `?cam…` links are refused unless the server says test account (`App.tsx:153`, `camera-test-link.ts`); switches already stored on a device are ignored for patients (`engine.ts:75`); diagnostics are off for anyone but a test account (`camera-diag.ts bindDiagnostics`). Tests: `patient-isolation.test.ts` | source + unit tests |
| 3 | The 11 unvalidated camera exercises stay inactive | **yes**: `lib/motion` differs from the sprint only in the Hindi word fix; 15 exercises still tap-counted (upstream: 4) | source diff + count |
| 4 | Test exceptions | web: **13 pending** (12 upstream camera screens, 1 upstream first-rep test, documented in `docs/camera-evidence/2026-12-29_upstream-camera-overlap.md`) and **12 skipped** (private phone files not on this machine). Two more skips, neither hiding a failure: engine "corner stretch time adds up" (since 20 Dec, owner decision: a hold ends at a break) and server "how long it takes" (upstream's load measurement, runs only with `KYNEX_MEASURE`). Nothing else pending or skipped; 0 failures | full `pnpm check` output |
| 5 | Body measures never made up at sign-up | **yes**: height and weight are a number the patient set or "unknown", and Next waits for both. The ruler's resting position (162 cm / 65 kg) is shown faded as "Not set yet" and never saved. Age comes only from the date of birth; spoken values are the patient's own words. Tests: `api-server/test/body-measures.test.ts`, `web/src/lib/body-measures.test.ts` | source + tests |
| 6 | Latest app on the laptop for phone and PC | running from `25ba546` (built app); local database copied first to `kynex-lab/db-backups/` (outside the repository) | started and answered |
| 7 | Frozen camera regression | identical to da03898 in every test (see `README.md`) | rerun on `7dca0e1` (camera code unchanged since) |
| 8 | Security | no secrets, private data or open-testing sign-in; test code only for listed demo numbers; "Hey Kynex" opt-in | repository search |

## Authorship
Commits up to `25ba546` are authored "Claude" (as through the sprint); they are not rewritten, because no history is changed.
From this report on, commits are authored by Exit0Hero (GitHub private address), with Claude as co-author.

## Project head's decisions (30 Dec 2026)
- The 22 excluded upstream camera changes stay out of this release; Sprint 2 evaluates them one by one.
- Sample centre times: test accounts only (done: made-up taken times now reach test accounts only; bookings stay marked
  `test`; `api-server/test/centre-sample-times.test.ts`).
- Voice pause stays 1 second, subject to product testing. All safety questions stay on.
- The two unused Hindi clips were removed after confirming nothing refers to them (`voice/hi/coach.perfect_ten.mp3`,
  `voice/hi/fork.coach.exercise_all.mp3`; the English `coach.perfect_ten` clip is still used).
- Movement Lab and diagnostics stay restricted to test accounts; unvalidated exercises and experimental features stay off
  for regular patients.
- The project head reviews the height and weight screen and tests the app. Sprint 2 has not started.
- Remaining risks and test exceptions: `docs/CAMERA_SAFETY_REGISTER.md`, "Status at the release review".

## Still open before merging into main
1. The project head's review of the height and weight screen (D-055) and of the app.
2. The project head's explicit approval to merge.
3. Still open after merging, whatever is decided: H1 (second person), two-person and palm-over-lens phone tests, no
   goniometer check, no physiotherapist review of limits and doses. The whole-rep check and all experimental features stay
   off for regular patients.
