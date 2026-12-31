# Simplification: result (31 Dec 2026)

> **Correction, same day:** 13 of the "36 clips" contain nothing to count and all were right, which flatters the totals. On the 22 clips with movements: 14 exact today, 16 with the
> foot rule. Separate scorecards: `bench/results/2026-12-31-scorecards/RESULT.md`.

Rules were frozen first (`CRITERIA.md`). Full tables: `attempt1.md`, `attempt2.md`. Reproduce: `bench/camera/simplify.ts`.
Tier: RECORDED VIDEO and recorded phone sessions, all seen before. **Nothing was changed in the app.**

## Three engines, same recordings
| Engine | 36 clips exact | Missed | Invented | Owner's lunges / calf raises (true 20 / 15) |
|---|---|---|---|---|
| Original, live settings | 14 | 68 | 0 | 19 / 11 |
| Original, first-movement rule off | 27 | 33 | 1 | 20 / 15 |
| Current | 28 | 23 | 1 | 20 / 15 |
| Simple, attempt 1 | 29 | 17 | 0 | 20 / **0** |
| **Current, narrower foot rule (attempt 2A)** | **30** | **15** | 1 | 20 / 15 |
| Current, light filter + hold timing (attempt 2B) | 27 | 25 | 0 | 20 / 15 |

The clip counts are Claude's, from stills. On eight owner phone squat sets of 24 Dec the original engine counted 0 to 10 where
the phone had shown 10 each time; ours gives 10 or 11.

## The three refused squat clips
| Clip | Movements | Why it was refused | Right to refuse? |
|---|---|---|---|
| squat-12 | 3 | ankles at 91-92 % of picture height; limit 90 %. Model is over 99 % sure it sees the feet | **No** |
| squat-13 | 5 | ankles at 91-93 %; feet seen at 98 % or better | **No** |
| squat-10 | 4 | moving close-up; head and feet repeatedly out of the picture | **Yes** |

So 8 of the 12 are our fault, from one rule. With it lifted, both clips count exactly.

**Why the rule exists (12 Dec, owner-approved):** a phone lost the feet near the bottom edge. New look at our phone sessions:
feet unseen in about 3-4 % of readings at 0.90-0.94, 12 % at 0.94-0.96, 27 % at 0.98, 70 % at 1.00. The risk is real, but low where these two people stood.

**Why it must not simply be removed:** the owner's 15 calf raises became 0. Calf raise measures from one standing reference
taken at the start; without the rule it was taken 0.7 s earlier, while the owner was still settling. That reference is
fragile. The rule only hides it.

## Verdicts
| Item | Verdict |
|---|---|
| A. Foot rule only for exercises with a standing reference; others need feet seen | attempt 1 failed, **attempt 2 passed**: 8 more movements, nothing worse on any recording. Needs owner approval, then a phone test |
| B. One light filter for counting | **failed twice, closed.** Delay fell from 100 to 15-20 ms, flicker stayed within the limit (0.08 on clips; phone 0.42 to 0.58 deg), but it loses one clip squat, and one squat and one calf raise on the phone; one lunge clip goes from one too many to one too few |

What B showed: delay and counting are separate problems. The slow filter also bridges short model errors that the counter's
timing rules cannot. Any angle that is **shown or spoken live** can use the light filter; the count keeps the slow one.
Today no live angle is shown to patients, so there is nothing to switch on now.

## What each live layer is worth
| Layer | Taking it out | Keep? |
|---|---|---|
| Person check | no clip changes; one phone calf session drops from 6 to 2 | yes, safety |
| Measurement filter | movements lost (item B) | yes |
| Depth repair | no count changes; it corrects the recorded depth | yes, until depth is checked against a goniometer |
| Bad-frame check | **no count changes on any recording** | first candidate for removal (47 lines); look at two-person and occlusion tests first |

## Owner's own recordings: a correction
The 31 Dec review looked only at the 36 clips. On the nine clips the owner counted, ours gets 2 exact and misses 23 of 35.
17 of those are arm raises that the engine **sees** but marks "partial": arms reached about 95-120 deg and our rule wants about
85 % of 150 or so. The original repository counts from half the range (its project head's rule of 18 Dec), so it counts all
17, and also 12 raises in a clip the owner marked as done wrongly. Which is right is a physiotherapist's decision. Not changed.

## The five questions
| | A. Narrower foot rule | B. Light filter for counting |
|---|---|---|
| Improves real accuracy? | yes on recordings; not yet live | no |
| Reduces complexity? | no; one condition more, no new layer | yes |
| Improves responsiveness? | starts sooner when feet are low | yes |
| Any regression? | none found | yes, at least three movements |
| Keeps patients safe? | feet must still be seen; the set still pauses if they leave | not proven |
| **Enable?** | **not yet: owner approval and phone test first** | **no** |
