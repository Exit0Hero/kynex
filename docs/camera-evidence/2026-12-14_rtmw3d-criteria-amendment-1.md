# RTMW3D feasibility criteria: Amendment 1 (owner-approved, 2026-12-14)

Recorded before any download. This amends `2026-12-14_rtmw3d-feasibility-criteria.md`. All other criteria (A2, A4, F1–F6) are unchanged.

## Changed gates

| Gate | Amended requirement |
|---|---|
| A1 | A third-party conversion is accepted for an isolated feasibility test only. Equivalence to the official checkpoint remains unverified. |
| A3 | Commercial clearance remains unresolved. Research evaluation may proceed only where the applicable terms permit it. No actual licensing restriction is waived, and the model is not redistributed. |
| A5 | Unchanged. No download or inference until free RAM is at least 2 × 369 MB + 0.5 GB ≈ 1.24 GB. |

## Pinned model

- **Source:** `https://huggingface.co/Soykaf/RTMW3D-x/resolve/4f34099f86b124447f84c2f3a0d9a9160cf406c8/onnx/rtmw3d-x_8xb64_cocktail14-384x288-b0a0eab7_20240626.onnx`
- **SHA-256:** `4a289c0e99d47eb595e99679d9d4a2d1def1b4241f9adcbafba44b9ff585ebcd`
- **Size:** 369,330,857 bytes.
- **Cross-check:** the owner reports that the bukuroo mirror publishes the same SHA-256.
- **Storage:** D: only.

## Status at recording

**Blocked on A5.**
- Free RAM measured 0.57–0.63 GB of 5.9 GB.
- No process started by this work is running.
- The largest consumers are the user's Chrome (about 1 GB across its processes) and system memory compression. Per instructions, these were not terminated.
- Nothing was downloaded.

## Deferred upstream decisions (owner, 2026-12-14)

| Upstream commit | Change | Decision |
|---|---|---|
| `b727c17` | Default dose changes in both engines | Deferred. Not merged. |
| `6160fee`, `21f833e` | Camera-screen restyle (D-096) | Deferred. Not merged. |
