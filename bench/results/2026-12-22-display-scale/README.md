# Laptop baseline reproduction, skeleton-bench correction, body-scale display smoother (22 Dec 2026)

Evidence tiers: RECORDED VIDEO (owner's Drive clips: web/stock demonstrations, not patients) and SIMULATED. Nothing here
is PHYSICAL or CLINICAL. **No app behaviour changed in this checkpoint.**

## Environment (first run on the owner's laptop)

Windows 11, Intel Core Ultra 9 290HX Plus (24 cores), 64 GB RAM, RTX 5070 Ti Laptop GPU (driver 591.91; not used here:
MediaPipe extraction is the app's CPU WASM path). Node 22.24.0, pnpm 10.20.0, Chrome (headless, `--disable-gpu`),
ffmpeg 9.1. `pnpm install --frozen-lockfile` and `pnpm check` (typecheck, every package's tests, web + API build) pass;
bench tests 11/11, bench typecheck pass.

## Dataset on the laptop

The owner's Drive download holds **95 videos, 1.89 GB, no byte-identical duplicates** (SHA-256 of every file). 50 match
`2026-12-20-drive-dataset/inventory.tsv` hash for hash; the other 45 are the larger files earlier sessions could not
transfer (this includes the held-out squats and the calf-raise negatives, which earlier sessions had evaluated from
another copy). The private inventory (hash, resolution, frame rate, duration, path) is kept outside git. All 95 were
extracted once with `extract-batch.mjs` (MediaPipe Full, 15 fps, numPoses 1, fresh landmarker per video), six shards in
parallel (detector timings in those files are therefore not valid latency measurements).

## Counting baseline reproduces (`counts-laptop-reproduction.md`)

Patient-faithful `eval-videos.ts` on the 36 labelled clips (`labels.tsv`, `map.tsv` + `map-neg.tsv`): **exact 27/36,
total |count error| 29**. 35 of 36 labelled clips give the same count as `2026-12-21-checkpoint/counts-patient-faithful.md`;
all 13 calf-raise negatives stay at 0. The one difference: held-out **squat (3)** (two people squatting side by side)
counts **5 of 6 here vs 6 of 6** committed. Its landmarks come from a different copy/decoder of the file, so this is
extraction sensitivity on the hardest two-person clip, not an engine change. Counts are clip totals; no event-level
precision/recall exists because there are still **no independent time-stamped (human) rep annotations**
(`bench/src/recorded-events.ts` correctly refuses non-human labels).

## Skeleton bench correction (`skeleton-stability.ts`)

1. **Like-with-like points.** The raw track counted points with visibility >= 0.5, the drawn track points >= 0.3, so
   noisy 0.3-0.5 points existed only in "drawn". On the first 22 clips this made the drawn skeleton look *spikier*
   than raw (1.2 % -> 2.5 % spike frames) and limb lengths *less* stable (CV 0.155 -> 0.245). With matched points both
   are unchanged by the smoother (1.5 % -> 1.5 %, 0.155 -> 0.156). Earlier stability numbers (21 Dec: 0.0141 -> 0.0086
   on 65 clips) were measured with the mismatch; jitter itself was only mildly affected.
2. **Sub-frame delay** (0.05-frame steps, linear interpolation) alongside the old whole-frame delay, which reported
   0 ms for most clips at 15 fps.
3. **Limb-length stability**: median over 8 limb segments of the coefficient of variation of drawn length (torso
   units). Foreshortening also changes length, so it is compared drawn vs raw on the same clip.
4. A per-clip JSON next to every report, and `compare-stability.mjs` to compare two runs overall, by split and by
   subject size.

Shipped smoother, 90 clips with >= 30 person frames: median jitter **0.0116 -> 0.0061 torso lengths (-50 %)**, sub-frame
delay while moving median **3 ms**, p90 17 ms, max 30 ms; limb CV 0.117 -> 0.118; spike frames 0 % -> 0 % (median).
Jitter reduction depends on subject size: 55 % for the larger-torso half of clips, 42 % for the smaller half.

## Candidate: body-scale display thresholds (`display-scale-candidate.ts`, offline only)

Hypothesis: the drawing filter's fixed thresholds (stationary band 0.007, follow speed 0.045/s) are in raw normalised
image units, and x is treated like y although a landscape x unit spans `aspect` times more pixels. A far subject's real
movement therefore stays in the "still" band (lag), a near subject's noise leaves it (jitter). The candidate multiplies
displacement and speed by T0/torso (and the aspect ratio for x) before they set the cutoff; T0 = 0.25, factor clamped.
Variants fixed before the full run: **A** factor 0.4-2.5; **B** factor 0.4-1 (never smooths less than now).

Acceptance criteria, frozen before the full run (all required, on both the 46 "seen" and the 44 "fresh" clips):
drawn jitter median <= 0.95x shipped; at most 10 % of clips with > 2 % more jitter; sub-frame delay median and p90 at
most 5 ms worse; limb CV and spike frames not worse; synthetic maximum trailing at most 1 px worse.
(Caveat: 19 fresh clips were seen in a partial trial run before the criteria were written.)

### Synthetic ground truth (`synthetic.md`, `display-scale-synthetic.mjs`)

Confirms the mechanism. RMS error to the true wrist, 960-px-high preview: far subject (torso 0.12) moving in a
landscape frame 3.3-4.5 px shipped -> 2.2-2.9 px with A; near subject (torso 0.45) still 6.5-7.8 px -> 4.8-5.3 px with
A and B; typical phone framing (portrait, torso 0.25) still 3.3 -> 2.9 px, moving about 0.1 px worse. A adds
0.15-0.25 px of still jitter for far subjects. Maximum trailing for a near, fast wrist (portrait, 30 fps) rises
28.8 -> 30.4 px (fails the 1 px limit).

### Recorded video (`comparison.txt`)

| | A vs shipped | B vs shipped |
|---|---|---|
| drawn jitter ratio, median (<= 0.95 needed) | 1.000 | 0.994 |
| clips with > 2 % more jitter | 24 of 90 | 0 |
| larger-torso half: jitter ratio median / p10 | 0.989 / 0.837 | 0.963 / 0.837 |
| sub-frame delay p90 (larger-torso half) | 17 -> 23 ms | 17 -> 27 ms |
| limb CV, spike frames | unchanged | unchanged |

**Decision: both rejected, nothing activated.** The benefit is real but confined to close-up subjects (4-16 % less
jitter), the median is unchanged, A makes 24 clips shakier, and B buys its gain with up to 10 ms more delay at p90.
At these settings body-scale normalisation moves along the existing jitter/lag curve rather than beating it.
A future attempt (second and last under the two-attempt rule) would need a mechanism that lowers jitter without
lowering the cutoff while moving, e.g. joint-specific noise estimates, and should be judged with the same criteria.

## Attempt 2 (last under the two-attempt rule): per-joint noise band (`display-noise-candidate.ts`, offline only)

Hypothesis: the shipped filter opens its cutoff for any step above 0.007, so joints whose landmark noise exceeds that
(wrists, ankles, poorly lit limbs) pass noise through. The candidate estimates each joint-axis's noise online from the
raw input's second difference (clipped exponential mean) and starts the still band at max(0.007, 2.5 x noise). Clean
joints keep the shipped behaviour exactly; no prediction or gap fill. K = 2.5 and the same criteria as attempt 1 were
fixed before running.

- Synthetic (`synthetic.md`, column "noise band"): still jitter improves in most framings (portrait, torso 0.25:
  3.26 -> 2.86 px), but fast movement suffers: far subject, fast wrist, 15 fps, maximum trailing 10.0 -> 12.2 px
  (landscape) and 7.6 -> 11.0 px (portrait), RMS 3.43 -> 4.43 px. Real fast motion also has large second
  differences, inflating the noise estimate and widening the band. **Fails the 1 px trailing limit.**
- Recorded video (`comparison-noise.txt`, `stability-candidate-noise.md`, 90 clips): band wider than 0.007 on 11.9 %
  of axis updates; drawn jitter ratio median **1.000** (p10 0.940), no clip shakier, sub-frame delay median 3 -> 7 ms,
  p90 17 -> 17 ms; limb CV and spikes unchanged. **Fails the <= 0.95 jitter criterion.**

**Decision: rejected; display smoothing work under this item is closed (two attempts used).** Across both attempts
the shipped DisplaySmoother sits close to the best jitter/lag point these single-joint filter changes can reach on
this data: about 50 % jitter reduction at about 3 ms median delay. Further skeleton gains need a different lever
(better landmarks, e.g. model or input resolution, or a physically validated latency budget that allows more delay),
not more tuning of this filter.

## Reproduce

```
node bench/camera/extract-batch.mjs            # LIST, OUT, FPS=15, NUM_POSES=1, PLAYWRIGHT_DIR, CHROME
node bench/camera/eval-videos.ts <poses> <map.tsv+map-neg.tsv> counts.md bench/results/2026-12-20-drive-dataset/labels.tsv
node bench/camera/skeleton-stability.ts <poses> <map> base.md
KX_KMAX=2.5 node bench/camera/skeleton-stability.ts <poses> <map> A.md scale
KX_KMAX=1   node bench/camera/skeleton-stability.ts <poses> <map> B.md scale
node bench/camera/skeleton-stability.ts <poses> <map> noise.md noise
node bench/camera/compare-stability.mjs base.json A.json
node bench/camera/display-scale-synthetic.mjs
```
The map for all 95 clips (`<id> <exercise> <seen|fresh> drive`) is private (outside git); ids follow
`dr-<category>-<n>` as in `map.tsv`.
