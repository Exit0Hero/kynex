# Toe check for starting with low feet: result (1 Jan 2027): FAILED. Experiment closed

Rules: `CRITERIA.md`, frozen first (1a195f08). Candidate: 72d61fae on `feat/narrow-foot-rule`, taken out again in 87583249. Full tables: `score.md`.
Evidence: RECORDED VIDEO (cut videos, downloaded and owner's clips), replay of saved PHONE sessions. No new phone test was asked for.

| # | Limit | Result | |
|---|---|---|---|
| T1 | Accept visible feet | 24 of 24 cut-video versions, 5 of 5 phone pieces, run 2 starts at 28.1 s | met |
| **T2** | **Never accept cut feet** | **7 of 48 cut versions start**; phone pieces 0 of 12; run 5 never | **FAILED** |
| T3 | Existing performance kept | nothing worse; 20 lunges and 15 calf raises kept; nothing more invented | met |
| T4 | Fewer counting errors than today | 16 against 24 | met |
| T5 | No delay | never later; 0.00004 ms a picture | met |
| T6 | Safety checks | all tests pass, none changed; never starts where attempt 1 did not | met |

**What gets through:** feet with a quarter cut off (5 of 12 recordings) and with half cut off (2 of 12). Cut at the ankle or shin: never.
**Why:** when part of a foot is missing, MediaPipe moves the toe point up to just inside the edge and still says it sees it (presence 0.77-0.98, height 95-100 %).
Neither the position nor the model's own "I see it" score can tell a cut foot from a whole one. Each test alone is weaker or no better.

**Decision (owner's rule, set beforehand):** the original rule stays: ankles no lower than 90 % of the picture, for everyone. Closed after two attempts. No more work on this.
Known cost of that rule: two downloaded squat clips with visible feet (3 and 5 squats) are still refused.

**First score thrown away.** It said 10 of 48. Three cut videos had been given another video's pictures by a fault in the extraction tool
(`bench/results/2027-01-01-extraction-integrity`). All 72 cut videos and the 45 scored recordings were then re-run with the corrected tool and scored once
with the same rule, labels and limits. Both scores fail the same limit.
**Limits of this test:** mostly development data; 5 of the 12 cut recordings show one person; feet positions were read by eye by Claude.
