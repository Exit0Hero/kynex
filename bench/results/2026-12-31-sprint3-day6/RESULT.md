# Sprint 3 Day 6 result: personal baseline and timestamped data

Criteria: `CRITERIA.md` (frozen in 0eb77ee3 before code, unchanged since). Tier: UNIT and SIMULATED. Engine side only:
no database migration, no API change, no screen; no app code calls it, so nothing is on for anyone.

## What was built
- `assessment/baseline-session.ts`: the baseline controller (camera quality, neutral capture, pain before, comfortable
  movements, measurement, record), prescribed limits as a private frozen copy, safety events, stop at any step.
- `assessment/record.ts`: optional `pain` and `limitVersionId` on a record; older records verify unchanged.
- `measurement/series.ts`: measurement series encoder, decoder and recorder. `measurement/timeline.ts`: 19 event kinds.
- `tracker.ts`: one optional read-only hook, `onMeasureSample`; absent = nothing changes.
- Tests: `test/baseline-session.test.ts` (8), `test/series-timeline.test.ts` (6). Bench: `bench/sprint-3/baseline-session.ts`.

## Rules
| Rule | Result | Verdict |
|---|---|---|
| S3-9a no "further", no repetition target | every prompt from one fixed list, none with a banned word or a count; on frames where the tracker itself gives partial cues, none reached the prompts | pass |
| S3-9b limits read-only | changing the caller's object changes nothing; no setter; no exported function writes a limit. See note 1 | pass |
| S3-9c no limit set / limit set | null: 0 events with raises to 160 deg; limit 120: 6 events for 6 raises; squat limit: 4 for 4 | pass |
| S3-9d restricted person makes a baseline (seed 501) | clean set 4 of 4 usable (squat 29.9 deg of 30, arm 50.0 of 50); the 20 runs with disturbances also made one. See notes 2 and 3 | pass |
| S3-9e pain | required before the movements; 0 stored as 0, not answered as null; after stored | pass |
| S3-9f record chain | baseline + weekly verify; changed pain breaks it; Sprint 2 record tests unchanged and passing | pass |
| S3-10a round trip | within 0.05 and 0.5 ms; out-of-range values refused | pass |
| S3-10b missing is not zero | null stays null, 0 stays 0, same positions on a synthetic session | pass |
| S3-10c 19 timeline kinds in time order | all 19. See note 4 | pass |
| S3-10d size | 21,610 bytes per minute (limit 30 KB) | pass |
| S3-10e interpolated flag | refused by encoder and decoder | pass |

## Notes (nothing hidden)
1. The engine's copy of the limits is private, so "frozen" is shown by the outside being unable to change it, not by
   inspecting it. A safety event does carry the one limit number that was passed, as the data document asks.
2. The criteria named seed 501 but no disturbance set. "Clean is judged, the rest reported" was chosen when the script
   was written, before it was run; the verdict is the same either way because all 24 runs passed.
3. With disturbances the arm raise sometimes shows 5 to 7 trials for 4 real raises, and one side read 42.1 deg for a true
   50 (combined set, 15 fps). The likely cause is the still-limb false movement (S3-2b, failed and kept). A baseline
   taken in poor conditions can therefore be off although it is marked usable.
4. S3-10c passed on the third test run. Run 1: the end event was placed before the last mark (controller bug), and the
   test read the timeline before the record was finished (test bug). Run 2: the controller did not mark its own neutral
   capture as "calibration". These were coding faults, not tuning, but that is one run more than two. One test assertion
   (not a criterion) was also narrowed: it assumed the arm raise has unmeasured calibration frames, and it has none.
5. The person's pain answer is recorded only. No pain level stops the session: that would be a clinical threshold (C4).

## Checks
- `pnpm check` exit 0: engine 1355 pass (14 new), web 905, api 488, frozen engine 41; 0 failures. 13 web tests stay
  marked "to do", as before Sprint 3 (upstream's camera screens, awaiting the project head's decision).
- G1 Sprint 1 regression: every row identical. G2 Sprint 2 suites: 25 of 25 identical.
- GitHub CI: not run (no PR for this branch).
