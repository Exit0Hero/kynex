# Narrower foot rule: phone test

31 Dec 2026. **Run on 1 Jan 2027: FAILED (run 5).** Result at the end. Limits fixed before any result. Test accounts only; not production, no patients. About 15 minutes.
The build is `feat/narrow-foot-rule` 61d75fba. The rule is off unless the link turns it on.

**Use the real session, not the practice page.** The practice page never applied the foot rule, so it cannot test this.

Set-up: phone upright at hip height. "Feet low" means shoes just above the bottom edge of the picture but fully visible.
On: open `/session?camnf=1&camdiag=1`. Off: `/session?camnf=0&camdiag=1`. Save the camera diagnostics after every run.

| # | Switch | Do | Must happen |
|---|---|---|---|
| 1 | off | Squat, feet low | It asks you to move and does not start (today's behaviour) |
| 2 | on | 5 squats, feet low | It starts and counts 5 |
| 3 | on | 6 lunges, 3 each leg, feet low | It starts and counts 6 |
| 4 | on | Calf raise, feet low | It still asks you to move and does not start |
| 5 | on | Squat with the feet **outside** the picture | It does not start |
| 6 | on | 10 squats, normal position | Counts 10 |
| 7 | on | Stand still 30 seconds, feet low, squat screen | Counts 0 |

Write down your own count for each run before looking at the screen's number.
**Pass:** all seven, on this phone. One failure is a failure; at most two attempts, the second only with a written reason.
A pass allows wider test use. It does not allow production or patient use.

## Result, attempt 1 (1 Jan 2027): FAILED

PHYSICAL evidence: one Android phone, one person, build 61d75fba. Positions are the model's estimates, in % of picture height (100 % = bottom edge).

| # | Outcome | Evidence |
|---|---|---|
| 1 | Shown, not a clean pass | First try not valid: ankles at 84 %, not low. Repeat: it asked to step back and waited, but the feet were low and visible for only about 1.5 s before the person stepped back and it started |
| 2 | **Met** | Ankles at 91-94 % throughout, where the 90 % rule would never start. First 5 counted 5. The person did 10 instead of 5: 10 counted, plus 1 short one repeated when asked. Confirmed only after hearing the app's count |
| 5 | **FAILED** | Said "you're in place" with ankles at 95-96 % and toes estimated at 103-104 %, outside the picture. Counted 3 squats, pausing twice. The 90 % rule would not have started |
| 6 | Counted 10 | All complete, nothing extra. The person's own count is not recorded yet |
| 7 | **Met** | 0 counted in about 90 s standing still. Toes estimated at 101-103 %, slightly lower than planned |
| 3, 4 | Not done | One failure already decides the result |

**Cause:** the narrower rule looks only at the ankles. The model still reports ankles just inside the edge when the feet are cut off.
**Decision:** the switch stays off everywhere. Not for production, patients or wider testing.
Camera to screen in runs 2, 5, 6 and 7: 40-42 ms middle, 63-75 ms 95th.

## Attempt 2 (toe check), 1 Jan 2027: FAILED on saved recordings, no phone test. Closed

It still started in 7 of 48 videos with part of the feet cut off (`bench/results/2027-01-01-toe-check/RESULT.md`). The 90 % rule stays for everyone. No further attempts.
