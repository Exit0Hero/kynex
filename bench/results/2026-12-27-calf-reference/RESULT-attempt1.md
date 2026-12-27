# Calf-raise standing reference, attempt 1: FAILED (M2). Switch `restFloorBelowCm` stays off.

**Gap between the engine reading and the standing-level reading (M1):**

| Session | Now | With the change |
|---|---|---|
| 26 Dec 18-01 | −14.5 % | +2.0 % |
| 26 Dec 19-54 | −14.6 % | 0.0 % |
| 27 Dec 08-04 | −7.5 % | +2.2 % |
| 24 Dec | −15.2 % | −15.5 % (marginally worse) |

**M2 failed:** the owner-confirmed 26 Dec session went from 15 counts to 12.
- **Cause:** with a 0.3 cm threshold the reference, which can only move down, ratchets to the lowest steady standing
  moment seen.
- Ordinary standing then reads 0.5–0.8 cm, which is above the level that ends a raise.
- So the raises after 46 s merged into one unfinished movement (traced frame by frame).

**Lesson for attempt 2:** do not move the counting reference. Correct only the range and hold reading.
