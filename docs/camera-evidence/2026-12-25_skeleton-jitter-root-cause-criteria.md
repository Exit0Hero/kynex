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
