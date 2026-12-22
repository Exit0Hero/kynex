# Neck exercises from a head-and-shoulders view: result (23 Dec 2026): NOT RECOMMENDED YET

Evidence tier: RECORDED VIDEO (16 Drive neck clips, GPU Full landmarks, patient path), UNIT/SIMULATED. Criteria:
`CRITERIA.md`, frozen before any result. Labels: `labels.tsv`, Claude, made from frame strips before any engine
output with the change (development reference, not human). One attempt.

## What the recordings show
None of the 16 neck recordings shows the app's exercise as prescribed. All are stock or teaching clips of other neck
stretches:
- head circles;
- hand- or towel-assisted side-bend stretches held for a long time;
- one person filmed from behind;
- one person lying on their side;
- an isometric exercise where the hand stops the head;
- neck massage.

Only two show a real side bend (1 each). So the right count for neck rotation is 0 on all 11 rotation clips. **This data
can show whether the change invents reps; it cannot show whether it counts real head turns.**

## Result

| clip | label | today: placed / full reps | head-and-shoulders: placed / full reps |
|---|---|---|---|
| rotation (1), head circles | 0 | yes / 0 | yes / **1** |
| rotation (2), (3), (10) | 0 | yes / 0 | yes / 0 |
| rotation (4)-(8), (11), chest-up | 0 | no / 0 | yes / 0 |
| rotation (9), chest-up, acted neck pain | 0 | no / 0 | yes / **1** |
| side bend (1), towel, full body | 1 | yes / 3 | yes / 3 |
| side bend (2), neck massage | 0 | no / 0 | yes / 0 |
| side bend (3), lying on the side | 0 | no / 0 | yes / **1** |
| side bend (4), isometric | 0 | no / 0 | yes / **1** (+3 partial) |
| side bend (5), one held side bend | 1 | no / 0 | yes / **1 (correct)** |
| **16 neck clips** | 2 reps | 14/16 exact, \|error\| 3 | 11/16 exact, \|error\| 6 |
| other 74 clips (all exercises) | | | **identical** (labelled: 28/36 exact, \|error\| 24 both) |

| frozen rule | result |
|---|---|
| 1. placement on >= 9 of the 11 chest-up clips | **pass** (11 of 11) |
| 2. half exact, \|error\| <= 25 % of labelled reps, no clip over by more than 1 | **fail** (11/16 exact; \|error\| 6 against 2 labelled reps; side bend (1) over by 2, as it is today) |
| 3. the 5 clips that already work no worse | **fail** (head circles in rotation (1) now count 1) |
| 4. no other clip changes | **pass** (74 of 74 identical) |
| 5. tests | **pass**: `pnpm check` green; 8 new tests (two people refused, a stranger refused while the lock is live, nose and both shoulders required, only neck rotation and side bend eligible, upright check) |

## What this means
- The hips were doing a second job. Requiring them kept out people who were not doing the exercise as set up. Without
  them, head circles, lying on the side, an isometric push and acted neck pain each produced a counted rep.
- The one real side bend that was cropped at the chest was counted correctly (side bend (5)).
- Chin tuck cannot use this: its rule measures the head against the hips.

## Decision
Not enabled. The head-and-shoulders option stays in the code, **off by default and used nowhere in the app**
(`SubjectContinuity` `anchor: "head-shoulders"`, tracker framing `"head"`, bench switch `HEAD_FRAMING=1`). It can be
re-run the day real recordings exist.

What would settle it: about 6 short phone recordings of the app's neck rotation and side bend, seated, chest-up and
head-to-hips, with a few wrong movements (head circles, shrugging), marked with `bench/annotation/`.

Passing would also need, before any patient use:
- the on-screen and Fola guidance changed from "head to hips in view";
- a rule against head circles counting as a turn.

No layout or voice change was made.
