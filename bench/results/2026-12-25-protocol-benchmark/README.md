# Rep-count benchmark: original result and protocol-compliant result (25 Dec 2026)

Evidence tier: RECORDED VIDEO. The labels are rep counts annotated from frame strips before any engine output
(`bench/results/2026-12-20-drive-dataset/labels.tsv`). They are not human-timed reps and not a clinical reference.

**Engine run:** current engine, default switches.

```
node bench/camera/eval-videos.ts data/poses-gpu-full map.tsv+map-neg.tsv out.md labels.tsv
```

The engine results were already known when the categories below were written. This is a classification of known
results, not a blind test. **No clip is removed:** all 36 labelled clips appear in both results.

## 1. Original result (unchanged, kept as the headline)

**29 / 36 exact. Total count error 23. 0 false reps on the 13 negative clips.**

## 2. Rules used for the protocol-compliant result (written down, applied mechanically)

These are the app's own setup rules, as given to patients:
- whole body in view, feet included, with room below them;
- one fixed camera, no edits;
- stand still before starting;
- the named view for the exercise.

Each clip gets two separate judgements: whether the **recording** is valid, and how the **engine** behaved.

| Recording validity | Rule |
|---|---|
| Valid | meets every setup rule above |
| Invalid: framing | feet or ankles out of view for most of the clip, or a moving camera that crops them |
| Invalid: edited | camera cuts or view changes during reps |
| Invalid: no still start | movement from the first frame, with no stand-still anywhere |
| Not a patient exercise | negative clips (feet only, massage, stretches, montage, seated machine) |

| Engine behaviour | Meaning |
|---|---|
| Exact | count equals the label |
| Correct safety refusal | the engine counted nothing, or withheld a rep, because a setup rule was broken. For an invalid recording, refusing is the right behaviour, not an error. |
| Partial correctly ignored | an unfinished movement in the clip was not counted |
| Genuine counting error | a wrong count on a valid recording, or on a valid stretch of a recording |
| Identity failure | a count taken from, or broken by, the wrong person |

**Conservative rule for squat-7.** Its first squat began before the body was placed, so the engine never saw its
start. Rejecting a rep whose start was not seen is the engine's design. But the clip is otherwise valid and a person
would count 6. **It is therefore scored as a genuine counting error (−1), not as a refusal.**

## 3. Every labelled clip

| Clip | Set | Label | Engine | Recording | Engine behaviour |
|---|---|---|---|---|---|
| dr-squat-1 | dev | 1 | 1 | valid | exact |
| dr-squat-4 | val | 2 | 2 | valid | exact |
| dr-squat-7 | dev | 6 | 5 | valid (first rep starts before placement) | **genuine counting error, −1** (conservative rule) |
| dr-squat-8 | dev | 6 | 6 | valid | exact |
| dr-squat-2 | held-out | 2 | 2 | valid; second person walks in | exact; **identity safe** (227 two-person frames, no count from the newcomer) |
| dr-squat-3 | held-out | 6 | 6 | valid; two people in sync | exact; identity safe |
| dr-squat-10 | held-out | 4 (±1) | 0 | **invalid: framing** (moving camera crops feet) | correct safety refusal |
| dr-squat-11 | held-out | 4 | 4 | valid (backlit) | exact |
| dr-squat-12 | held-out | 3 | 0 | **invalid: framing** (ankles cut off at the bottom) | correct safety refusal |
| dr-squat-13 | held-out | 5 | 0 | **invalid: framing** (ankles cut off) | correct safety refusal |
| dr-lunges-1 | dev | 3 | 3 | valid | exact |
| dr-lunges-2 | val | 3 | 3 | valid; a 4th lunge begun at the end | exact; **partial correctly ignored** |
| dr-lunges-5 | held-out | 5 | 5 | valid | exact |
| dr-lunges-7 | dev | 4 (±1) | 5 | valid, starts in a lunge | **genuine counting error, +1** (rise from the opening lunge counted) |
| dr-lunges-8 | val | 4 | 4 | valid | exact |
| dr-lunges-12 | dev | 4 (±1) | 4 | valid | exact |
| dr-glute-bridges-2 | dev | 0 | 0 | valid; one lift held, never lowered | **partial correctly ignored** |
| dr-glute-bridges-6 | val | 1 | 1 | valid | exact |
| dr-shoulder-abduction-1 | dev | 3 | 3 | valid | exact |
| dr-shoulder-flexion-1 | dev | 3 | 0 | **invalid: edited** (cuts between three views during reps) | correct safety refusal |
| dr-shoulder-flexion-4 | dev | 4 | 4 | valid (cut-aways between reps only) | exact |
| dr-shoulder-flexion-5 | val | 3 | 3 | valid | exact |
| dr-calf-raises-11 | held-out | 6 | 0 | **invalid: no still start** | correct safety refusal |
| 13 negative calf clips | – | 0 | 0 each | not a patient exercise | correct (0 false reps) |

## 4. Protocol-compliant result

| Category | Clips |
|---|---|
| Exact on a valid exercise recording | 16 of 18 (2 of them with a partial movement correctly ignored, 2 with a second person and no identity failure) |
| Correct zero on a negative clip | 13 of 13 |
| Correct safety refusal on an invalid recording | 5: squat-10, squat-12, squat-13 (framing); shoulder-flexion-1 (edited); calf-raises-11 (no still start) |
| Genuine counting errors | **2: squat-7 (−1), lunges-7 (+1)** |
| Identity failures | **0** (2 two-person clips, both correct) |

- **Protocol-compliant result: 34 / 36 handled correctly. 16 / 18 valid exercise recordings counted exactly. Total
  count error on valid recordings 2.**
- **Original result, still reported: 29 / 36 exact, total error 23.**
- **34 / 36 (94.4 %) is a handling rate, not a rep-count accuracy.** It counts correct safety refusals and correct
  zeros as "handled". The rep-count figures are **29 / 36 exact** (all clips) and **16 / 18 exact** (valid exercise
  recordings only). Never quote 94.4 % as rep accuracy.

### What this does and does not show

- **The gap between 29/36 and 34/36 is setup, not counting.** 21 of the 23 reps of error come from five
  recordings that break the app's own setup rules. For those, the right behaviour is to tell the person to fix the
  setup, which the app does.
- **These are internet clips.** None was recorded to our protocol, and the two-person evidence is only two clips.
  The owner's 22 two-person recordings will be the first protocol-made test.
- **Not yet tested:**
  - whether a person who *does* follow the setup instructions gets counted. That needs the new recordings.
  - the fastest reps (squat-7 is 1.3 s per squat).
- **The two genuine errors are the targets.** First-placement fixes for squat-7 were tried twice and failed, and are
  closed (`docs/camera-evidence/2026-12-25_failing-clips-and-first-placement-criteria.md`). lunges-7 is a starting-in-a-
  lunge case with a ±1 label.

## 5. Investigation of the two genuine errors (25 Dec 2026, no engine change)

Both clips are development clips, and each is a single case. Changing the engine to fix one clip would be
overfitting. A fix is only acceptable as a general rule, frozen first and then tested on every clip of that exercise,
under the two-attempt rule.

- **dr-squat-7, −1:**
  - **Cause:** the first squat starts before the whole body is placed, so the engine never sees its start.
  - **Status:** closed. Two frozen first-placement attempts failed
    (`docs/camera-evidence/2026-12-25_failing-clips-and-first-placement-criteria.md`).
  - **Under the app's setup rule** ("stand still before starting"), a real patient would be stopped at placement
    before starting. The clip stays classified as valid; reclassifying it now would only flatter the number.
- **dr-lunges-7, +1 (label 4 ± 1):**
  - **Cause:** the clip opens with the person already in a lunge. The rise out of that opening lunge completes a
    movement the engine reads as a rep.
  - **Possible general rule, not built:** a rep may only count after the start position (standing) has been seen
    after placement.
  - **Why not built:**
    - the label itself is ± 1, so the "error" may be a labelling ambiguity;
    - it would be a single-clip motivated change;
    - lunges need their own frozen criteria and more lunge recordings than this dataset holds.
  - **Next step:** include lunges that start from a lunge in the owner's new recordings, then decide.
