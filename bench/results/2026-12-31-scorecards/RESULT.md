# Seeing a movement and judging it: audit and six scorecards, 31 Dec 2026

Evidence: SOURCE (audit), RECORDED VIDEO (1-5), PHYSICAL recordings replayed (6). Rules: `CRITERIA.md`, fixed first (ea214ef4). Every recording: `scorecards.md`.
**Patient use: NO-GO.**

## Audit: the engine already does this
| Wanted | Where it already is | Gap |
|---|---|---|
| Movements attempted | `reps` (valid and partial) plus `uncertain`; smaller ones in `small` | none |
| Valid ones | `full`: reached the range, and held if asked | says nothing about *correct form*; that is kept separately as a warning |
| Partial ones | `classification: "partial"` | none |
| Range of each movement | saved per movement, shown to the clinician under "Experimental measurements" | blank for the first movement of some sets and when the camera is unsure |
| Confidence of each | clear / unclear, saved and shown | two levels only, never checked against truth |
| On screen | "N seen" line during a set; "partial" in the summary; "Not complete" in the report | none |

So nothing was added to the engine. `bench/camera/scorecards.ts` only reads these records.

## Six results
| | Today | With the foot rule | How far to trust it |
|---|---|---|---|
| 1 Detection, precision | 17 of 18 (94 %) | same | **weak**: only 5 clips, 20 movements have times |
| 1 Detection, recall | 17 of 20 (85 %) | same | all 3 misses are one edited clip that changes camera view |
| 2 Attempts, downloaded clips | 10 of 23 exact, 23 missed, 9 extra | **12 of 23, 15 missed, 9 extra** | labels by Claude from stills |
| 2 Attempts, owner's 5 correct recordings | 2 of 5 exact, 5 of 35 missed, 0 extra | same | owner's count |
| 3 Valid, downloaded clips | 15 of 23 exact, 23 missed, 1 extra | **17 of 23, 15 missed, 1 extra** | nobody judged range in these clips |
| 3 Valid, owner's 5 correct recordings | **0 of 5 exact, 23 of 35 not counted** | same | depends on the range rule, see below |
| 4 Wrong movements not counted, owner | 17 of 25 (68 %) | same | see below: mostly for the wrong reason |
| 4 Clips with nothing to count | 0 counted in 13 clips, 2 unsure attempts | same | |
| 5 Range of motion accuracy | **NOT MEASURED** on people | - | simulated only: 1.7 degrees typical, 7.5 at the 95th percentile |
| 6 Camera to drawn, phone since 26 Dec | 41-52 ms middle, 68-81 ms 95th | - | plus about 100 ms from the angle filter. 20 pictures a second |

10 of the 18 phone sessions are older (24 Dec): eight at 77-89 ms, two with an unusable clock. Only 2 of the 18 have a
person's count (20 lunges, 15 calf raises); both are exact.

**Correction.** Earlier reports said "28, then 30, of 36 clips exact". 13 of those 36 contain nothing to count, and all 13 were right. That made the
totals look better. One of the 23 left (glute-bridges-2) also has a true count of 0. On the 22 clips with movements: **14 exact today, 16 with the foot rule.**

## The arm raises
- Correct recordings (4 and 6): **17 of 17 seen, 0 valid, 17 partial.** They reached 52-76 % of the target. The rule needs about 85 %.
- The deliberately wrong recording (5): 12 seen, 0 valid. It reached 54-77 %. **The same.**
- So the range rule cannot tell the owner's right from wrong arm raises. Lowering it would count both. The physiotherapist must say what range is right.
- Form warnings do not separate them either: 2 of 12 wrong ones got one.

## Wrong movements let through
8 of 25: six of seven wrong lunges and two of five wrong calf raises. Only 5 of the 25 got any form warning. No warning was given on any correct recording.
What was wrong in the lunge recording was never written down, so it cannot be fixed yet. **The camera sees movements far better than it judges them.**

## Recordings with problems, all kept in the figures
squat-10 (body cropped: 0 of 4), calf-raises-11 (back view: 0 of 6), shoulder-flexion-1 (edited, view changes: 0 of 3), squat-7 and squat-3 (5 of 6), lunges-7 (5 for 4),
lunges-8 (4 valid, but 4 extra unsure), own-ex-7 (close-up: 1 of 4), own-ex-2 (5 of 6), own-ex-9 (7 of 8; the video ends during the 8th).

## Foot rule
Behind a test link (`?camnf=1`) on `feat/narrow-foot-rule` 61d75fba, off for everyone, test accounts included. It recovers squat-12 (3) and squat-13 (5) and changes no
other recording's counts. Phone test: `docs/validation/FOOT-RULE-PHONE-TEST.md`, **not run**.

**Checked in the real app** (INTEGRATION, desktop Chrome with squat-12 as the camera, 42 seconds each, real session): off, it says "Your feet are too close to the bottom of
the picture" and counts 0. On, it starts and counts both squats made after "go"; one squat fell inside the start countdown, as designed. This is not a phone test.
The practice page never applies the foot rule, so it cannot be used for this test.
