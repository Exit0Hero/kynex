# Days 2-3 identity candidates: attempts log

Scorecard frozen first: `IDENTITY-SCORECARD.md`. At most two attempts per candidate. Development data only.

## Candidate A: start-zone anchor (no extra model, nothing stored)

### Attempt 1 (30 Dec 2026): full distance from the start position
- **Settings (frozen before scoring):** limit per exercise = 1.1 x the largest start distance on development clips,
  floor 0.75 torso lengths, 2.25 for exercises without data; suspend beyond the limit; resume after 1 s back within
  0.6 x the limit; start position re-taken after a gap of more than 500 ms.
- **Data-handling error found and corrected:** the study and the first scorecard run read the general clip list
  (`data/map-all.tsv`), which has no held-out marks, instead of the Sprint 1 baseline list. Re-run with the correct
  list: every per-exercise maximum is unchanged except elbow flexion (0.50 → 0.17; both below the 0.75 floor), so the
  limits are identical and no held-out clip set any limit. Both scripts now refuse a list without held-out marks.
- **Result (`bench/results/2026-12-30-sprint2-day2/scorecard-anchor-1.md`):** rows 2-8 pass; **row 1 fails**:
  other-person frames measured 196 → 145 (pass mark 98). The frames left are overlaps and slow crossings close to the
  start position: their full distance overlaps the range of normal squats (squat development maximum 1.51).
- **Verdict: fails. Stays off.**

### Attempt 2 (frozen 30 Dec 2026, before implementation and scoring): sideways distance only
- **Why:** exploratory measurement on development data (no tuning of the scorecard): squats move the torso mostly up
  and down, while people walking past move sideways. Sideways start distance on development squats: maximum 0.64
  torso lengths; 133 of 168 other-person frames lie beyond 1.1 x that; 11 of 2,698 composite patient frames do too.
- **Settings:** identical to attempt 1 except the distance is horizontal only (`|x - start x| / start torso length`,
  aspect-corrected). Limits = 1.1 x the per-exercise maximum of that horizontal distance on development clips, floor
  0.75 torso lengths, unknown exercises 2.0 (1.1 x the largest value over all exercises, 1.81).
  Development maxima: calf raise 1.21, elbow flexion 0.13, forward lunge 1.81, glute bridge 1.62, neck rotation 0.39,
  neck side bend 0.02, shoulder abduction 0.27, shoulder flexion 0.53, squat 0.64.
- **Pass marks:** the frozen scorecard, unchanged.
- **If it fails:** candidate A is closed; no third attempt.
- **Result (`bench/results/2026-12-30-sprint2-day2/scorecard-anchor-2.md`), development data only:**

  | Row | Off | Attempt 2 | Pass mark | |
  |---|---|---|---|---|
  | 1 Other-person frames measured | 196 | **66** | at most 98 | pass |
  | 2 Contaminated reps | 0 | 0 | 0 | pass |
  | 3 False coaching warnings | 0 | 0 | 0 | pass |
  | 4 Real clips: reps discarded; patient frames held | 0 of 71; - | 0 of 71; 0 of 17,587 | at most 2 %; at most 2 % | pass |
  | 5 Reps in composites without a takeover | 25 | 25 | none lost | pass |
  | 6 Coverage, composites | 92.5 % | 91.0 % | drop at most 5 points | pass |
  | 7 Coverage, real clips | 78.5 % | 78.5 % | drop at most 2 points | pass |
  | 8 Counting, development clips | 25 of 28 / 5 / 0 | 25 of 28 / 5 / 0 | no worse | pass |
  | 9 Skeleton stability | - | every output identical on the real clips (anchor never fired) | no worse | pass |
  | 10 Latency | - | laptop 0.07 microseconds per frame | laptop at most 50; phone at most 5 ms | laptop pass; **phone pending** |
  | 11 Switch off | 12 of 12 | 12 of 12 identical | 12 of 12 | pass |

- **Verdict: passes every development row. Not yet validated.** Rows 4 and 7 are partly guaranteed by construction
  (the limits come from the same development clips), so they say little until the locked data is run. Still needed:
  (1) the 8 locked held-out clips, run once on Day 7; (2) real two-person recordings, take 2 (locked); (3) phone
  latency. Built as switch `identityAnchor` (off for patients and test accounts; test link `?camia=1` only).
- **Known limits:** it cannot catch a person who takes over without moving sideways (the "larger" scenario: 4 frames
  at distance 0) or a substitution on the spot; whole-rep commitment remains the protection there. Exercises that
  move sideways a lot (lunges, glute bridge) have wide limits and therefore little protection.
- **Second data-handling slip (disclosed):** the scorecard ran the real-clip bench on the whole Sprint 1 list and
  dropped the held-out clips only when scoring; the row 9 check then compared all 65 clips, held-out included (an
  equality check only; nothing was tuned). So it is already known that the anchor never fires on the 8 held-out clips
  and leaves their counts at the baseline (3 of 8). The Day 7 held-out run for candidate A will therefore show nothing
  new about counting; its real test is the locked take-2 two-person recordings. The scorecard now never processes
  held-out clips (a development-only copy of the list) and stops if one appears.
