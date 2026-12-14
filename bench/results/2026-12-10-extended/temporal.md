# P6.12: are the Phase 5 peak rates above 500 deg/s real? (10 Dec 2026)

Signals: knee and elbow flexion (3D estimates, anatomy.ts definitions) on pose_1.mp4 (a dance clip with fast leg movement). Raw = finite difference between consecutive samples; filtered = local linear regression over max(120 ms, 2.5 sampling intervals) after Hampel spike removal (3 MAD, 200 ms). No clamping anywhere.

| Series | Samples | Median dt ms | Raw peak deg/s | Raw peak cause | Raw steps > 500 deg/s | Hampel spikes | Filtered peak deg/s | Peak acceleration proxy deg/s² (filtered) |
|---|---|---|---|---|---|---|---|---|
| left knee: offline 30 fps (source rate) | 120 | 33 | -385 | sustained | 0 | 6 | 278 (window 120 ms) | -7365 |
| left knee: offline every 2nd frame (15 fps) | 60 | 67 | 278 | sustained | 0 | 0 | 183 (window 167 ms) | -2657 |
| left knee: offline every 3rd frame (10 fps) | 40 | 100 | -210 | sustained | 0 | 0 | 119 (window 250 ms) | 1067 |
| left knee: Phase 5 live export (~13 fps) | 142 | 72 | 68 | sustained | 0 | 0 | -52 (window 180 ms) | -633 |
| right knee: offline 30 fps (source rate) | 120 | 33 | 1285 | sustained | 13 | 9 | 1231 (window 120 ms) | -22961 |
| right knee: offline every 2nd frame (15 fps) | 60 | 67 | 652 | sustained | 3 | 0 | 595 (window 167 ms) | -6690 |
| right knee: offline every 3rd frame (10 fps) | 40 | 100 | 827 | sustained | 2 | 0 | 410 (window 250 ms) | 5565 |
| right knee: Phase 5 live export (~13 fps) | 140 | 73 | -433 | sustained | 0 | 0 | 316 (window 183 ms) | -5566 |
| left elbow: offline 30 fps (source rate) | 120 | 33 | 538 | spike | 2 | 5 | -406 (window 120 ms) | 5399 |
| left elbow: offline every 2nd frame (15 fps) | 60 | 67 | -300 | sustained | 0 | 0 | -263 (window 167 ms) | -3848 |
| left elbow: offline every 3rd frame (10 fps) | 40 | 100 | 241 | sustained | 0 | 0 | 185 (window 250 ms) | -1398 |
| left elbow: Phase 5 live export (~13 fps) | 142 | 72 | -346 | sustained | 0 | 0 | -325 (window 180 ms) | -2660 |
| right elbow: offline 30 fps (source rate) | 120 | 33 | 418 | spike | 0 | 6 | 227 (window 120 ms) | 5360 |
| right elbow: offline every 2nd frame (15 fps) | 60 | 67 | -246 | sustained | 0 | 0 | 176 (window 167 ms) | 2303 |
| right elbow: offline every 3rd frame (10 fps) | 40 | 100 | 172 | sustained | 0 | 0 | 158 (window 250 ms) | 905 |
| right elbow: Phase 5 live export (~13 fps) | 142 | 72 | -518 | sustained | 1 | 0 | -406 (window 180 ms) | -4404 |

Live export frame intervals: min 58 ms, median 72 ms, p95 93 ms, max 103 ms.

## Conclusion (evidence tier: RECORDED VIDEO, no ground truth)

- **Mostly genuine fast movement.** pose_1.mp4 is a dance clip. At the source 30 fps the right knee exceeds 500 deg/s on 13 consecutive steps with no spike at the peak (filtered peak ~1,230 deg/s): a fast kick, not jitter.
- **Some jitter at 30 fps.** The left-elbow raw peak (538 deg/s) sits on a Hampel-flagged single-frame spike; after spike removal the filtered peak is ~406 deg/s. Both are reported; nothing is clamped.
- **Low sampling under-reads, it does not inflate.** Resampling the same stream to 15 / 10 fps lowers the measured peaks (right knee 1,285 -> 652 / 827 raw, 1,231 -> 595 / 410 filtered). The live app's ~13 fps therefore UNDER-estimates fast peaks.
- **No timestamp artefacts in the Phase 5 export.** Intervals are 58-103 ms (none under half the median), so no peak there is classified as a short-interval artefact. Its 518 deg/s right-elbow step is sustained (no spike) and its filtered peak is ~406 deg/s, consistent with fast arm movement in this clip plus some noise.
- **What changed in the Lab:** analytics now show raw and filtered peak rates side by side, the spike count and the cause of the raw peak, instead of one raw number.