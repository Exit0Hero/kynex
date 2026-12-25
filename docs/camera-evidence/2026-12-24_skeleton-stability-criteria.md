# Skeleton stability sprint: frozen criteria (24 Dec 2026)

Written before any production default changes, after the baseline and one exploratory ablation on the physical lunge file
(listed below, so they are development data, not test data).

## What is being changed

A display-only stabiliser (`artifacts/web/src/lib/display-stabiliser.ts`) on the drawing path, before the shipped
DisplaySmoother and trailing limit. It never reaches the tracker, measurements, form checks, red-joint coaching logic or
reports. Steps: limb label continuity (left/right exchange for drawing), spike gate (bounded hold), stretch limit.

## Data

- **Development (tuning allowed):** physical lunge diagnostics of 24 Dec (`lunge1`, patient camera, phone); owner clips
  `poses-own-ex` (9); Drive clips marked `seen` in `map-all.tsv`.
- **Held-out (no tuning; run once per attempt):** Drive clips marked `fresh`; owner neck clips `poses-own-neck` (14);
  every new physical diagnostics file recorded after this date.

## Measures (bench/camera/display-bench.ts; per clip, then the median of per-clip ratios candidate / shipped)

Pixels of the camera image and torso lengths. "Error" is against an offline non-causal robust reference of the raw points
(5-frame median then 5-frame mean), label-agnostic for left/right pairs: a proxy, not annotated ground truth.

## Ship gate (all required on development AND held-out, to turn the stabiliser on by default)

| | Required (candidate / shipped) |
|---|---|
| G1 frames with a jump over 0.25 torso | <= 0.75 |
| G2 left/right leg swaps (clips with >= 3 swaps in shipped) | <= 0.25 |
| G3 limb-length jump p95 (frame to frame) | <= 0.90 |
| G4 moving error vs reference, p95 | <= 1.00 (not worse) |
| G5 moving error vs reference, median | <= 1.05 |
| G6 still error median and still step median | <= 1.05 |
| G7 lag while moving | at most +10 ms |
| G8 synthetic ground truth (display-geometry/synthetic motions): RMS error to the true point | not worse than shipped by more than 5 % in any motion |
| G9 measurement and counting | replay identity 288/288; Drive and owner counts unchanged (the stabiliser is display-only, so any change is a bug) |

## Owner targets (reported as met / not met; not lowered)

Stationary jitter at least 50 % lower than the physical baseline; dynamic jitter at least 30 % lower; substantial reduction
in limb-length variation; under 100 ms visible latency. The baseline is the shipped drawing on the physical lunge file:
still step median 2.82 px / p95 28.7 px; moving step p95 119 px; moving error p95 81.6 px; spike frames 14.2 %; leg swaps
41; limb jump p95 0.163; limb CV 0.279; capture-to-drawn 86 ms median, 121 ms p95 (browser clock, excludes sensor exposure).

At most two attempts against the held-out set. If both fail the ship gate, the stabiliser stays off and this file says why.

## Attempt 1 result (24 Dec 2026): FAILS the ship gate, stays off

Settings: label continuity, spike gate (0.12 torso + 2x predicted motion, hold at most 1 frame, prediction capped at a
quarter torso, accepted if back where it was drawn), whole-body relocation accepted at once (half the tracked joints jump
together), stretch limit 15 % per frame. Development tuning tried and dropped: hold 2 frames, a wider gate, a wider
stretch limit, a parent-coherence allowance, and a lower still-cutoff in the smoother (13-27 % less still step but 15-29 %
more still error).

Ratios vs shipped (median of per-clip ratios; `bench/camera/display-bench.ts`, summary block):

| | Development (60 clips) | Physical lunge file alone | Held-out (59 clips, run once) | Gate |
|---|---|---|---|---|
| G1 jump frames | 1.00 | 0.76 | 0.86 | <= 0.75 FAIL |
| G2 leg swaps (clips with >= 3) | 0.00 (4 clips) | 41 -> 0 | n/a (no clip has 3) | pass |
| G3 limb-length jump p95 | 1.00 | 0.83 | 1.00 | <= 0.90 FAIL on clips without artefacts |
| G4 moving error p95 | 1.03 | 1.07 | 1.02 | <= 1.00 FAIL |
| G5 moving error median | 1.00 | 1.02 | 1.01 | pass |
| G6 still error / still step median | 1.00 / 1.00 | 1.00 / 0.99 | 1.00 / 1.00 | pass |
| G7 lag | +0 ms (p90 +10) | 0 | +0 (p90 +10) | pass |

G8 synthetic ground truth (`bench/camera/display-synthetic.ts`; true points known): with phone-like artefacts (2 % spikes,
leg label swaps of 1-3 frames) error RMS falls from 27 px to 2-9 px in every motion and the worst error from 248 px to
10-181 px; without artefacts it is identical to shipped. Pass.

Reading: most recorded clips have few spikes or swaps, so the stabiliser changes little there (ratios of 1.00), and the
frozen per-clip median ratios cannot reach 0.75. On the phone file it removes all 41 leg swaps and a quarter of the jumps,
but where the body really moves fast it sometimes draws one frame late, which costs 7 % on the moving error p95 against
the proxy reference. The proxy is itself built from the raw points, so it is not ground truth; the frozen gate stands.

Decision: the stabiliser ships OFF (switch `displayStabiliser`, label DT). Test accounts can turn it on with `?camstab=1`
for the phone side-by-side (`?camstab=0` back). One attempt remains.

## Attempt 2 criteria: parts without the spike gate (frozen 24 Dec 2026, before running anything for attempt 2)

The owner did not approve the full candidate because of its fast-motion error, and asked for the parts to be judged
separately. The candidates are the attempt 1 settings with no new tuning: (a) leg/arm label continuity alone, (b) the
stretch limit alone, (c) both. The spike gate is not part of attempt 2.

Data: development as before. Held-out for attempt 2: every physical diagnostics file recorded after this section (the
phone A/B). The Drive "fresh" clips were exposed in attempt 1; they are reported once for the chosen candidate and never
used to choose or tune anything.

Ship gate for a part (all required):

| | Required (candidate / shipped) |
|---|---|
| A1 moving error p95 and median | <= 1.00 and <= 1.02 |
| A2 still error and still step, median | <= 1.02 |
| A3 lag | +0 ms median, at most +10 ms p90 |
| A4 meaningful gain on files with artefacts (shipped has >= 3 leg swaps) | swaps <= 0.25, or limb-length jump p95 <= 0.90 |
| A5 no harm on clean files | every ratio above, and limb-length jump p95, <= 1.02 |
| A6 synthetic ground truth | RMS and p95 not worse than shipped by more than 5 % in any motion |
| A7 swaps checked against video | of the label exchanges the part makes on the phone lunge file, a sample checked on the screen recording: no more than 1 in 10 wrong |
| A8 counting, measurement, coaching | replay identity 288/288 (display only) |

## Inference scheduling criteria (frozen 24 Dec 2026)

Worker inference already exists behind a test switch (off by the owner's 7 Dec decision). A phone A/B (same exercise,
same place, worker vs main thread) passes if: fps >= main-thread fps; capture-to-drawn median and p95 not worse by more
than 10 ms; long tasks per minute lower; no fallback to the main thread; rep counts and detected faults identical in
kind (same reps counted on the same movements). Only then is a default change proposed to the owner; the decision is
theirs.

## Attempt 2 result (24 Dec 2026): no part passes; nothing enters the patient camera

| Part | A1 moving error | A3 lag | A4 gain (phone lunge file) | A5 no harm on clean clips | A6 synthetic truth | Verdict |
|---|---|---|---|---|---|---|
| (a) label continuity | 1.000 (lunge file 1.021) | +0 / p90 +0 | leg swaps 41 -> 1 | FAIL: 8 clips worse by > 2 %, limb-length variation up 10-22 % | pass | fail |
| (b) stretch limit | 1.000 | +0 / p90 +10 | limb jump p95 0.80 | not reached | FAIL: p95 +14 to +29 % | fail |
| (c) both | 1.000 | +0 / p90 +10 | swaps 41 -> 1, limb jump 0.80 | not reached | FAIL: p95 +6 to +9 % (side squats) | fail |

A7, label exchanges checked against the phone's screen recording (`bench/camera/overlay-video.ts`, offset 34.5 s found
from the rep counter, mapping checked on hip and knee positions): 11 moments, 0 where (a) drew a leg where there was none;
at each one the shipped drawing flipped leg colours between frames and in several drew the shins crossed. The side view
cannot show which leg is anatomically left, so (a) is shown to be consistent, not shown to be anatomically right.

Why (a) harms clean clips: it compares the new points only with the previous drawing's motion. Once it exchanges the legs
it can stay exchanged (calf raises: one exchange held for 26 % of the clip), drawing each thigh from one hip to the other
leg's knee. It never checks that a knee stays attached to its own hip. A hip-attachment check is the obvious repair, but
it would be a third attempt and needs the owner's approval first.

## Inference and frame timing (phone lunge file, 24 Dec 2026; PHYSICAL)

- The phone camera delivered 20.5 frames a second; pose detection ran 14.1 times a second and skipped 1,282 of 4,123
  camera frames (31 %).
- Detection on the page's main thread takes 54 ms (median; p90 61) with the GPU. 2,538 of the 2,842 detection runs sit
  inside a browser "long task": the 2,575 long tasks are the detection itself, not other work. Everything after detection
  (guards, smoothing, tracker, drawing) takes 1.6 ms median, 4 ms p90.
- So the skeleton moves 14 times a second over a video moving 20 times a second, and trails it by about 90 ms
  (capture to drawn 86 ms median, 121 ms p95, browser clock).
- Worker inference (test switch) had a defect: a camera frame that arrived while the worker was busy was dropped, not kept
  in the one-frame slot the worker's own contract describes, so with 54 ms detection and a 49 ms camera period it could
  fall to about every other frame. Fixed: the worker now analyses the newest image as soon as it is free (diagnostics event
  `worker-slot`). Main-thread behaviour is unchanged. The phone A/B under the frozen inference criteria decides whether the
  owner is asked to change the default.

## Attempt 3 criteria: hip-anchored leg identity (authorised by the owner 24 Dec 2026; frozen before building)

Scope: leg label identity only, display only (no spike gate, no stretch limit, arms untouched). The flaw to correct:
label continuity compared the new points with the previous drawing, so one exchange was carried forward indefinitely and
could join a hip to the other leg's knee. Design: an exchange follows only a sudden exchange in the model's own labels
between consecutive frames; whenever identity cannot be told (legs overlapping, a leg joint below confidence, a gap or
re-acquisition) the drawing falls back to the model's labels; where the hips are apart (not side-on), each knee must stay
on its own hip's side, which overrides continuity; an exchange is never held longer than 2 s without fresh evidence.

Gate: A1-A8 exactly as for attempt 2, with A5 strengthened: on every clean clip (shipped has no leg swaps), no ratio may
exceed 1.02, clip by clip, not only by median. Fresh validation: physical diagnostics recorded after this section
(lunges for swaps; squats and calf raises as clean movements), plus the phone lunge file, which keeps its development
role. The Drive held-out clips are not used. Measurement: the tracker never sees display identity; if the engine's own
leg identity is in doubt, that is for the engine's existing guards, not this display change.

## Performance sprint criteria (frozen 24 Dec 2026)

Every change below is judged by a phone A/B with diagnostics, same place and light, and is proposed for patients only if:
P1 analysed frames per second up, or equal with lower latency; P2 capture-to-drawn median and p95 not worse by more than
5 ms; P3 no fallback, no crash, no stall over a 5-minute session; P4 inference time in the last minute of a 5-minute
session within 15 % of the first minute (sustained, thermal); P5 counting and fault detection the same on the same
movements (replayed diagnostics where the change is upstream of the tracker); P6 the owner's decision for any default.
Browsers cannot read the phone's temperature; P4 is the proxy.

## Attempt 3 development result (24 Dec 2026): passes on development data; awaiting fresh validation

`artifacts/web/src/lib/display-leg-identity.ts`, behind the test switch `displayLegIdentity` (LI, off; `?camlegs=1`).
Development changes inside attempt 3, each from a development-clip failure: (1) the hip rule first decided labels
outright and wrongly overrode correct labels in two angled lunges, where a front knee crosses the hip line on screen; it is
now a veto only (it can refuse an exchange that would cross the thighs, never create one). (2) A label jump was counted
while the knees overlapped; evidence now counts only when knees and ankles are apart in both frames. A stricter test (both
labels must move) was tried and dropped (it cost corrections on the phone file and helped no clean clip).

| | Result (development, 60 clips) | Gate |
|---|---|---|
| A1 moving error p95 / median (median of per-clip ratios) | 1.000 / 1.000 (phone lunge file 1.021 / 1.00) | pass |
| A2 still error / still step | 1.000 / 1.000 | pass |
| A3 lag | +0 ms, p90 +0 | pass |
| A4 phone lunge file | leg swaps 41 -> 8 (0.20) | pass |
| A5 clean clips, clip by clip | 53 clean clips, none worse than 1.02 on any measure | pass |
| A6 synthetic ground truth | never worse; with artefacts p95 8.0 -> 7.5 px (front squat), 5.5 -> 4.6 (still) | pass |
| A7 video check | 14 exchange moments on the screen recording: no leg drawn where there was none; 1 single-frame colour flip | pass |
| A8 counting | display only; replay identity unchanged (tracker never sees it) | pass |

Open: on two artefact clips (Drive lunges 6 and 12) limb-length variation rises 10-20 % while swaps fall; the phone lunge
file's moving-error p95 rises 2 %. Fresh physical validation decides; until then the switch stays off.

## Attempt 3 fresh phone session (24 Dec 2026, 8:58–9:02 pm; PHYSICAL)

Owner's phone, test account, leg identity ON (`?camlegs=1`), worker off, 30 fps off, diagnostics on. Session: forward
lunge 20, calf raise 10, squat 10, screen-recorded. Only the squat diagnostics file was saved, so the lunge and calf
raise parts can only be checked against the screen recording.

| Check | Result |
|---|---|
| Clean movement preserved (squat, front view, 345 frames) | Leg identity never changed which leg was drawn (0 frames). 10/10 reps counted. **Pass.** |
| Lunge, video check (every half second, ~100 frames while lunging) | No frame shows a leg drawn on the wrong leg. 20/20 reps counted (10 left, 10 right), no false form flags. A single-frame flip between samples cannot be ruled out at this rate. |
| Lunge swap count before vs after on the same reps | **Not measurable**: no lunge diagnostics file. The same-rep comparison remains the development one (lunge1: 41 → 8 drawn swaps). |
| Calf raise | 10/10 counted, one "knee bending" flag, camera lost the patient once (4 s). |
| Timing (squat, main thread) | Camera 20.0 fps (exposure 50 ms again), model 56 ms median, 13.4 fps analysed, camera-to-skeleton 89 ms median (p95 125). Same as the morning lunge file: the morning figures are reproducible. |

Physical comparison with the production drawing: `data/diag-2026-12-24/lunge-before-after-production-vs-legidentity.mp4`
(private, not committed). Left is the morning session (production drawing), right is this session (leg identity), both
mid-lunge, 30 s each. They are different reps, so this is a visual impression, not a measurement. The measured same-rep
comparison is `lunge1-attempt3-side-by-side.mp4`.

**Status:** leg identity stays a test-account switch (off by default). The fresh evidence shows no harm and no visible
wrong-leg drawing, but the frozen per-clip swap measure (A5) could not be repeated on fresh lunges. Turning it on for
everyone needs the owner's decision.

Not received: worker phone test, 30 fps phone test, the combined test and the five-minute sustained run. P1–P6 remain
unmeasured on the phone, so the worker and 30 fps switches stay off.

## Performance A/B, first round (24 Dec 2026, 9:32–9:39 pm; PHYSICAL): the worker never ran

Owner's phone, test account, plan = 10 squats only, diagnostics on, leg identity on, same spot and light. Four files.

| File (UTC) | Asked | Ran on | Camera | Analysed fps | Model ms (p50/p90) | Capture → drawn ms (p50/p95) | Reps |
|---|---|---|---|---|---|---|---|
| 16:02:55 | normal | main thread | 19.6 fps | 13.6 | 54 / 61 | 88 / 121 | 10/10 |
| 16:04:44 | 30 fps request (granted) | main thread | 19.6 fps | 13.7 | 54 / 60 | 86 / 125 | 10/10 |
| 16:06:53 | 30 fps request (granted) | main thread | 19.6 fps | 13.5 | 55 / 62 | 88 / 122 | 10/10 |
| 16:09:35 run 1 | 30 fps request (granted) | main thread | 19.7 fps | 14.8 | 52 / 61 | 77 / 116 | 10/10 |
| 16:09:35 run 2 | 30 fps request (granted) | main thread | 20.0 fps | 13.8 | 54 / 60 | 85 / 122 | 10/10 |

**Worker: no result.** No file ran on the worker. Cause found: the laptop served the app in development mode, where the
pose worker cannot load (it must be a classic script, which only the built app makes; vite.config.ts `worker.format`).
The worker failed to start and the camera quietly used the main thread. Patients get the built app, so this is a test-setup
fault, not a production fault. Fixes: the laptop now serves the built app (`KYNEX_WEB=built`), where the worker starts
in about 0.3 s (GPU and CPU, headless Chrome, INTEGRATION). A new diagnostics event, `worker-unavailable`, records any
run where the worker was requested but did not start.

**30 fps request: no effect on this phone.** The phone accepted the request ("granted") but still delivered 19.6–20.0
fps, with the exposure fixed at 50 ms (ISO 50). One run looked better (14.8 fps, 77 ms), the other three matched the
normal run, so that is run-to-run variation. P1 not met (no reliable gain). No harm: camera started every time, reps
10/10. It stays off. The camera's own exposure choice, not the app's request, sets the 20 fps limit; a manual exposure
limit would be a separate experiment with its own criteria.

## Performance A/B, second round: worker on the built app (24 Dec 2026, 9:51–9:53 pm; PHYSICAL)

Same phone, spot, light and plan; laptop serving the built app. Both runs report `worker-gpu`, no fallback, no
`worker-unavailable`. First 15 frames of each run (start-up) left out of every figure.

| | Normal (16:02) | Worker (16:22) | Worker + 30 fps (16:23) |
|---|---|---|---|
| Analysed frames / s | 13.9 | **15.4** | 15.3 |
| Camera delivered | 19.6 fps | 20.0 fps | 20.0 fps (30 asked, granted) |
| Model time p50 / p90 | 54 / 61 ms | 59 / 69 ms | 59 / 69 ms |
| Long main-thread tasks | 14.1 / s | **0.1 / s** | 0.1 / s |
| Camera → skeleton drawn p50 / p95 | 84 / 121 ms (measured) | **≈ 96 / 149 ms (estimated)** | ≈ 102 / 153 ms (estimated) |
| Reps | 10/10 | 10/10 | 10/10 |
| Length | 33 s | 61 s | 42 s |

How the worker delay was estimated: the worker records the camera time only for frames it takes straight from the camera
(10 % of frames). The other 90 % come from the newest-frame slot and carry no camera time. For those, the age is taken
from the last camera callback before the frame was sent, plus the measured camera-to-callback time of the direct
frames (11–15 ms). This is an estimate, not a measurement.

**Against the frozen criteria:**
- **P1 pass:** 11 % more frames analysed.
- **P2 fail (estimated):** the skeleton is about 12 ms later at the median and about 28 ms later at p95, more than the
  5 ms allowed. Cause: when the worker becomes free between camera frames, the slot frame it picks up has already
  waited up to one camera interval (50 ms). The main thread analyses a frame the moment it arrives or skips it.
- **P3, P4: not measured.** Runs were 42–61 s, not 5 minutes. No fallback or crash was seen.
- **P5 pass:** counting unchanged.
- **30 fps on top of the worker adds nothing:** the camera still gives 20 fps.

**Decision: the worker stays off.** It clearly frees the main thread (screen and touch stay responsive), but the skeleton
lags slightly more. A candidate for a later attempt: send the slot frame only if it is still fresh (for example, less
than 20 ms old), otherwise wait for the next camera frame. That needs its own frozen criteria and a phone test. Separate
small follow-up: record the camera time for slot frames too, so the worker delay can be measured instead of estimated.

## Worker attempt 2: freshness-aware scheduling (authorised by the owner 24 Dec 2026; frozen before building)

Problem (phone A/B above): the worker's one-frame slot sends a picture that may already be up to one camera interval old,
and 90 % of worker frames carry no camera time, so the delay could only be estimated.

Changes, all on the worker path only (the main-thread path and the fallback to it are unchanged):
1. **Every frame keeps its own camera time.** The camera picture is taken as a frame handle in the camera callback, with
   that callback's capture time, and that exact handle is what the worker analyses. Before, the slot frame was taken from
   the video at send time, with no time.
2. **Freshness limit, frozen at 40 ms.** When the worker becomes free and a picture is waiting, it is sent only if it is
   at most 40 ms old (camera time to now). Otherwise it is thrown away and the worker takes the next camera picture.
   A replaced or thrown-away picture is closed at once, so no stale frame ever queues.
3. Transfer stays zero-copy (frame handle transferred to the worker, not an image copy). The time from handing a frame to
   the worker until its result comes back, minus the model time, is recorded per frame, so transfer overhead is measured.
4. Diagnostics record, for every frame: camera time, send time, model time and drawn time; slot frames sent and slot
   frames thrown away as too old.

Why 40 ms: a simulation driven by the phone's own measured camera callback times and worker service times (24 Dec
worker file, development data) reproduced the measured slot result (15.7 fps, 98 / 143 ms against 15.4, ~96 / ~149
measured). In that simulation: slot 15.7 fps, 98 / 143 ms; never using the slot 10.8 fps, 75 / 112 ms; 40 ms limit
14.0 fps, 82 / 116 ms; 30 ms 13.2 fps, 78 / 112 ms; 50 ms 14.7 fps, 87 / 121 ms. The main thread measured 13.9 fps,
84 / 121 ms. Only limits of about 40 ms are predicted to meet both P1 and P2. The value is fixed now and not changed
after the phone test.

Gate: P1-P5 unchanged (P1 analysed frames per second up, or equal with lower latency; P2 capture-to-drawn median and p95
not worse than the main thread by more than 5 ms; P3 no fallback, crash or stall over 5 minutes; P4 last-minute model
time within 15 % of the first minute; P5 counting unchanged). Added, not loosened: **W1** a camera time on at least 95 %
of worker frames, so P2 is measured, not estimated. Phone data: a main-thread run and a worker run, back to back, same
spot and light, plus a 5-minute worker run on the patient camera. One attempt; if it fails, the worker stays off.

Leg identity: remaining fresh validation uses the attempt 3 gate unchanged (A1-A8, A5 clip by clip), on physical
diagnostics recorded after its criteria: the 24 Dec evening squat files (clean) and a fresh lunge and calf raise file
with diagnostics saved (lunges for swaps, A4; calf raises clean, A5), plus a screen-recording check of its exchanges (A7).

### Worker attempt 2: built and checked on the laptop (INTEGRATION, not phone evidence)

Real app (built web, separate test copy and database), recorded squat video as the camera, laptop GPU, 45 s each:
worker run `worker-gpu`, a camera time on 950 of 950 frames (W1 100 %, was 10 %), slot used 51 times with picture age
median 12 ms (max 24), 1 picture thrown away as too old, no fallback, no stall; reps equal to the main-thread run (5 and 5
in the same 45 s). The laptop is far faster than the phone (25 ms model time), so its speeds say nothing about P1/P2.
Unit tests WS1-WS5 (worker-slot.test.ts). The phone A/B and the 5-minute run decide.

## Worker attempt 2 and leg identity: phone result (24 Dec 2026, 10:36–10:39 pm; PHYSICAL)

What was recorded: one page session on the new worker (link `?camworker=1&camlegs=1&camdiag=1`): calf raises (136 s,
stopped at 6 of 15) then forward lunges (87 s, stopped at 20; the plan said 30 per side, my error), screen-recorded.
**No main-thread run was recorded in this round**, so the comparison below uses the main-thread squat runs from the
same spot and evening, about an hour earlier. That is not the controlled same-movement A/B the criteria ask for.

### Worker attempt 2: FAILS; the worker stays off

| | Main thread (squats, 16:02) | Worker attempt 1 (squats, 16:22) | **Worker attempt 2 (calf raise / lunge)** |
|---|---|---|---|
| Analysed frames / s | 13.9 | 15.4 | **13.4 / 12.9** |
| Model time p50 / p90 | 54 / 61 ms | 59 / 69 ms | 62 / 73, 63 / 74 ms |
| Camera time recorded (W1) | 100 % | 10 % | **100 % (pass)** |
| Camera → skeleton drawn p50 / p95 | 84 / 121 ms | ≈ 96 / 149 ms (estimated) | **87 / 127, 89 / 127 ms (measured)** |
| Long main-thread tasks | 14.1 / s | 0.1 / s | 0.1 / s, 0.0 / s |
| Waiting pictures sent / thrown away as too old | – | – | 908 / 761, 546 / 522 |

- **P1 fail:** fewer frames analysed than the main thread (13.4 and 12.9 against 13.9), and the delay is not lower.
- **P2 fail (narrowly):** median 3–5 ms later (allowed), p95 6 ms later (5 allowed).
- **P3 partial:** 247 s of continuous worker use (not 5 minutes). No fallback, crash or stall (largest gap 210 ms).
- **P4 partial pass:** model time +3.7 % from the first minute to the last (allowed 15 %), over 4.1 minutes.
- **W1 pass:** every frame now carries its camera time, so the delay is measured.
- Freshness worked as designed: about half of the waiting pictures were too old and were thrown away. The trade-off
  turned out worse than the simulation predicted, partly because the model ran slower this round (62–63 ms against
  59 ms earlier, after hours of testing). The simulation assumed 59 ms.

Decision: the one authorised attempt fails P1 and P2, so the worker stays off. The fresh-frame scheduling, camera times
and slot diagnostics stay in the code (worker path only, test switch only). Clear, repeatable benefit: the main thread is
almost never blocked (14 → 0.1 long tasks a second).

### Leg identity, fresh validation: PASSES the frozen attempt 3 gate

Fresh physical files recorded after its criteria: lunges (20 reps, artefact clip) and calf raises plus 8 squat runs
(clean clips), all from 24 Dec evening. Bench: `display-bench.ts`, candidate `{gate:false, stretch:false,
hipAnchored:true}` exactly as frozen.

| Check | Result |
|---|---|
| A1 moving error (median per-clip ratio) | p95 1.000, median 1.000: pass |
| A2 still error and step | 1.000: pass |
| A3 lag | +0 ms median, +0 ms p90: pass |
| A4 gain on the artefact clip (fresh lunges) | drawn leg swaps 15 → 3 (0.20; required ≤ 0.25): **pass** |
| A5 no harm on clean clips, clip by clip | all 9 clean clips identical to the current drawing (every ratio 1.000): **pass** |
| A6 synthetic | unchanged code, passed in development: pass |
| A7 video check | 7 exchange moments on the fresh lunge recording, 3 frames each (21 frames): no leg drawn away from the real legs. Same standard as the development check. The recording's resolution does not allow every left/right colour to be confirmed independently. |
| A8 counting, measurement, coaching | display only; the tracker never sees it: pass |

Private side-by-side: `data/diag-2026-12-24-fresh/lunge-fresh-exchanges-side-by-side.mp4` (not committed).

**Leg identity meets its frozen gate on development and fresh data.** It may be proposed for activation. Turning it on
for patients is the owner's decision (P6) and has not been done.
