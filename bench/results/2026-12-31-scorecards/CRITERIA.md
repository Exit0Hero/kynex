# Six separate scorecards: rules fixed before running, 31 Dec 2026

These are measurements of where we stand, not a pass/fail gate. Nothing in the engine is changed or tuned for them.
**Known beforehand:** the counts of full repetitions on these recordings (simplification RESULT.md). **Not looked at:** attempts per clip, timing matches, confidence.

**Engines:** today's app (`Current`) and today's app with the narrower foot rule (`Foot rule`, test link only).
**Datasets, never added together:** A, 23 downloaded clips that contain movements. B, 13 downloaded calf clips with nothing a patient camera should count
(earlier reports called A + B "36 clips"). C, the owner's nine recordings. D, saved phone sessions. Every recording gets its own line.

## Words
- **Attempt:** any movement the engine records: valid, partial or "could not confirm". `small` movements (below attempt level) are shown but not counted as attempts.
- **Valid repetition:** the engine's `full`: reached the prescribed range, and held if a hold is prescribed.
- In A, left and right arms moving together (overlapping at least half) are one movement, as the labels count them. In C each arm counts, as the owner counted.

## Scores
1. **Detection precision and recall.** Only clips whose label gives a time for each movement: squat-8, lunges-1, lunges-12, shoulder-flexion-1, shoulder-flexion-4 (20
   movements). A match is one attempt to one movement, labelled time inside the attempt, 1 second of slack (labels were read from 2-5 pictures a second).
   C has counts without times, so for C no precision or recall is claimed.
2. **Attempt counting.** Attempts against the number of movements, per clip: exact, missed, extra. Wrong-version recordings have no true number of movements: shown, not scored.
3. **Valid counting.** `full` against the label. In A nobody judged range, so the label means "movements", and the score assumes all were good enough. In C the owner
   said which recordings are correct; the prescribed range was not checked by a physiotherapist.
4. **Incorrect movement rejection.** Share of movements in the four wrong-version recordings of C not counted as valid; and B: valid counts and attempts, where 0 is right.
5. **Range of motion.** Needs a goniometer or motion-capture reference. If there is none for this engine on real people, the result is **NOT MEASURED**.
   Each movement's measured range and confidence are listed for C as output, not accuracy.
6. **Live responsiveness.** From D, per session: camera to drawn (middle, 95th percentile) and time between pictures. Sessions whose camera clock is broken are listed as unusable.

A recording the engine never starts scores zero attempts and is never left out.
