# Phase 11 tracking checks

Run from the repository root with Node 24.

- `node --test --test-concurrency=2 artifacts/web/src/lib/*.test.ts bench/phase{1,2,3,4,6,7,8,9,10,11}/*.test.mjs`
- `node bench/phase10/tracker.mjs`
- `node bench/phase5/verify-pdf.mjs` with Poppler

The experimental camera emits head-pattern diagnostics and offline replay returns headPatterns separately from whole-body patterns. Rotation and side bend use the two ears relative to the shoulders, with nose visibility required. A stable neutral baseline needs at least 400 ms and five samples. Missing landmarks, large shoulder motion, reacquisition and mixed directions invalidate a cycle. No extra model, patient advice or automatic exercise change. These are relative pose estimates and head motion can accompany other exercises.

Tests cover 72 generated head cycles across directions, sample rates, aspect ratios with camera turns, and two noise settings. Negative cases include whole-body turn, no baseline, unreliable landmarks and mixed motion. These do not test MediaPipe inference or independent angle accuracy.

Reported tracking loss now measures missing poses during active counting only. Pauses, setup, rest, background time and shutdown delays are excluded. Callback gaps over one second break the interval. Historical loss totals used a different definition. Visibility changes clear queued guidance and reacquisition resets measurement and overlay filters. A five-second foreground inference timeout uses the existing worker failure fallback, even when preview frames keep arriving.

Before rollout, check a physical mobile browser with worker stalls and long pauses, and replay permission-cleared seated clips with independent side, angle and event labels. The timeout cannot recover a frozen main browser thread. Neither the benchmark nor the test count measures product parity.
