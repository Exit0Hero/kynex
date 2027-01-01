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

## 2. Lite, Full and Heavy on identical frames, RTX GPU delegate (`models-gpu.md`)

All 95 local clips, 15 fps, numPoses 1, fresh landmarker per clip, GPU delegate, renderer confirmed NVIDIA RTX 5070 Ti
in every shard log. Counting through the patient path (`eval-videos.ts`, with the section 5 lunge change); landmark
stability from `skeleton-stability.ts` on raw landmarks after PoseIntegrity (89 clips usable by all three).
Inference times were taken with six extraction processes sharing the GPU: relative only, not latency.

**CPU vs GPU delegate first.** The app runs Full on the GPU; all earlier benchmarks used CPU landmarks. 33 of 36
labelled clips count the same; on GPU landmarks the labelled set is **28/36 exact, total |error| 24** (CPU 27/36, 26):
held-out lunges (5) 3 -> 5, and two unlabelled clips gain a rep. Raw jitter 0.0116 (CPU) vs 0.0119 (GPU). Benchmarks
should use the GPU delegate from now on; the numbers below do.

Criteria frozen before evaluating (decided on dev + val; held-out reported only): exact clips >= Full and |error| <=
Full; zero false reps on the 13 negatives; no labelled rep lost that Full counts; raw jitter and limb-length CV at most
5 % worse; person-found and required-joint coverage not worse; median GPU inference <= 1.5x Full.

| | Full (shipped) | Lite | Heavy |
|---|---|---|---|
| raw jitter, median (torso lengths) | 0.0116 | 0.0140 (+21 %) | **0.0079 (-32 %)** |
| raw limb-length CV, median | 0.115 | 0.135 (+17 %) | **0.092 (-20 %)** |
| labelled exact / total \|error\| (36 clips) | 28 / 24 | 27 / 27 | 27 / 26 |
| dev / val exact | 7/10, 5/5 | 8/10, 4/5 | 7/10, 5/5 |
| false reps on 13 negatives | 0 | **1** (calf raises (12)) | 0 |
| labelled reps lost vs Full | – | shoulder flexion (5) val 3 -> 0 | squat (8) dev 6 -> 5 |
| required-joint coverage, median | 84 % | 77 % | **49 %** |
| inference ms, median (shared GPU, relative) | 13.5 | 11.7 | 19.6 (1.45x) |

**Lite: rejected** (false rep on a negative, a validation clip lost, noisier landmarks, little speed gain on GPU).

**Heavy: not adopted, but the strongest landmark lead.** Its raw landmarks are 32 % steadier with 20 % more consistent
limb lengths on the same frames. That is measured stability, not agreement between models, though still not
accuracy against a ground truth. It fails the drop-in criteria: it loses squat (8)'s first squat and its
required-joint coverage collapses. Both trace to visibility calibration (`trace-clip.ts`: Heavy's lower visibility
scores fail the visibility check for 1.4-2.3 s right after placement; the five later reps are identical). The
engine's visibility thresholds were tuned on Full. Adopting Heavy would need (1) a timing run on a mid-range phone
GPU (it was 3-6x slower than Full on CPU in earlier sessions), then (2) recalibrating the visibility thresholds for
Heavy as a separate frozen-criteria experiment. Until then Full stays.

## 3. Input resolution (`input-height.md`): keep the native camera frame

Full, GPU delegate, the same clips resized to 480 px and 360 px high before inference, compared with native (720-1080
px). Criteria frozen before running: adopt the lowest height whose dev + val counts are identical, with no
negative false rep, raw jitter and limb CV at most 5 % worse and person-found not worse.

| | native | 480 px | 360 px |
|---|---|---|---|
| dev / val exact | 7/10, 5/5 | 7/10, 5/5 | 7/10, 5/5 |
| held-out (reported only) | lunges (5) 5 | lunges (5) 3 | lunges (5) 4, squat (3) 5 -> 4 |
| raw jitter / limb CV | 0.0116 / 0.115 | 0.0106 / 0.111 | 0.0099 / 0.123 (+7 %) |
| person found on negatives, median | 63 % | 47 % | 46 % |
| inference ms, median, all clips | 13.5 | 12.8 | 13.2 |
| inference ms, median, dev clips (720-1080 px sources) | 12.0 | 13.4 | 13.4 |
| inference ms, median, held-out clips (4K stock sources) | 41.1 | 12.2 | 13.7 |

Not adopted. At the sizes the app works with, inference time does not change with frame size: the networks always
see 224 and 256 px inputs (section 1). Very large frames do cost more: on the 4K held-out clips each call takes about
3x longer at native size (41 vs 12 ms). The extra time most likely goes into handing the full frame to the GPU and
shrinking it, since the networks' inputs are fixed (not separately timed; shared-GPU timings are relative only). It does not apply to the app, which asks the camera for 1280 x 960, but it shows that
asking for more than that would slow every frame for no landmark gain. Smaller frames lose the person more often (negatives are mostly wider,
more distant shots) and two held-out clips lose reps. Subject-aware cropping or ROI tracking would add nothing for a
framed patient: MediaPipe already crops a 256 px region around the person and tracks it between frames. Measured
in this run: the person is found in 100 % of frames of every dev, val and held-out clip at native size. The only
case where a tighter crop could help is a small, distant person, which the framing check already refuses.

> **Correction, 2 Jan 2027** (`bench/results/2027-01-01-extraction-integrity/AUDIT.md`): squat (3) at 360 px counts 5, not 4, with its own pictures (360 px total error 25, not 26). The reasons for keeping the full picture are unchanged: the person is found less often in the negative clips (47 % and 46 % against 63 %) and lunges (5) still loses reps.


## 4. Other priorities in this phase

- **MoveNet Lightning / Thunder as a selective verifier**: measured today on the same 36 labelled clips
  (`../2026-12-22-movenet-clips`). Agreement with Full is 98.6-98.9 % of joints; where the count is wrong, the cause is
  a refusal or a gate, not a misplaced landmark, so a verifier has nothing to correct. It stays off. No new attempt.
- **Hand and Face Landmarker for chin tuck, neck rotation and wrist**: blocked by data. The 95 local recordings
  contain no chin tuck and no wrist exercise; the 11 neck-rotation clips are mostly not filmed to the app's
  protocol (earlier finding), and neck rotation already reads the pose model's face points (nose, eyes, ears). Needs
  owner-recorded clips (chin tuck, neck rotation, wrist) before a regional model can be measured.
- **RTMW3D**: the local GPU benchmark finished on 21 Dec (`../2026-12-21-rtmw3d`): DirectML, 12.8 ms median, every
  operator on the GPU, 14 identical clips, mapping to the 33 MediaPipe points checked; no counting gain over Full.
  Offline research only, and its licence needs review before any product use. Nothing further to run.
- **Heavy**: see section 2. Next step needs a phone GPU timing run (PHYSICAL), which needs the owner.

## 5. Forward lunge view gate reads the trunk (engine change, adopted)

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
