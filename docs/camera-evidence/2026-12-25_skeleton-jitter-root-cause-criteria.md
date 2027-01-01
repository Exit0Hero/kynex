# Skeleton jitter: root cause and frozen fix criteria (25 Dec 2026)

Owner instruction (25 Dec): fix skeleton jitter first. Reproduce it, quantify it, find the root cause, and show a
measured before-and-after on identical recordings. Identity remains a documented **safety blocker** (see
`2026-12-25_identity-p0-investigation.md`). No safeguard is weakened: two-person detection stays on.

## What earlier work did not cover (checked before starting)

- **Every earlier skeleton benchmark ran on one-person landmarks** (`poses-np1`, `poses-gpu-full`: `numPoses 1`):
  - the 22 Dec body-scale smoother and noise-band attempts (both closed);
  - the 24 Dec stabiliser (closed);
  - the "-50 % jitter" figure for the shipped smoother.
- **The patient camera runs two-person mode** (`numPoses 2`, the identity safeguard). Its skeleton was never measured on
  recorded video.
- **What MediaPipe does differently (SOURCE: MediaPipe pose graph):**
  - In VIDEO mode it follows the body from the previous frame's landmarks only when the previous frame found
    `numPoses` people. With `numPoses 2` and one person in view, the person detector re-crops the body on every frame.
  - MediaPipe's own landmark smoothing is off whenever `numPoses > 1`.
  - Known since the register (section 2) as a **speed** cost; its effect on the skeleton was never measured.

## Reproduction (RECORDED VIDEO, identical frames)

- **Data:**
  - all 95 Drive clips plus the owner's 9 exercise clips (first 40 s);
  - extracted twice on the same laptop GPU, same model file, same frames: `numPoses 1` and `numPoses 2`.
  - Local only: `data/jitter-2026-12-25/{np1,np2}`.
- **Tool:** `bench/camera/jitter-pair.ts` runs both through the app's drawing path (PoseIntegrity → DisplaySmoother →
  trailing limit) and measures in torso lengths:
  - **still jitter:** frame-to-frame movement while the body is still;
  - **moving jerk:** second difference while moving, so steady motion cancels and only shake remains;
  - **limb-length variation.**
- **Results:** `bench/results/2026-12-25-jitter/`.

## Candidate fix, attempt 1 (frozen before it is run on any recording)

- **What:** a drawing-only filter, `BodyScaleDisplaySmoother` (`lib/motion-experimental/src/filters.ts`).
- **It restores the smoothing MediaPipe applies in one-person mode,** with MediaPipe's own published settings, not
  tuned on our data:
  - one-euro filter, minimum cutoff 0.05 Hz, beta 80, derivative cutoff 1 Hz;
  - speed measured in body sizes per second (object scale = mean of the landmark box's width and height).
- **What stays as today:**
  - visibility is not smoothed (a hidden joint is never drawn longer than today);
  - unusable or suspect joints reset;
  - re-acquisition resets;
  - the trailing limit still applies.
- **What it never touches:** counting, angles, form checks or reports (display only).
- **Switch:** `bodyScaleDisplay`, off until it passes.

## Data split

- **Development:** Drive clips marked `seen` in `map-all.tsv`.
- **Held-out:** `fresh` clips and the owner's 9 clips. Run once, never used to choose anything.

## Acceptance criteria (all required on development AND held-out; candidate vs shipped, both on two-person landmarks)

| | Measure (median of per-clip ratios unless stated) | Required |
|---|---|---|
| J1 | still jitter, median | ≤ 0.50 (owner target: −50 %) |
| J2 | moving jerk, median | ≤ 0.70 (owner target: −30 %) |
| J3 | lag while moving (shift against the raw two-person points' centred mean that minimises error) | median ≤ +10 ms, p90 ≤ +20 ms |
| J4 | accuracy against **independent landmarks of the same frames** (5-frame centred mean of the one-person points), moving frames | median ratio ≤ 1.00, p95 ratio ≤ 1.05 |
| J5 | synthetic ground truth (`display-synthetic.ts`, noise set to the measured two-person still jitter) | RMS and p95 error not worse than shipped by > 5 % in any motion |
| J6 | counting and measurement | identical (display only): labelled benchmark 29 / 36 unchanged |

**Reported, not required:** candidate on two-person landmarks against shipped on one-person landmarks.

**At most two attempts.** If both fail, the switch stays off, and this file says why.

**If it passes:**
- the switch goes on for test accounts with a test link;
- turning it on for patients is the owner's decision, after a short phone look.

## Result (25 Dec 2026)

### Root cause confirmed (RECORDED VIDEO; 93 clips with a still or moving body, identical frames, same GPU)

What the patient camera draws today (two-person mode) against the same recordings in one-person mode, both through
the shipped drawing path. Median of per-clip ratios, torso lengths. Raw rows: `bench/results/2026-12-25-jitter/attempt1.txt`.

| | Development (45) | Held-out (48) |
|---|---|---|
| Still jitter | **1.74×** | **2.27×** |
| Still jitter, worst 5 % | 1.27× | 1.70× |
| Moving shake (jerk) | **1.94×** | **2.28×** |
| Moving shake, worst 5 % | 1.41× | 1.82× |
| Distance from the one-person points | 2.3× | 3.1× |
| Limb-length variation | 1.00× | 1.04× |

- **The extra jitter comes from the model's input crop**, not from our filtering, drawing or measurement code: the
  same frames give a steadier skeleton when the model is allowed to follow the body.
- **The shipped drawing smoother does not remove it.**
- **Rep counts:** first 40 s of each clip, paired. One-person mode gives exact 27 / 36 with total error 23;
  two-person mode gives 27 / 36 with total error 26. Two clips differ: squat-12 (2 against 0, label 3) and squat-3
  (5 against 4, label 6). Indicative only (truncated clips).

> **Correction, 2 Jan 2027** (`bench/results/2027-01-01-extraction-integrity/AUDIT.md`): squat-12's 2 reps in one-person mode came from another video's pictures; with its own it counts 0. The 40-second totals are 25 (one person) against 26 (two). The full-length totals used for the decision (24 against 25) are unchanged.


### Attempt 1 (MediaPipe's own smoothing settings, drawing only): FAILS. Switch not added; nothing wired

| | Development | Held-out | Required |
|---|---|---|---|
| J1 still jitter | 1.15 | 1.16 | ≤ 0.50 FAIL |
| J2 moving jerk | 1.12 | 1.02 | ≤ 0.70 FAIL |
| J3 lag | +0 / p90 +0 ms | +0 / p90 +5 ms | pass |
| J4 accuracy | 1.02 / 1.00 | 1.01 / 1.00 | median FAIL (dev), p95 pass |
| J5 synthetic truth | still +20 % RMS | | FAIL |
| J6 counting | display only, unchanged | | pass |

- **Why it fails:** MediaPipe's settings assume its own steadier crop at a higher frame rate. At two-person noise
  levels (~14 fps) the filter reads the noise as movement and opens up.
- **What no drawing filter can fix:** the two-person points sit 2–3× further from the one-person points on average,
  a slow offset that smoothing cannot remove. This is consistent with every earlier filter attempt failing.
- **Note on exposure:** the held-out clips were exposed by this run (and by one partial preview run of the same
  frozen candidate).

### Decision needed from the owner before attempt 2

- **Every remaining fix that keeps two-person detection is outside what was allowed today:**
  - a second detector (NanoDet: paused by the owner);
  - periodic two-person checks (closed family P8–P10, failed on blind time);
  - more filtering (shown above not to reach the target).
- **The fix that removes the cause is one-person mode** (the original app's setting): skeleton about 2× steadier,
  and 10 ms faster per frame on the laptop (22 ms on the phone).
- **But it removes the two-person check.** In the identity composites that check prevents 6–16 wrong-person frames
  during a fast walk-past. It does not help, and is worse, when someone stands close.
- **The identity issue remains an open safety blocker either way.**

## One-person mode trial (owner decision 25 Dec 2026: "Test one-person mode"). Frozen before building or measuring

- **What:** the existing switch `twoPersonDetection` set off for test accounts only, with test link `?cam1p=1` (and
  `?cam1p=0` back). This is exactly the original app's model setting.
- **Unchanged:**
  - the identity guard (SubjectContinuity, `multiple: "withhold"`), PoseIntegrity, the smoothers, counting and drawing;
  - patients keep two-person mode until the owner decides.
- **The jitter gain on recordings is already measured above** (about 2×, development and held-out), so it is not used
  as the validation. The **independent validation** is new data: O2 to O4.

| | Measure | Required |
|---|---|---|
| O1 | Skeleton on recordings (reported, already measured) | still jitter and moving shake lower on both splits |
| O2 | Rep counts, **full-length** labelled clips (36) and negatives (13), extracted both ways on the same GPU | exact count ≥ two-person; total error ≤ two-person; no false full reps on negatives |
| O3 | Identity cost: composite clips replayed one-person **with** the guard (replay mode V = −4) | reported against current and upstream; never worse than upstream (one-person without guard) on any clip |
| O4 | **Phone (PHYSICAL, independent):** the phone page runs both modes on the live camera, 20 s standing still and 10 squats each, same place | on-device still jitter one-person ≤ 0.60× two-person; moving shake ≤ 0.70×; squats counted ≥ two-person; frame time not worse |
| O5 | `pnpm check` | passes |

**If O2, O4 and O5 pass, and O3 is reported,** the owner decides whether patients get one-person mode.
**Two attempts maximum.**

### One-person trial results so far (25 Dec 2026)

- **O1 skeleton (RECORDED VIDEO, measured before the trial):**
  - still jitter about 1.7× (development) and 2.3× (held-out) lower;
  - moving shake about 1.9× and 2.3× lower.
- **O2 rep counts, full-length clips, same GPU (RECORDED VIDEO): PASS.**
  - Results: `bench/results/2026-12-25-jitter/counts-np{1,2}.md`.
  - **One-person:** exact 28 / 36, total error **24**.
  - **Two-person:** exact 28 / 36, total error **25**.
  - **Negatives:** 0 false full reps on all 13, both modes.
  - **Clips that differ:**
    - squat-3 (label 6): 5 against 4;
    - two unlabelled clips count more in one-person mode: glute-bridges-11 (2 against 0) and lunges-6 (1 against 0).
  - **Note on the benchmark:** on this GPU two-person mode gives 28 / 36, not 29 / 36. squat-3 is sensitive to the
    landmark extraction, as recorded on 22 Dec.
- **O3 identity cost (composites; `bench/results/2026-12-25-jitter/one-person-identity.txt`): reported.**
  - **Against the original app,** one-person with our guard is never worse on any clip, and better on 4 (larger A
    19 against 34, overlap B 37 against 47, substitution A 105 against 109, B 105 against 107).
  - **Against today's camera:**
    - **worse:** fast walk-past, 6 / 16 wrong frames against 0; slow walk-past by a same-size person, 33 / 29 against 0;
    - **better:** someone standing close, same-exercise neighbour 0 against 73 wrong frames and **0 against 3 wrong
      reps**; overlap A 27 against 51; overlap B 37 against 76.
    - **Wrong frames outside substitution:** 196 against 248. Reps involving the wrong person: 1 against 4.
- **O4 phone:** waiting for the owner's run (`?order=full1,full2,full1,full2&script=jitter&sustain=0`). The dry run on
  the laptop with a fake camera works.
- **O5:** `pnpm check` passes.
- **O4 phone (PHYSICAL), owner's run 25 Dec 2026: PASS.**
  - Like-for-like GPU parts: still jitter **0.14×**, moving shake **0.27×**.
  - Squats 9 and 10 against 8.
  - Frame time 33 against 56 ms; capture-to-result 39 against 82 ms.
  - Part 4 fell back to the processor and is excluded from the comparison.
  - Details: `bench/results/2026-12-25-jitter/phone-one-person.md`.

**Trial verdict:**
- O2, O4 and O5 pass; O1 and O3 are reported.
- One-person mode is validated for skeleton stability and speed, with no loss in rep counting.
- **Patient default is the owner's decision.** It trades today's walk-past protection for better behaviour when
  someone stands close, and the identity blocker stays open either way.

## Owner decision (26 Dec 2026): "Yes, switch patients"

- **Change:** `EXPERIMENTAL_SWITCHES.twoPersonDetection` is now false, so every patient runs MediaPipe in one-person
  mode. Test accounts can restore two-person mode with `?cam1p=0`.
- **Unchanged:** the identity guard, PoseIntegrity, the smoothers, counting and drawing.
- **Known trade-off, accepted by the owner:** no instant check for a person walking past.
- **Identity remains an open safety blocker** (`2026-12-25_identity-p0-investigation.md`).
