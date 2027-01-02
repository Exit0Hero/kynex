# Foot check from the picture: rule and limits fixed 2 Jan 2027, before measuring

**Why this is allowed although two attempts are closed:** those used the model's foot **points**. This uses a different output, the person's **outline**, which shows floor below the shoe.
Seen before fixing: one man (MM-Fit w17) at 11 cut heights. He is left out of the score. Rule: `bench/camera/foot-picture/rule.ts`. At most two attempts.

**Start:** today's start test, but the ankle line (90 %) is replaced by "both feet whole in the picture" for the whole second. All other tests stay.

**Data:** MM-Fit sessions (CC BY 4.0), other people, portrait crops. Lowest visible shoe point read by eye first. Same cuts as on 1 Jan: 3 % and 1 % of floor left; a quarter, half, ankle and shin cut.
Then, once and last, the 48 cut and 24 visible versions of 1 Jan. They are never used to change the rule.

| # | Limit |
|---|---|
| P1 | **No** cut version starts, in either set |
| P2 | At least 90 % of the visible versions start, in each set |
| P3 | Real squat sets with the ankles at 0.90-0.95 (MM-Fit, cropped): at least 9 of 10 start before the second squat; every count equals what today's engine counts on the same set with feet well inside |
| P4 | At most 3 ms more per picture on a phone. Laptop figure given until then |
| P5 | Phone test in both directions before any proposal for staging |

The engine stays frozen. The locked 45 are not scored.

## Attempt 2 (last), written before running it

Attempt 1: no cut foot started, but it also refused a man standing further back with his feet well inside (w11, "inside"). It only looks at the lowest 20 % of the picture, so it found no foot there. That breaks P3.
**Change, one line:** a picture passes if today's ankle line (90 %) is met **or** both feet are whole by the outline. Nothing else changes; no number is tuned.
**Fresh data:** w00, w10 and w12, not looked at before this was written. Same limits P1-P5, over all people except w17.
P3 counts only sets where both shoes are really inside by eye and the ankles are at 0.90-0.95. Sets with a shoe touching or crossing the edge are listed separately; refusing them is right.

## Phone test, conditions and other exercises: limits fixed 2 Jan 2027 after the owner's approval, before any of these runs

**Phone** (page `/foot`; the helper answers without seeing the page's verdict):
- Full test once, then four short repeats: dim light, other shoes, bare feet, another floor colour.
- **No** start in any step the helper answered "cut off". A start in every "both whole" step of the full test, and in at least 7 of the 8 "just inside" steps of the repeats. "Not sure" steps are listed, not scored.
- The outline adds at most 3 ms to the middle time per picture, and at most 10 ms to camera-to-result time, slowest 5 %.
- Heat: results a second in the last of 5 minutes at least 95 % of the first. Worst case: in the app the check would run only until the first start.
- A step is repeated only if it was interrupted.

**Low-feet squat sets:** new MM-Fit sessions until at least 10 sets in all. Same limit as P3.

**Conditions on video** (light, contrast, floor and shoe colour changed by computer in the existing cut and whole versions): no cut version starts; at least 90 % of whole versions start, per condition.

**Other exercises:** every development recording whose exercise uses the ankle line. Attempt 2 never counts fewer complete movements than today and adds no wrong count; on development recordings with a count, the error never grows. The locked 45 are not used.

Integration on the development branch and staging only if **all** of these and P1-P3 pass.

**Scope, narrowed before the other-exercise runs:** exercises that take a reference from the standing start (calf raise and the trunk and neck measures with `baselineOf`) keep today's rule exactly, as on 1 Jan. No development recording of a calf raise exists to show that an earlier start is safe there.
