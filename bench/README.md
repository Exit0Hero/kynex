# Kynex camera benchmark

One harness both agents (and the owner) can run, so a camera change is judged on the same data, the same metrics and
the same metadata. No dependencies beyond Node 22; it imports the experimental engine's own tracker and exercise
definitions, so the counting being measured is the app's counting.

## Evidence levels (every report says which)

| Tier | Input | What a result means |
|---|---|---|
| SYNTHETIC | `run-synthetic.ts`: generated sequences with exact labels | How a pipeline behaves under controlled perturbations. Not real-world accuracy |
| RECORDED_REFERENCE | `run-recording.ts --labels`: an app diagnostics run + labels made by a person blind to engine output | Agreement with that annotator (reference-relative). Not clinical accuracy |
| RECORDED_NO_REFERENCE | `run-recording.ts` without labels | Engine behaviour and browser timing only |
| PHYSICAL | as above, recorded live on a phone with the owner's own count as labels | Device timing + agreement with the owner's count |

Clinical accuracy needs a reference instrument (goniometer protocol, `docs/validation/joint_angle_rom_protocol.md`).
Nothing here produces it.

## Run

```
pnpm bench:test                     # harness unit tests
pnpm bench:typecheck
pnpm bench:synthetic                # full suite, experimental smoother (writes bench/out/, git-ignored)
node bench/run-synthetic.ts --filter none --name raw          # same suite, no smoothing
node bench/run-synthetic.ts --exercise squat --fps 30 --speed fast --perturb combined --seeds 101-140
node bench/run-recording.ts --diag run.json --exercise squat --device "I2304 Android 10" --evidence PHYSICAL [--labels labels.json]
# Replay identity on the committed development clips (no private data; 200 replays, ~2 s):
node bench/camera/identity.ts lib/motion-experimental out.json bench/camera/identity-baseline-513a198.json
```

`bench/camera/identity.ts` is the public counterpart of the 288-replay check (which needs a private phone recording).
Exit code 1 and a list of changed replays mean the engine's behaviour changed on these clips; regenerate the baseline
file only when a change is intended and reported.

Get `run.json` on a test device with diagnostics on (localStorage `kynex-camera-diag` = `1`): after the exercise, in
DevTools, `copy(JSON.stringify(window.__kynexDiag.runs.at(-1)))`. Recordings and labels of real people stay off GitHub.

## What is recorded

Metadata on every report: commit (with `+dirty`), evidence tier, device, browser, model, execution backend, camera
resolution, engine, feature-switch configuration, pipeline, dataset, seed, time.

Metrics (with 95% intervals: Wilson for proportions, bootstrap over sequences for means):

- Counting: precision, recall, false-positive reps, missed reps, partial- and full-rep classification, left/right
  identification errors. A predicted rep matches a label when the label's peak lies within the predicted rep +-250 ms,
  one-to-one; a rep counted on a movement labelled `none` is a false positive.
- Measurement: peak-angle error (signed and absolute, metric units), phase lag of the metric behind the truth
  (synthetic only), stationary metric SD and landmark jitter (% of body height).
- Availability and timing (recordings): tracking interruptions (> 500 ms without a pose), processed and pose fps,
  inference median/p95, processing median/p95, capture-to-drawn median/p95 where the browser gives capture times
  (a proxy: excludes the camera's exposure and read-out), long tasks.

## Synthetic perturbations (`src/synthetic.ts`)

`clean`, `noise` (AR(1) landmark noise, depth twice as noisy), `spikes` (one-frame depth spikes), `irregular` (+-30%
interval jitter, 8% dropped frames), `occlusion` (joints scored 0.3 and drifting for 450 ms at the bottom of two reps,
then recovering), `combined`. Rep depths are drawn from deep / near-full / partial / small classes; each rep's label
follows the exercise's own thresholds applied to the true angle. Use seeds 1-100 for tuning and 101+ for evaluation.

## Options added 9 Dec 2026

- `--engine original` runs the reference engine (lib/motion) on the same input (default: experimental).
- `--filter experimental-refined` turns on rep peak refinement (`repPeakRefinement`).
- `--swap-guard 1` applies the left/right limb swap guard; `--perturb swaps` injects label exchanges
  (`EXTRA_PERTURBATIONS`, outside the default suite so earlier results stay reproducible).
- Results of record: `bench/filters/RESULTS.md`, `bench/results/2026-12-09-*/`.

## Forward-lunge geometry (research only)

Use the existing `bench/camera/extract-batch.mjs` packed landmark recordings. Inspect the
original video, choose a separate standing reference and sample frame indices independently
of the engine's count. Confirm the camera stays upright, fixed and side-on, and annotate
the direction the person faces **in the stored image** (not the mirrored preview).
Example annotations JSON:

```json
{
  "fixedUprightSideOnCamera": true,
  "standingFrame": 5,
  "samples": [
    { "frame": 65, "facing": "image-right" },
    { "frame": 120, "facing": "image-right" }
  ]
}
```

```sh
node bench/camera/measure-lunges.ts /private/clip.pf.json.gz /private/annotations.json /private/lunge-observations.json
```

Use actual annotated frame indices, not these example indices. The tool writes a new file
and refuses to overwrite it. Use different output paths for repeats; keep private landmark
logs, annotations and results outside git. It reports horizontal projected ankle separation,
front/rear landmark labels (not independently proven anatomical identity), and the vertical
rear knee-to-toe separation, all distances as fractions of the separately selected standing
projected leg length. A signed knee-to-toe gap is **not** floor clearance, and no centimetres,
clinical thresholds, counts, pass/fail form or feedback are produced. A valid camera view
and stable subject are annotation requirements, not properties the script can prove.
Hidden, cropped and suspected joints are unavailable; frames with multiple detected poses
or no pose are explicitly unavailable. A one-person extraction cannot establish that nobody
else was in the video. No estimates for the rear knee when the projected ankle ordering is
ambiguous. This is a research measurement for comparison to independently annotated image
geometry, not a patient-facing change.
