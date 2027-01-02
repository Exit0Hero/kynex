# The 17 missed movements, one by one (2 Jan 2027)

**Evidence:** RECORDED VIDEO (clean readings, frozen engine, stills looked at by Claude). Tools: `bench/camera/start-view-margins.ts`, `start-cost.ts`. Nothing was changed or tuned.
**These four recordings are in the locked 45. No fix may be tuned or judged on them.**

## Answer
**8 of the 17 are real losses worth recovering. In the other 9 the engine was right to refuse, or the recording is not a fair test.**
This corrects the audit of this morning, which treated all 17 as losses.

| Recording | Missed | Rule | What is in the picture | Refusal justified? |
|---|---|---|---|---|
| squat-12 | 3 | Feet too low | Ankles at 0.912-0.926 of the height (limit 0.90), toes at 0.950-0.966. Feet fully visible throughout | **No. Recover** |
| squat-13 | 5 | Feet too low | Ankles 0.923-0.931, toes 0.980-0.988: visible, but almost at the edge | **No for this clip**, yet the margin is tiny. Recover if it can be proved safe |
| calf-raises-11 | 6 | Side view needed | Man seen from behind on a step, bent forward, pulling a bar. Turned 23-39 degrees, 35 needed | **Yes.** No clear heel movement in zoomed stills; ankle-to-toe height changes by 5 % of a shin length, arms by 62 %. The six may be arm movements |
| shoulder-flexion-1 | 3 | Side view needed | An edited teaching video: the camera cuts to another angle during every repetition | **Yes.** No patient camera does this |

The label of calf-raises-11 is doubtful. It was **not** changed, and the two counters must **not** be told: their count decides.

## The two rules
| | Feet too low | Side view needed |
|---|---|---|
| Exact rule | Before the first start, both ankles must be at or above 90 % of the picture height for 1 second (`framing.ts` `START_FOOT_ROOM`; `tracker.ts` `stepPlacement`) | A side exercise is refused below 35 degrees of turn for 0.7 s, and returns after 0.35 s (`tracker.ts` `SIDE_MIN_TURN`) |
| Why it exists | On the phone, ankle readings were unsure in 0.1-0.6 % of pictures at 0.85-0.95 of the height, 4.2 % at 0.95-0.98 and **79 % beyond 0.98**. Feet also sink 0.02-0.04 during a set | Facing the camera, the movement goes towards the lens and its angle becomes meaningless |
| Weak point | It uses height in the picture, not whether the foot is really visible | The turn reading drops as the arms rise (38 to 28 degrees in shoulder-flexion-1). There is no idea of "from behind" |

## Does it happen to real phone users?
Rarely in the owner's own saved sessions: **18 of 18 sets started**, usually within 7 s (longest 15 s). Of 1,052 s, "feet too low" took 5 s and "wrong angle" 9 s.
Two movements fell in refused time. One experienced person who knows the app: this does not tell us about a new patient.

## How to recover the 8 safely
**Already closed, not reopened:** moving the line to 0.95, the narrower ankle rule and the toe check. Each recovered these 8. The narrower rule started with feet outside the
picture on the phone; the toe check started 7 of 48 cut-off versions, because the model moves a hidden toe back inside the picture and reports it as sure.
**So the pose points alone cannot prove that a foot is visible.** Any new attempt needs evidence from somewhere else.

| Option | Recovers | Risk | Verdict |
|---|---|---|---|
| **A. Say it better.** Tell the person at once to step back; while refused, show "movement seen, not counted yet" instead of a silent zero. Never adds to the count | All 8 in live use, if the person steps back. None in an old recording | Very low | **First.** Screen change: needs mock-ups and approval |
| **B. Look at the foot itself.** A small separate check of the picture around the foot: whole foot, or cut off? Independent of the pose points, so new evidence | Up to 8 | Medium: could start with cut-off feet | **Second**, once new recordings exist |
| C. Count first, confirm later when the feet come above the line | **0 of these 8:** their ankles never rise above it | Low | Not for this problem. May help a first movement made too early |
| D. Steadier turn reading: average over time, with an "unsure" band | 0 of the 8; ordinary arm raises near the limit | Medium | Third. Needs arm raises at known angles |
| E. Open calf raises from behind | Unknown | High: no published evidence found | Only record it for now |

## Limits fixed now, before any attempt
For **B**, on new development recordings with a person's count. At most two attempts.
1. **No** start in any version with a foot cut off: the 48 existing cut versions and at least 20 new filmed ones. One start is a failure.
2. At least 9 of 10 sets with the whole foot visible and ankles between 0.90 and 0.95 start and count exactly.
3. No set that is exact today gets worse; no new count in any recording without the exercise.
4. Adds at most 3 ms per picture on the phone.
5. A phone test passes in both directions (feet visible, feet outside) before it is even proposed for staging.

For **A**: 5 people new to the app, feet deliberately too low. At least 4 correct themselves within 10 s without help, and nothing is counted until they have.

For **D**: at known angles of 0, 20, 40, 60 and 90 degrees, sets at 40 or more are never interrupted, sets at 20 or less are never counted as side views, and nothing exact today gets worse.

**Missing today:** no development recording shows visible feet at 0.91-0.95, a calf raise or an ordinary arm raise. See `docs/validation/DEVELOPMENT-RECORDING-GUIDE.md`.

**Update, 2 Jan 2027:** B was built and measured in `bench/` only. See [the result](../2027-01-02-foot-picture/RESULT.md).
