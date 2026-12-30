# Day 4 result: left/right restore, attempt 2 (anchor check), 30 Dec 2026

Design and rules: `../CRITERIA.md` (frozen before code). Switch `limbSwapRestore` stays **off for everyone**.

| Rule | Result | Numbers (switch off -> attempt 2) |
|---|---|---|
| D4-1 (9 Dec set, Sprint 1 S1) | pass | false reps 30 -> 0, side errors 5.1 -> 0.0 %, recall 98.3 -> 99.1 %, 8 interruptions (same as 28 Dec) |
| D4-2 legs alternating, 12 cells | **pass** | false reps 43 -> 0; side errors 2.3 -> **0.0 %**; recall 93.4 -> 97.2 %; every cell passes |
| D4-3 legs one-sided, 12 cells | **pass** | false reps 42 -> 0; side errors 2.6 -> **0.0 %**; recall 92.9 -> 96.9 %; every cell passes |
| D4-4 fast reps | pass | no fast row lower than off |
| D4-5 no false alarms | pass | identical to off in all 37 rows, both patterns |
| D4-6 real clips (61 development) | pass | 25 of 28 exact, total error 5, 0 false reps: same as off. Side changes: dr-lunges-6 rep 1 right -> left, dr-lunges-8 rep 4 left -> right (**unverified**: side truth unknown). Side-on lunges are now marked "can't tell" instead of exchanged (e.g. lunges-12: 47 exchanged -> 50 marked) |
| D4-7 bench unchanged | pass | frozen Sprint 1 regression 12 of 12 identical |
| S3 arms, 8 cells per pattern | pass | alternating 40 -> 0 false reps, side 3.0 -> 0.0 %; one-sided 46 -> 0, 3.3 -> 0.0 % |
| S4 arms without swaps | pass | identical in all 37 rows |
| S5 can't-see pauses | pass | 8 (limit 12) |

Unit tests: 3 new (session starting exchanged is not inverted; a real leg exchange is still restored; side-on is
marked, not exchanged). `pnpm check` passes.

## Tier and limits
- SIMULATED for D4-1 to D4-5: the generator's swaps are idealised (whole chain, image and world). How often phones
  swap leg labels is unknown.
- RECORDED VIDEO, counts only, for D4-6. Side accuracy on real video is **not established**.
- Side-on views (lunges): the anchor cannot decide, so the restore no longer corrects anything there; it only marks
  frames uncertain. Side errors in side-on leg exercises are therefore **not solved** by this.
- Fast reps: kept in simulation (march fast = 800 ms per lift). Not checked on a phone.

**Verdict: passes all frozen rules on attempt 2. Stays off.** Next: phone check on a test account with `?camlr=1`
(marching and lunges, leading leg noted), then the owner's decision.
