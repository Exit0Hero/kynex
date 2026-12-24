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
