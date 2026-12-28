# Re-acquired standing reference, attempt 1: FAILED R1 (28 Dec 2026)

Criteria `CRITERIA-reacquired-reference.md` (3a41c39, before code). Switch `reacquiredReference` (tracker option),
off by default. SYNTHETIC gap sweep, 192 cases.

| | G1 fails | G2 fails | G3 fails |
|---|---|---|---|
| Off (today) | 0 | 36 (neck rotation 18, side bend 18) | 0 |
| On, attempt 1 | 0 | **2** (side bend: rest gap 300 ms; peak gap 2000 ms) | 0 |

**R1 fails** (it requires all 48 re-acquired neck-rotation and side-bend cases to pass). R2-R4 were not run: a failed
R1 ends the attempt.

**Cause of the 2 remaining failures (traced, side bend, rest gap 300 ms):** after the fresh placement the existing
1.5 s capture ran from 9.83 to 11.33 s while the person bent sideways (12 deg -> 30 deg -> 13 deg) and **accepted**
that window: its steadiness test needs only 80 % of samples within 8 deg of the median, and a slow bend held at the
top passes. Every later reading was measured from a bent posture (22 deg reported while upright), so the next rep was
missed. The old reference was never matched because the person was mid-movement throughout the capture.

This is also a pre-existing hazard of the normal capture (any exercise with a standing reference, any time a capture
starts mid-movement); recorded in the safety register as H11.
