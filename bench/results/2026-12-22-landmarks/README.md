# Landmark quality and remaining counting misses (22 Dec 2026, owner's laptop)

Evidence tiers: RECORDED VIDEO (owner's Drive clips: web/stock demonstrations, not patients; counts labelled by an
earlier Claude session from frame strips, not by a human annotator), SIMULATED and SOURCE. Nothing here is PHYSICAL
or CLINICAL.

## 1. What the pose models actually see (SOURCE, verified from the model files)

Official MediaPipe Pose Landmarker files from Google's model storage (`float16/1`): Lite `59929e1d…`, Full
`5134a3aa…` (byte-identical to the app's pinned file), Heavy `64437af8…`. The "latest" Full URL serves the same two
networks in a zip with a different timestamp, so its file hash differs but the weights do not.

| model | person detector input | landmark network input | landmark network size |
|---|---|---|---|
| Lite | 224 x 224 (own detector) | 256 x 256 | 2.8 MB |
| Full (app) | 224 x 224 | 256 x 256 | 6.4 MB |
| Heavy | 224 x 224 (same detector as Full) | 256 x 256 | 27.7 MB |

The landmark network always receives a 256 x 256 crop around the person, cut by MediaPipe from the full frame. The app
asks the camera for 1280 x 960; a full-body patient is then roughly 700-860 px tall in the picture and is
**downsampled** to 256. More camera resolution or an extra subject crop therefore cannot add landmark detail for a
correctly framed patient; resolution can only matter for small, distant subjects (measured in section 3).

The app runs Full on the GPU delegate first (`artifacts/web/src/lib/pose.ts`, CPU fallback). `extract-batch.mjs` now
takes `DELEGATE=GPU` and `HEIGHT=<px>` and records the WebGL renderer; on this laptop headless Chrome picks the Intel
iGPU unless given `--force_high_performance_gpu` (then: ANGLE, NVIDIA GeForce RTX 5070 Ti, D3D11). Full on the RTX
GPU: 13.9 ms median per detectForVideo call (squat (7)), vs ~46 ms on the CPU WASM path.

## 2. Forward lunge view gate reads the trunk (engine change, adopted)

**Root cause** (`trace-clip.ts`, `turn-trace.ts`, `turn-distribution.txt`): the orientation gate used the hip turn
from world depth. In a lunge the split stance rotates the pelvis with every rep: Drive lunges (7) hip turn swings
23-44 deg on a fixed camera (shoulder turn 37-51 deg). Below 35 deg for 0.7 s the gate paused tracking at the top of
each lunge, and reps that straddled the pause were lost (2 of 4 counted). Not a landmark error.

**Change** (`viewTurn: "trunk"` on forward-lunge only; `trunkTurn()` = larger of hip and shoulder turns, either alone
when only one pair is visible). Every other exercise keeps the hip-based gate (unit-tested). A person facing the
camera (both pairs < 35 deg) is still refused. This is the second and last attempt on this item; the first (an
image-width shoulder cue for all side-view exercises) was rejected on 21 Dec because it let front-view recordings
count chin tucks and calf raises.

Criteria frozen before running: lunges (7) improves; no labelled clip loses a rep or gains a wrong one; negatives
stay at 0; replay-identity changes only in forward-lunge replays; synthetic benchmark not worse; all tests pass;
held-out lunges (5) reported, not used to decide.

| | before | after |
|---|---|---|
| labelled clips exact / total \|count error\| (36 clips, 82 reps) | 27 / 29 | 27 / **26** |
| lunges (7), dev, label 4 (approximate +-1, starts in a lunge) | 2 | 5 |
| **lunges (5), held-out, label 5, never tuned on** | 1 | **3** |
| every other labelled clip, all 13 negatives, every unlabelled clip | – | identical |
| replay identity (288) | – | 284 identical; 4 forward-lunge replays with the same counts, +1 view event |
| synthetic benchmark | precision 100 %, recall 98.8 %, lag 115/130 ms | identical |

Caveat, reported rather than hidden: lunges (7) now reads 5 against a label of 4. The clip opens mid-lunge and the
engine counts that first, partly seen cycle; that behaviour predates this change (the old count of 2 already
included it). The three newly counted reps are the clip's later complete lunges. Squat (7)'s one miss is the same
family: its first squat starts 0.8 s into the clip, before placement completes at 1.0 s (earlier notes called it
the "fastest rep"; every counted rep is equally fast, 600 ms). A patient is asked to stand still first, so neither is
changed here.
