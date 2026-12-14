# Rep peak refinement (opportunity 6): evaluation, 9 Dec 2026

**Evidence: SYNTHETIC.** Same held-out set as the filter study (seeds 101-108, 10-60 fps, three speeds, six
perturbations, squat and shoulder abduction; 1,728 sequences). Only setting: `REFINE_HALF_WIDTH_MS = 100` (and at
least 2.5 frame intervals), chosen before this run; nothing was tuned on this set.

Weakness addressed (measured, bench/filters/RESULTS.md): the causal measurement smoother flattens rep peaks, so 9.4%
of full reps were scored partial.

| Engine (experimental tracker + engine smoother) | Precision | Recall | False reps | Partial correct | Full correct | Peak abs error med / p95 (deg) | Lag med (ms, live) |
|---|---|---|---|---|---|---|---|
| Refinement off (current) | 100.0% | 95.0% | 0 | 100.0% | 90.6% | 2.9 / 11.5 | 115 |
| Refinement on | 100.0% | 95.0% | 0 | 100.0% | **98.8%** | **1.7 / 7.6** | 115 |

Full reps scored correctly, off -> on: fast 79.4 -> 97.8%; normal 93.6 -> 98.9%; slow 98.8 -> 99.7%; 10 fps
85.2 -> 96.7%; 60 fps 93.6 -> 99.6%; shoulder abduction 85.4 -> 98.0%; squat 95.7 -> 99.6%; held-out "combined"
perturbation 89.2 -> 97.1%. Partial reps: 100% in every condition, both ways.

Cost: median peak error on slow reps 1.6 -> 2.0 deg (the unsmoothed signal's noise; a slow rep's smoothed peak was
already close to the truth). Counting decisions and live lag are unchanged by construction (identical precision,
recall, false reps and lag above).

Not shown: real MediaPipe noise (heavier tails), holds, side views. Needs replay on recordings with reference labels
and one PHYSICAL A/B before it is switched on for anyone but test accounts.

Reproduce: `node bench/run-synthetic.ts --filter experimental --seeds 101-108 --name off` and
`--filter experimental-refined --name on`.
