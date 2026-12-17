# Skeleton display checks

The camera overlay uses the centred video projection and backing-pixel ratio. It highlights exercise landmarks with contrasting outlines, omits nonessential hand and facial dots, and suppresses segments with unobserved endpoints. On the exercise screen it clears stale drawings after a 500 ms gap on the next 125 ms timer tick, or on a visibility or resize event. Browser scheduling can delay this cleanup.

The experimental display smoother uses lower gain at rest and follows sustained motion and larger displacements more quickly. No extrapolation. Measurement filters and scoring use the previous gains. A large confident model outlier can still pull the drawing. Check on phones before release.

Run from the repository root with Node 24.

- Run `node --test bench/phase13/overlay.test.mjs` to check projection, visibility, expiry, output limits and noisy motion.
- Export `git show bc2818a:lib/motion-experimental/src/filters.ts > /tmp/phase12-filter.ts`. Run `node bench/phase13/motion.mjs /tmp/phase12-filter.ts` and `node bench/phase13/motion.mjs` for the seed 413 comparison.
- The results file averages per-run RMS horizontal position error at 1080 pixels across 10, 15, 20, 30 and 60 fps and seeds 413, 903, 2531 and 6724. Each 12-second sequence omits two seconds of warmup. Synthetic observations have standard deviation 0.003 image widths. The four trajectories are stationary and 0.25, 0.6 and 1.1 Hz sine waves.

These metrics do not measure camera inference, body landmark accuracy, phone latency or clinical performance.
