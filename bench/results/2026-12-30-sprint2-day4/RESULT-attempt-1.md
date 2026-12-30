# Day 4 result: left/right restore on legs, attempt 1 = the 28 Dec restore unchanged (30 Dec 2026)

| Rule | Result | Numbers (off -> on) |
|---|---|---|
| D4-1 | pass | S1 identical to 28 Dec: false reps 30 -> 0, side errors 5.1 -> 0.0 %, recall 98.3 -> 99.1 %, 8 interruptions |
| D4-2 legs alternating | **fail (1 of 12 cells)** | all cells: false reps 43 -> 0, recall 93.4 -> 97.2 %; but slow 24 fps: side errors 0 -> **27.1 %** |
| D4-3 legs one-sided | **fail (1 of 12 cells)** | false reps 42 -> 0, recall 92.9 -> 96.9 %; slow 24 fps: side errors 0 -> **27.1 %** |
| D4-4 fast reps | pass | no fast row lower |
| D4-5 no false alarms | pass | identical in all 37 rows, both patterns |
| D4-6 real clips | pass, 2 unverified side changes | 25 of 28 exact, total error 5, 0 false reps, same as off; dr-lunges-12 rep 1 left -> right, dr-lunges-6 rep 1 right -> left |
| D4-7 bench unchanged | pass | S1 output identical before and after the generator change |

**Cause (traced, `legs-*.md`):** in 2 of the 8 runs of that cell the first frames already have the leg labels
exchanged. The restore takes its first frame as the reference; when the exchange ends, it "restores" the correct frame
to the wrong labels and keeps doing so, so every rep of the session is put on the wrong side. Any reference taken
during an exchange (session start, or after a reset) inverts the rest of the session. The restore has no anatomical
check of which way is right.

Frames from the two real lunge clips (development set) were looked at side-on; which leg leads could not be told
reliably, so the 2 changed reps stay **unverified**.

**Verdict: fails D4-2 and D4-3. Stays off.** Attempt 2 below.
