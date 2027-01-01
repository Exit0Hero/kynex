# Recovering missed movements: eight workstreams (2 Jan 2027)

Not a sprint. Production, patient use (NO-GO), clinical limits, safety gates and the engine are unchanged. Most important first.
**Claude's time** is writing and test runs on this laptop, estimated from today's work. **People's time** decides the calendar.

| # | Workstream | Expected benefit | Claude's time | People's time | Needs first | Accepted when |
|---|---|---|---|---|---|---|
| 1 | **Start and angle rules** | Up to 8 of the 23 missed movements; the other 9 we looked at should stay refused | A: under 1 hour after approval. B: 1-2 hours | Phone test 1 hour; 5 new users for A | Mock-up approval (A), new recordings (B), engine freeze lifted | Limits in `bench/results/2027-01-02-start-and-view/RESULT.md` |
| 2 | **Recordings by a new participant** | Makes 1, 5 and 6 possible. No public source replaces it | Minutes to check in | About 75 minutes filming, plus counting | Consent wording, a volunteer and a helper | `docs/validation/DEVELOPMENT-RECORDING-GUIDE.md`, last line |
| 3 | **Human counts of the 45** | The first trustworthy accuracy figure | Minutes | 2 people x 90 minutes, and a third for differences | Physiotherapist's exercise card | `docs/validation/HUMAN-VALIDATION-STATUS.md` |
| 4 | **Public sources** | Extra angles and set starts. Helps, does not replace 2 | 1 hour | Owner's decision | Permission to ask REHAB26's owners; permission to download small samples | Each clip has a named purpose, a usable licence and a person's count |
| 5 | **Example matching** | Tells the prescribed exercise from other movement, so that fewer start rules may be needed later. Size of gain unknown | 2-3 hours | Lawyer; 3 or more new people | 3, 2 and a patent answer | `docs/reviews/2027-01-02-example-matching-plan.md` |
| 6 | **PoseTrackerNet and Kemtai** | An outside yardstick. No evidence yet that either recovers missed movements | 1-2 hours each | Owner's messages and contracts | Written permission, 2 | `docs/validation/EXTERNAL-PRODUCT-COMPARISON.md` |
| 7 | **Android 30 pictures a second** (one experiment) | Possibly smoother, faster tracking. **Would not recover the 8** | Done; minutes to score | About 60 minutes with the phone and a helper | Owner installs the test app | `bench/results/2027-01-02-android-30fps/CRITERIA.md` |
| 8 | **Porcelain skeleton** | Clearer picture for the patient. No effect on counting | Done; minutes to score | 10 minutes per phone | Phone on the same Wi-Fi; an older second phone | `docs/design/skeleton-porcelain/PHONE-TEST.md`, then the owner's approval of the look |

## State today
| # | Done | Not done |
|---|---|---|
| 1 | All 17 explained, causes measured, limits fixed | Nothing recovered yet |
| 2 | Guide and count sheet | No recording |
| 3 | Tool, pack and locks ready | No person has counted |
| 4 | Sources found and judged (`docs/reviews/2027-01-02-targeted-sources.md`) | Nothing downloaded, nobody contacted |
| 5 | Plan and limits; patent list for the lawyer (kept outside the repository) | Not built, on purpose |
| 6 | Documents read, rules fixed | No sign-up, no test, no recommendation |
| 7 | Test app written and built, without internet permission; scoring tested on made-up data | **Not run on a phone** |
| 8 | Phone page, comparison pictures, laptop rehearsal | **Not run on a phone**; not in the app |

## Order
2 and 3 first: they unlock the rest. Then 1A with mock-ups, and 1B. 7 and 8 fit into one phone session. 5 and 6 wait for outside answers.
