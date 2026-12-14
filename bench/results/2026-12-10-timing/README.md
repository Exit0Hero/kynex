# P4.2 timing robustness (SYNTHETIC), 10 Dec 2026

`bench/timing/suite.ts`: identical synthetic trajectories (squat, arm raise; slow/normal/fast; seeds 101-104) at
5-60 fps and at 30 fps with random drops, variable intervals, duplicate and out-of-order timestamps, short and long
freezes, and a slow->fast speed change. Smooth movement and injected confident errors are scored separately.

Findings (`timing-suite.md`, re-run after the cascade fix a65af1e; changes only under drops / variable intervals):
- Smooth-movement false flags: D 0.0% in all 14 cases; B up to 5.0% (drops / variable intervals); C up to 1.4%.
  Synthetic smooth motion understates real jitter: on real streams C flagged 30% (bench/realvideo).
- Injected errors accepted: D is better than B under every timing fault (e.g. duplicates 10.5% vs 46.5%, out-of-order
  10.5% vs 31.7%, variable intervals 13.0% vs 22.1%) and roughly B-like at regular rates (10-22% vs 7-13%); at 5 fps
  no guard can judge (B and C accept 100%, D 68%).
- Rep recall with injected errors: D >= B in 11 of 14 cases, notably 10 fps 91.5% vs 83.0% and variable intervals
  93.7% vs 84.8%; D has 0-2 false reps where B has 0-2. Long freezes cost all guards equally (69%: the tracker
  abandons reps across a 1.5 s gap by design).
- Timing decisions use elapsed time: tolerance, extrapolation bound, occlusion reset, confirmation expiry, gap reset.
