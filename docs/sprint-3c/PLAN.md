# Corrective engineering sprint 3C: the four failed Sprint 3 rules

Approved by the owner on 31 Dec 2026. Separate branch `feat/sprint-3c-corrective`, started from the finished Sprint 3
branch. Sprint 3's results, including S3-2b, S3-4a, S3-6 and S3-8b as **failed**, are historical evidence and are never
edited. A pass here is recorded as a 3C pass, not as a changed Sprint 3 result.

Nothing is on for patients or test accounts: all of it stays behind `measurementEpisodes` (off everywhere).

## What the evidence says
| Failed rule | Measured cause | Work item |
|---|---|---|
| S3-2b still arm (6.50 per 10 min) | a hanging arm normally wobbles 1-2 deg but swings 11-12 deg for about half a second now and then; the size limit is set from the normal wobble | W1 person-specific stillness, learned while standing still before the first movement; W2 noise handling |
| S3-6 noisy views (8.1 / 5.1 / 6.1 %) | depth noise and one-frame depth jumps in the peak | W2 noise handling |
| S3-8b marching false change (5.9 %) | false movements of the resting leg pull the median down | W1, then measured again |
| S3-4a breakdown (13.5 % overlap) | the method assumed the error sources simply add up; they overlap | W3 a method that measures the overlap, and arm accuracy itself |

## Order
1. Freeze `ACCEPTANCE-CRITERIA.md`.
2. Diagnose and develop on development data only.
3. Freeze the code, then run held-out block 1 once. If a rule fails, one more attempt, judged on held-out block 2.
4. Regressions, scorecard, report. A rule that fails twice is closed as failed and kept.

## Not in this sprint
Clinical accuracy, real-person repeatability, app screens, anything for patients. Simulated held-out data guards against
fitting the test set; it does not replace real people. That is what the two test protocols are for.
