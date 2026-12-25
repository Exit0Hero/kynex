# Rep peak refinement on for every patient: results (20 Dec 2026)

Criteria: `docs/camera-evidence/2026-12-20_peak-refinement-criteria.md` (frozen first). Change: one default,
`EXPERIMENTAL_SWITCHES.repPeakRefinement` true. Host: linux-x64, Node 22 (no device numbers).

## PR-1 SYNTHETIC (2,160 sequences, seeds 101-110, squat + shoulder abduction, 10-60 fps, 3 speeds, 6 perturbations)

| | Precision | Recall | False reps | Partial ok | **Full ok** | Peak abs err med / p95 | Peak bias | Lag med / p95 |
|---|---|---|---|---|---|---|---|---|
| Off (`570835c`) | 100.0 | 95.4 | 0 | 100.0 | 90.7 | 2.9 / 11.6 deg | -1.6 | 115 / 130 ms |
| On | 100.0 | 95.4 | 0 | 100.0 | **98.8** | **1.7 / 7.5 deg** | -0.5 | 115 / 130 ms |

PASS (full ok >= 97, everything else unchanged). The off row reproduces the historical figures exactly.

## PR-2 real MediaPipe landmarks (4 public tfjs clips x 25 exercises, app mode; no ground truth)

Recorded reps (full + partial + uncertain) identical in all 100 combinations. Peaks move by 0-7 deg. One full/partial
change: `dance` x marching 2 full + 2 partial -> 4 full (a dance clip scored as marching; not a real exercise).
Squat on `squats`: 5 full both ways. PASS. Details: `real-clips-off-vs-on.txt`.

## Reproduce

`node bench/run-synthetic.ts --name off` · `node bench/run-synthetic.ts --filter experimental-refined --name on` ·
`node bench/results/2026-12-20-peak-refinement-default/real-clips.ts`

Raw tables `off.md` and `on.md` were regenerated independently in the owner Codespace (same figures).

Not shown: accuracy on real recordings with reference labels (owner's dataset not available in this environment).
