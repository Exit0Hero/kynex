# Example matching: plan for an isolated proof of concept (2 Jan 2027)

**Not built.** Two gates must open first: (1) the two people's counts are in, and (2) a patent lawyer has answered. The patent list for that review is kept outside this repository.
It never replaces the counter. It answers one question only: **"is this person doing the prescribed exercise now?"**

## What will be built
- A script in `bench/`, not in the app. It reads saved body points in order, one picture at a time, as a live camera would deliver them.
- Each picture becomes a few numbers that do not depend on size or place: joint angles and limb directions. Points the model is unsure about are left out, not guessed.
- It compares the recent movement with one example repetition per exercise and view, allowing a different speed. The output is **yes, no or unsure**, with the time.
- Own code from published methods. No outside model or weights.

**Examples:** filmed correctly by a person approved by the physiotherapist. Never from the clip or the person being scored. An example made from a patient's own first movement is not used: it cannot prove that the movement was the right one.

## Limits fixed now
Tuned on development recordings only, then run **once** on people it has not seen. At most two attempts.

| Question | Needed |
|---|---|
| Finds real movements | at least 90 % of complete movements marked "yes" |
| Ordinary movement and other exercises | 0 of at least 30 clips marked "yes" for 2 s or longer |
| Small but correct movements | "yes" at least 80 % of the time. Range is then judged separately, as today |
| Speed of decision | within the first repetition |
| Better than what we have | at least 5 more clips right than today's start rule, and at most 1 worse |
| Cost | under 2 ms per picture on the phone |

**Stop** if it cannot tell a squat from sitting down: the PersonalRAC study tried a simple version of this for live counting and found it ineffective.

**What it cannot fix:** feet that are out of the picture, and the 8 squats lost to the foot line (the feet rule is a separate question).

## Needed
| | From | Status |
|---|---|---|
| Two counts of the 45 | two people, about 90 minutes each | open |
| Patent answer, India first and then other planned markets | lawyer | open |
| Example and development recordings | `docs/validation/DEVELOPMENT-RECORDING-GUIDE.md` | open |
| At least 3 more people for the final run | owner | open |
