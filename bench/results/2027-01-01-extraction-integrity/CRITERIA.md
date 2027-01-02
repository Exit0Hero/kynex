# Picture mix-up in the extraction tool: how results are judged (written 1 Jan 2027, before any clean re-run was compared)

**Fault.** `bench/camera/extract-batch.mjs` served every video's pictures at the same addresses (`/frame/f00001.jpg` ...)
in one browser page. Chrome could answer from its memory cache with a picture of an EARLIER video of the same batch.
Known so far: three of 72 cut videos took all 90 pictures from another video. What is already seen: 45 recordings (36
labelled clips, 9 owner recordings) re-run with a first quick fix show no joint moved by more than 5 % of the height.

**Clean re-run.** Every old set of readings, same video, model, settings and graphics chip, with the corrected tool
(unique address per video, SHA-256 of every picture the page got, proof stored with the readings).

**A clip is "moved"** when, in any picture, a shoulder, hip, knee or ankle lies more than 5 % of the picture away from the
clean reading, or a person appears or disappears. Repeat runs of the clean tool give the normal variation; only what
goes beyond it is put down to the fault.

**Each past benchmark gets one class:**
| Class | Meaning |
|---|---|
| **Verified** | did not use the tool, or only one video per browser; or re-run with clean readings and every figure its decision rested on is the same |
| **Potentially affected** | used the tool and could not be re-run like for like (data, code or settings gone) |
| **Invalidated** | a figure its decision rested on changes with clean readings. Then stated separately: does the DECISION change? |

**Important decisions, re-run in any case:** the main counting benchmark (36 labelled clips, 13 without the movement, 9 owner
recordings); Full / Lite / Heavy; one- or two-person mode; confidence settings; picture height; neck fixes; lunge trunk
rule; calf fix; foot rule; the Sprint 1 to 3 clip gates.

**An experiment is reconsidered only if** a pass or fail line of its own frozen criteria flips with clean readings.
No limit, label or engine setting is changed here. The engine is not touched.
