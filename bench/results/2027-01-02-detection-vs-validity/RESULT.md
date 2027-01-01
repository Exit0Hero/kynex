# Missed or rejected? 2 Jan 2027

Rules: `CRITERIA.md` (written before running). All rows: `tables.md`. Tool: `bench/camera/movement-audit.ts`. Evidence: RECORDED VIDEO, clean readings,
frozen engine. Development data; the downloaded clips were labelled by Claude. **Nothing was changed or tuned. Patient use: NO-GO.**

> **Correction, later on 2 Jan:** looking at the pictures, only 8 of the 17 start and view refusals are real losses (squat-12, squat-13). The other 9 were right to be refused or
> come from unsuitable clips. The numbers below stay as measured. See `bench/results/2027-01-02-start-and-view/RESULT.md`.

## Answer
| Recordings with movements | Movements | Counted | Seen, but rejected | Missed | Clips exact |
|---|---|---|---|---|---|
| 22 downloaded clips | 82 | 59 (72 %) | **0** | **23 (28 %)** | 14 of 22 (64 %) |
| Owner's 5 correct recordings | 35 | 12 (34 %) | **18 (51 %)** | 5 (14 %) | 0 of 5 |
| 2 phone sessions counted by a person | 35 | 35 | 0 | 0 | 2 of 2 |

Two different problems. On the downloaded clips nothing is rejected for range: the engine **does not take part** in the movement. On the
owner's recordings it mostly sees the movement and **says it was not far enough**.

Apart from these: 14 clips with nothing to count: 0 counted, 2 "could not confirm".
Attempts recorded above the true number: 9 on the 22 clips (8 "could not confirm", 1 counted).

## Why the 28 were missed
| Cause | Downloaded | Owner | Recordings |
|---|---|---|---|
| Start refused: ankles just below the 90 % line, feet clearly seen | **8** | - | squat-12, squat-13 |
| Camera angle refused | **9** | - | calf-raises-11 (from behind), shoulder-flexion-1 (view changes) |
| Feet or head really outside the picture | 4 | - | squat-10 |
| First movement made during the start check | 1 | 1 | squat-7, own-ex-2 |
| Start check repeated in mid-set (close-up) | - | 3 | own-ex-7, chin tuck |
| Last movement, recording ends | 1 | 1 | squat-3, own-ex-9 |
| **Total** | **23** | **5** | |

**21 of the 23 come from the rules for when and from where to count, one from timing at the start of that check, one from the end of a clip.
None was lost by the counter in the middle of a set.**

## Were they visible in the body points?
| 23 missed movements | Number |
|---|---|
| The unfiltered points show them plainly (squat-3, 7, 12, 13, shoulder-flexion-1) | **13** |
| The points do not show them (squat-10 cropped, calf-raises-11 from behind) | 10 |

So a better pose model could help with at most 10, and only if the body is in the picture. The other 13 need a different way to decide that an exercise has begun.

**Do not read this as "remove the rules".** The same simple check, with no rules at all, is right on 19 of the 22 clips with movements but on only
3 of the 14 clips without: it finds 34 movements there that nobody should count. It also finds only 8 of the 15 real calf raises on the phone, where the
engine finds all 15. It sees the whole clip at once and was made after Claude had read these clips, so 19 of 22 is **not** a live accuracy figure.

## The 18 rejected
17 arm raises (own-ex-4 and 6) and 1 chin tuck. The arms reached 52-76 % of the target and the rule asks for 85 %. The owner's deliberately wrong arm raises
reached the same height, so a lower limit would count both. This is a physiotherapist's decision, not an engine fault to tune.

In the four wrong versions the engine counted 8 of 25 movements as complete.

## What follows
1. The biggest loss is the **start and view rules**, not filtering, the model or the counter's middle.
2. The missing ability is **"is this person doing the prescribed exercise now?"**, separate from "was it far enough?" and "is the picture good enough to measure?".
   Today one rule answers all three and its refusal looks like a zero. Research: `docs/reviews/2027-01-02-movement-recognition-approaches.md`.
3. Nothing changes now. The engine stays frozen until two people have counted the clips.

## Reporting rule from today
Every report gives, in this order and never added together: clips **with** movements (exact clips, then counted, rejected, missed), clips **without**
movements (false counts), the owner's recordings, and phone sessions. "28 of 36" is no longer a headline: 14 of those 28 have nothing to count.
