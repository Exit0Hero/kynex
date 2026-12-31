# Narrower foot rule: phone test

31 Dec 2026. **Not run yet.** Limits fixed before any result. Test accounts only; not production, no patients. About 15 minutes.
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
