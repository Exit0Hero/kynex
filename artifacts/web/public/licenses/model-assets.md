# Model assets: provenance and licences (Kynex experimental camera engine)

These files are downloaded by the repository's asset scripts (never committed) and checked against pinned SHA-256
fingerprints before use. Inference runs on the device; no camera image leaves it.

| Served path | Model | Licence | Source | SHA-256 |
|---|---|---|---|---|
| models/pose_landmarker_full.task | MediaPipe Pose Landmarker (full), Google | Apache-2.0 | storage.googleapis.com/mediapipe-models (scripts/pose-assets.mjs) | 5134a3aad27a58b93da0088d431f366da362b44e3ccfbe3462b3827a839011b1 |
| models/secondary/movenet-lightning.{json,bin} | MoveNet SinglePose Lightning v4, Google | Apache-2.0 | npm @vladmandic/human-models@3.0.4 (TF.js conversion of TF Hub google/movenet/singlepose/lightning/4) | json df8cbde4…72e9, bin bf97bc10…2f34 |
| models/secondary/movenet-thunder.{json,bin} | MoveNet SinglePose Thunder v4, Google | Apache-2.0 | same package | json 7ac4e2a8…42b6, bin a2925747…f18c |
| models/regional/hand_landmarker.task | MediaPipe Hand Landmarker, Google | Apache-2.0 | npm ptmaker-vision-models@1.1.0 (unmodified per the package) | fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1 |
| models/regional/face_landmarker.task | MediaPipe Face Landmarker, Google | Apache-2.0 | npm ptmaker-vision-models@1.1.0 (unmodified per the package) | 64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff |
| models/detector/nanodet-plus-m_320.onnx | NanoDet-Plus-m 320, RangiLyu/nanodet (opt-in, `pnpm detector-assets`; experimental hybrid detector, test accounts only) | Apache-2.0 (trained on COCO train2017) | github.com/RangiLyu/nanodet release v1.0.0-alpha-1 | 4f12723cce3d48e47ca92cb925ba74d97a965c069208edca660bbb9f7ce2c610 |
| ort/ort.wasm.min.mjs, ort/ort-wasm-simd-threaded.{mjs,wasm} | ONNX Runtime Web 1.31.1, Microsoft (opt-in, same script) | MIT | npm onnxruntime-web@1.31.1 | c21d9c32…8234, 30ed0b5c…dac3, 4b884c20…001d |
| mediapipe/wasm/*, tfjs/wasm/* | MediaPipe Tasks Vision runtime, TensorFlow.js WASM backend | Apache-2.0 | installed npm packages (@mediapipe/tasks-vision, @tensorflow/tfjs-backend-wasm) | as installed (pnpm-lock.yaml) |

Provenance limit: Google's own download hosts were unreachable from the development sandbox for the npm-redistributed
files, so those could not be compared byte-for-byte with Google's originals; they are pinned to the npm tarball's
integrity and their own SHA-256 (scripts/secondary-assets.mjs). Not evaluated / not shipped: RTMW, MediaPipe Holistic.
