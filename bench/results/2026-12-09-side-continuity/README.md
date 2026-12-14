# Measurement-side continuity: evaluation, 9 Dec 2026

**Evidence: SYNTHETIC.** Sit-to-stand, diagonal view (`bench/sidecontinuity/sim.ts`), 48 sequences (15/30 fps;
2.0/3.0/4.5 s reps; seeds 101-108). Assumptions: near and far side visibilities close (0.88 vs 0.82, +-0.05 per frame);
the partly hidden far leg estimated with extra error (0.02 vs 0.004 image units). How large the far-leg error is on our
real videos is unknown; the benefit scales with it.

| Measured side | Precision | Recall | Partial correct | Full correct | Peak abs error med / p95 (deg) |
|---|---|---|---|---|---|
| Near side picked every frame (current) | 100.0% | 100.0% | 88.5% | 100.0% | 1.9 / 9.1 |
| Side continuity | 100.0% | 100.0% | **99.0%** | 100.0% | **1.7 / 5.6** |

Without continuity the measured leg changed 12,170 times over 327 counted reps (about 37 times per rep).
Switch `measurementSideContinuity` (off by default). ChatGPT's patch 07 on the same subject was not available to compare.
