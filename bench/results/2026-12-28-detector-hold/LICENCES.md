# On-device person detectors: licence review (28 Dec 2026)

Desk research from primary sources (model cards, licence files, official docs), done by a research agent and checked
for internal consistency; **not legal advice**. "Grey" means the sources do not settle the question.

| Candidate | Code | Weights | Training data | Browser runtime | Size | Published mobile latency | Commercial use |
|---|---|---|---|---|---|---|---|
| MediaPipe Object Detector, EfficientDet-Lite0 | Apache-2.0 | Apache-2.0 (model card) | COCO | @mediapipe/tasks-vision (Apache-2.0), already in the app | 4.6 MB int8 | Pixel 6 native: 29 ms CPU int8, 28 ms GPU (no browser figure) | grey (COCO images) |
| MediaPipe Object Detector, SSD MobileNetV2 | Apache-2.0 | Apache-2.0 | COCO | same | 5.9 MB fp16 | Pixel 6 native: 36 ms CPU, 24 ms GPU | grey (COCO images) |
| Pose Landmarker with numPoses 2 (today's model) | Apache-2.0 | Apache-2.0 | not checked | already in the app | none extra | n/a | licence clear, but its model card puts several people in one frame out of scope; already shown blind to a neighbour (25 Dec) |
| MoveNet MultiPose Lightning | Apache-2.0 | Apache-2.0 (Kaggle) | COCO + YouTube frames + synthetic | TensorFlow.js (a second runtime) | 9.7 MB | laptop only | grey (COCO, YouTube-sourced data) |
| NanoDet-Plus (used for the 25 Dec boxes) | Apache-2.0 | no separate statement | COCO | ncnn-WASM or ONNX | 1.2-2.3 MB | Kirin 980 native 12 ms | grey (COCO; weights licence unstated) |
| YOLOX-Nano, PicoDet | Apache-2.0 | no separate statement | COCO | ONNX runtime | small | PicoDet: Snapdragon 865 native 9.6 ms | grey |
| RTMDet-nano person | Apache-2.0 | no separate statement | COCO + Objects365 | ONNX runtime | small | not published for mobile | grey, highest data risk (Objects365 terms possibly non-commercial, unverified) |
| Ultralytics YOLOv5/8/11 | AGPL-3.0 | AGPL-3.0 | COCO | ONNX/TF.js | - | - | **not permitted** for closed source without a paid licence |

**Shortlist:** (1) MediaPipe Object Detector, EfficientDet-Lite0 int8: same runtime, explicit Apache-2.0 weights, no new
dependency. (2) Nothing better was found: no permissively licensed lightweight person detector trained only on
clearly commercial data was identified.

**Questions for a lawyer:** whether COCO's image terms (Flickr-sourced, various CC licences; annotations CC BY 4.0)
reach weights trained on them; what NOTICE and attribution Apache-2.0 requires for model files and the WASM runtime in
a web bundle; regulatory implications of using a model outside its documented intended use.

**Not verified:** browser latency of any candidate on our phones; official COCO and Objects365 terms pages (only
mirrors were readable).

Sources: developers.google.com/edge/mediapipe/solutions/vision/object_detector;
huggingface.co/litert-community/MediaPipe-ObjectDetector-EfficientDet-Lite0 and -SSD-MobileNet-V2;
developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker; kaggle.com/models/google/movenet;
github.com/RangiLyu/nanodet; github.com/Megvii-BaseDetection/YOLOX; github.com/PaddlePaddle/PaddleDetection;
github.com/open-mmlab/mmpose (rtmpose); ultralytics.com/license; cocodataset.org/#termsofuse.

## Re-check, 29 Dec 2026 (EfficientDet-Lite0, after download and testing)
- **File:** `efficientdet_lite0.tflite` (int8), 4,602,795 bytes, sha256 0720bf24…c723bb, downloaded with the owner's
  permission from storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/int8/latest/, kept
  outside the repository (`kynex-lab/models/`). The Hugging Face mirror lists the same size.
- **Weights licence:** Apache-2.0 (model card, "License and Citation"). Runtime: `@mediapipe/tasks-vision`, Apache-2.0,
  already in the app.
- **Training data:** COCO (model card). The card does not state COCO's licence; the image-terms question above stays
  open.
- **Safety-critical-use warning (model card, "Intended Use, Limitations, and Fairness"):** not intended for
  safety-critical perception, naming medical imaging and surveillance, without domain-specific fine-tuning and
  evaluation. Using it to protect patient measurements would be a use outside its documented intended use; it would
  need our own fine-tuning or validation evidence and a regulatory view. No such fine-tuning has been done.
- **Unresolved:** (1) whether COCO image terms reach the weights; (2) Apache-2.0 NOTICE/attribution for model files in
  a web bundle; (3) whether the intended-use warning matters for a non-diagnostic rehabilitation feature in our
  regulatory position; (4) commercial use is not separately addressed on the model card (Apache-2.0 permits it).
- **Status:** licence acceptable for local testing only. Not integrated; the detector also failed the accuracy rules.
