# Missed or rejected? Rules fixed before running, 2 Jan 2027

A diagnosis, not a pass/fail gate. The engine is frozen and nothing is tuned on it. All recordings are development data already seen.
**Known beforehand:** counts per clip (scorecards, 31 Dec). **Not known:** what stopped each missed movement, and whether the raw body points showed it.

**Sets, never added together:** A, 22 downloaded clips with movements (glute-bridges-2 has none and moves to the no-movement table). B, 14 clips
without a movement to count. C, the owner's 5 correct recordings. C-wrong, the owner's 4 deliberately wrong ones. D, 2 phone sessions with a person's count.

## Where each movement ended up
| Class | Meaning |
|---|---|
| **Counted** | engine says full repetition |
| **Seen, rejected** | engine recorded it as partial (range or hold) or "could not confirm" |
| **Missed** | no record as an attempt. Split: never started, started but paused, dropped, too small, or nothing logged |

Labels give counts, not times, so classes are worked out per clip: counted = min(true, full); rejected = min(true, attempts) - counted; missed = the rest.
An attempt above the true number is "extra", never used to hide a miss.
Cause of a miss: the engine's own event log for that clip (start refusal and its reason, view, visibility, discarded).

## Was it visible in the raw points?
A deliberately simple second look at the unfiltered points, with no start rule, no view rule and no range target:
- **Signal:** squat and lunge: hip height above the ankles. Calf raise: ankle above the toes. Arm raise: higher wrist against its shoulder. Bridge: hip angle.
  Heights are divided by the clip's median shoulder-to-hip length. Points under 0.5 visibility are ignored. Chin tuck has no such simple signal: "not checked".
- **Movement:** the signal passes 60 % of the clip's own 5th-95th percentile range and returns under 40 %, lasting at least 0.4 s; low before and after.
  The range must be at least 0.20 (squat, lunge), 0.04 (calf), 0.50 (arm), 20 degrees (bridge).
- It uses the whole clip at once, so **it is not a live counter and not a candidate**. Its false counts on B are reported too.
- Within 1 of the true count: "the points show it". Otherwise "the points do not show it clearly".
