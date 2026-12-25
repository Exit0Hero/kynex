# Rep annotation guide (for the person marking the videos)

Purpose: independent, time-stamped reference marks for each repetition, so the camera counting can be measured
against a person's judgement instead of against Claude's own counts. Your marks are the ground truth for these
clips; please do not look at what the app or the engine counted on a clip before you mark it.

## Privacy
- The videos stay on your computer. The tool opens them from your disk; nothing is uploaded.
- Saved marks (`<clip>.<initials>.annotation.json`) contain only times and labels. Keep them outside the Git repository
  with the videos, in the private data folder.

## Starting the tool
```
node bench/annotation/serve.mjs
```
Open http://127.0.0.1:8765/ in Chrome. Type your initials. Load the clip list (`annotation-pack.json`), pick a clip, then
pick its video file.

## What to mark, for every repetition
| key | mark |
|---|---|
| **S** | **start**: the person leaves the start position (for example, begins to bend the knees) |
| **P** | **peak**: the deepest, highest or furthest point of the movement |
| **E** | **end**: back in the start position. Saves the rep. |

Before pressing E, choose the kind:
- **F full**: the movement as the exercise describes it, done fully enough that a physio would count it.
- **A partial**: a real attempt that clearly did not reach the full range (a half squat in a set of full squats).
- **N not a rep**: a movement that looks similar but must not count (stepping, adjusting, a fidget, re-positioning).

For one-sided exercises choose the side before E: **L** left, **R** right (the person's own side), **B** both.

Also mark **still periods** with **T** at the start and **T** at the end: times when the person stands or sits still
in the start position (used to measure skeleton steadiness).

## Rules of thumb
- Mark what the person does, not what you think the app should count.
- A rep already under way when the video starts, or not finished when it ends, is not a full rep: mark it **partial**
  if you can see most of it, otherwise leave it out.
- If the camera cuts away during a rep, mark it **partial**.
- Step frame by frame (← and →) around the peak; the peak time matters most.
- Undo the last mark with Backspace. A rep can be removed with ✕.
- A clip with no repetitions at all: tick "this clip has no reps at all" and save.

## After annotating (for the engineer)
```
node bench/annotation/pack.mjs merge annotations.json <folder>/*.annotation.json --annotator AB
node bench/camera/eval-videos.ts <poses dir> <map.tsv> out.md     (writes out.json)
node bench/camera/score-events.ts out.json annotations.json
```
Two annotators on the same clips: `node bench/annotation/pack.mjs agree a.json b.json`.
