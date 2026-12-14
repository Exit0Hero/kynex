# Isolated model reuse pilot criteria (base d9d72a1)
Scope: model-independent research utility only; no patient camera wiring, model downloads, dependencies or engine edits. Synthetic tests are not physical or clinical evidence.
1. Accept only explicitly selected COCO17 or COCO-WholeBody133 layout; reject shape mismatch, nonfinite coordinate and mismatched score arrays. Missing points remain absent.
2. Preserve person candidates separately, image pixels normalized with explicit dimensions, estimated 3D source coordinate tag separate. Never cast to existing PoseFrame or calibrate model scores by assumption.
3. Pair benchmark frames only by identical clip/frame/capture timestamp, include failed frames in denominator, reject duplicate/missing pairs. Availability is not accuracy; report raw score policy and latency separately.
4. Single-flight latest-frame scheduler: at most one running and one pending; dispose replaced frames exactly once; reset/stop suppresses stale deliveries; errors do not stall pending work. No invented frames or timestamps.
5. No existing files changed; standalone test and strict type check. Full pnpm check and phone tests required before any repository push/integration.
6. Research-only 2D angle: account for image aspect, reject missing/low-score/off-image/degenerate observations; do not treat 2D projection as 3D ROM. Independent angle reference comparison must include coverage and not replace missing errors with zero.
