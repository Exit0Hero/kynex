# Which recordings may be tuned on (2 Jan 2027)

| Set | Recordings | Labels | May we tune on it? |
|---|---|---|---|
| **Validation** | the 45 in the counting pack (36 downloaded, owner's 9) | two people, not done yet | **No.** Scored with `bench/human-count/validate.ts` only |
| **Development** | 23 other downloaded clips (`bench/development-labels.tsv`) and the phone sessions up to 1 Jan 2027 | Claude, from picture strips; 2 phone sessions by a person | Yes |
| **Independent** | new people, new recordings (`REAL-WORLD-DATASET.md`, part 2) | not recorded yet | **No.** Opened once per frozen engine |

The lists and every video's fingerprint are in `bench/data-split.json`. No video is in both sets; a test checks it.

## Honest limits
- The 45 were used while building the engine. People's counts will make the **labels** trustworthy. They do not make the clips unseen.
- Both downloaded sets come from the same websites, and some clips show the same people or the same filming day. That is another reason the independent set matters.
- The development set is weak: only 5 of the 23 clips look like a patient camera. The rest are cropped, edited or a different version of the exercise. It has **no calf raises and no ordinary
  arm raises**. Needed before any tuning: about 10 minutes of new recordings of those, from someone who will not be in the independent set.

## Starting point of the frozen engine on the development set
72 movements in 22 clips: 28 counted, 10 seen but rejected, 34 missed; 5 clips exact. Clips that look like a patient camera: lunges-13 13 of 13, glute-bridges-4 2 of 2,
**squat-5 0 of 5 (all five seen and rejected as too shallow)**, glute-bridges-7 0 of 1; glute-bridges-5 has nothing to count and got 0.
Table: `bench/results/2027-01-02-detection-vs-validity/development-baseline.md`.

## When the two counting files arrive
```
node bench/human-count/validate.ts <scoring folder>/camera-attempts.json A.tsv B.tsv - --set downloaded
node bench/human-count/validate.ts <scoring folder>/camera-attempts.json A-owner.tsv B-owner.tsv - --set owner
```
Seconds to run. It stops if the camera results, the rules or the engine changed since 2 Jan. Clips where the two differ are listed in `to-settle-*.txt` for a third person;
add that person's file in place of the `-` and run it again. Rehearsed on 2 Jan with made-up counts.
