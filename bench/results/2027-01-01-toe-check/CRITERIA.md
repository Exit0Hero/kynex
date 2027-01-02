# Toe check for starting with low feet: rules frozen before any result (1 Jan 2027)

Owner approval, 1 Jan 2027: one final attempt, saved recordings first. If it fails, the 0.90 rule stays and the experiment is closed.
**Written reason for attempt 2:** attempt 1 failed on the phone (run 5). It looked only at the ankles, which the model keeps just inside the edge when the feet are cut off.

## The rule (one version, no tuning)
Only with the test switch on, only for exercises without a standing reference (squat, lunge; calf raise keeps 0.90), only before the first start.
Both toe points must pass **both** tests for the usual 1 second:
1. **The model says it sees them:** presence score at least 0.5. This is the limit already used for every other point (`PRESENCE_MIN`), and it is a separate output from the position.
2. **Their position is inside the picture:** no lower than the bottom edge (1.00), without the usual 5 % allowance.
All existing start tests still apply. No new layer, model or filter: two more comparisons inside the existing start test.

Known before freezing: run 2 toes at 98-100 %, presence 0.71-0.94; run 5 toes at 103-108 %, presence 0.05-0.76; run 7 toes at 100-104 %, presence 0.24-0.86. So today's phone runs are development data.

## What is truly visible comes from the picture, not from the model
**A. Cut videos.** 3 s standing stretches chosen by `bench/camera/foot-crops/select.mjs` (18 found). Left out after looking, before any result: a person on a step (calf-raises-11),
a foot hidden at the side (glute-bridges-11), two people (squat-2), three computer animations (shoulder-abduction-4, 5, 6). **12 stay**: 7 downloaded, 5 of the owner's.
The lowest visible point of the feet was read by eye from the picture, in % of height: bicep-curls-9 87.6, neck-lateral-flexion-1 95.4, shoulder-abduction-3 86.7, shoulder-flexion-1 90.2,
shoulder-flexion-2 94.0, shoulder-flexion-4 96.0, squat-5 82.1, own-ex-2 81.5, own-ex-3 81.6, own-ex-4 82.8, own-ex-5 84.5, own-ex-6 84.5.
The real video is cut at a new bottom edge and the model runs again on the cut picture (played forward then backward, 6 s, 15 pictures a second):
- **Visible:** 3 % and 1 % of the height below the lowest point.
- **Cut:** a quarter of the foot gone, half the foot gone, at the ankle, and a third of the way up the shin (foot = ankle to lowest point).
A recording counts only if the same test without the toe check starts on the 3 % version; others are listed as not usable.

**B. Today's phone video (run 1 repeat).** Feet labelled by eye from the screen recording, in 4 s pieces, each starting fresh. Recording time = video time + 28.2 s (matched on three colour changes, within 0.2 s).
Whole foot visible: video 25-37 s and 81.5-89.5 s (5 pieces). Toes cut: 57.5-73.5 s and 96.5-128.5 s (12 pieces).

**C. Today's run 2** (feet low, toes visible) and **run 5** (feet outside), no video; described by the owner's instructions.

## Pass limits: all must hold
| # | Limit |
|---|---|
| T1 | Accept visible feet: at least 85 % of usable visible versions in A start, with at least 8 usable recordings; all 5 visible pieces in B start; run 2 starts before its first squat |
| T2 | Reject cut feet: **none** of the cut versions in A starts; none of the 12 cut pieces in B; run 5 never starts |
| T3 | Existing performance: on every downloaded clip, owner recording and saved phone session the count is no further from the truth than today's rule (or from the phone's own count where there is no truth); nothing more invented; the two sessions counted by a person stay at 20 and 15 |
| T4 | Worth having: total clip error is lower than with today's rule |
| T5 | No delay: with feet well inside the picture (today's run 6 and the earlier phone sessions) the start is not later than with today's rule; added work under 0.05 ms a picture |
| T6 | Safety: `check` passes with no existing test changed; the candidate never starts where attempt 1 did not; calf raise unchanged |

Also reported, not judged: each of the two tests on its own, and run 7.
One run. No change to the rule after seeing results. A pass leads only to another phone test, never to patients.
