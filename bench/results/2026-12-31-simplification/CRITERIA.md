# Simplification: rules frozen before any result (31 Dec 2026)

Owner directive, 31 Dec 2026: simplest effective camera, judged on real recordings. Nothing here is switched on in the app.
All recordings below were seen during development, so a pass is a reason for a phone test, never proof for patients.

## Engines compared on identical recorded landmarks
| Name | Steps after MediaPipe |
|---|---|
| Original | original repository today, its own live settings, and again with its "first movement is not counted" rule off |
| Current | person check, bad-frame check, measurement filter (1.2 Hz, beta 0.05), counter with the 0.90 foot-position rule, depth repair |
| Simple | person check, **one light filter (1.2 Hz, beta 12: the values already used for the drawn skeleton)**, counter. No bad-frame check, no depth repair, no foot-position rule: feet must still be **seen** (existing presence test) |

The person check stays in Simple whatever the counts say: it stops another person being counted. That is safety, not accuracy.
Each layer is also removed from Current on its own, and added to Simple on its own, to see what it is worth.

## Recordings
1. 36 clips, counts made by Claude from stills (weak reference). 2. 9 owner recordings, counts given by the owner.
3. Two phone sessions counted by the owner on 26 Dec (20 lunges, 15 calf raises). 4. Other phone sessions: no true count;
only "same as the phone showed" is reported.

## Rules
| # | Rule |
|---|---|
| S1 | Simple counts at least as many clips exactly, with no more total error, than Current, on recordings 1 and on recordings 2 |
| S2 | Simple invents no more movements than Current in total |
| S3 | Phone sessions counted by the owner: Simple is no further from 20 and 15 than Current |
| S4 | Filter delay on the angle: middle value at most 30 ms on the clips and on the phone sessions |
| S5 | Frame-to-frame change while still: at most 1.5 times Current's, on the clips and on the phone sessions |
| L1 | A layer is worth keeping only if taking it out makes S1, S2 or S3 worse, or it is a safety layer |

One light-filter setting, chosen now, no tuning. A second attempt needs a written reason first. Failures are kept.

## Attempt 2 (last), written before running it
Attempt 1 failed S3: the owner's calf raises went from 15 to 0. Two separate causes were found, so they are now judged separately.

**Item A, foot-position rule.** Calf raise takes one standing reference at the start. Without the rule it started 0.7 s earlier,
while the owner was still settling, and every later raise read wrong. Squat and lunge measure a joint angle and take no such reference.
*Change:* the 0.90 rule applies only to exercises that take a standing reference. The others need the feet to be **seen**.
*Pass:* on every recording, no session counts worse than Current; clips error lower than Current; nothing more invented.

**Item B, light filter.** Filter values unchanged (no tuning). One calf raise held 388 of 400 ms at the top is lost, because a hold
timed from whole frames reads up to a frame short (27 Dec finding).
*Change:* light filter plus the existing `holdInterpolation` option.
*Pass:* S1 to S5, and no phone session further from the owner's count, or from the phone's own count where there is none, than Current.

Items A and B together are reported, but each stands or falls alone. No third attempt.
