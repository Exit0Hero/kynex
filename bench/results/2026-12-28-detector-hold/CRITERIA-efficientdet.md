# Detector identity hold with EfficientDet-Lite0: frozen evaluation rules (28 Dec 2026, before any run)

Owner instruction (28 Dec): "Yes, download EfficientDet-Lite0 and test it".

**What changes:** only the detector that supplies the person boxes. MediaPipe Object Detector, EfficientDet-Lite0 int8
(`efficientdet_lite0.tflite`, 4,602,795 bytes, sha256 0720bf24…c723bb, from
storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/int8/latest/), kept outside the repository.
Run through `@mediapipe/tasks-vision` (already in the app), IMAGE mode, category "person" only, score threshold 0.25
stored (the hold applies its own 0.3), max 10 results, on the same 15 fps frames: the same composed frames for the
composites, and ffmpeg 15 fps frames for the real clips.

**What does not change:** the hold is attempt 2 exactly (`identity-hold.ts` at 69169e4, constants untouched), 3-frame
detector delay, the same clips, composites and scoring. This is not a third design attempt: no rule is tuned after
seeing results. If it fails, the hold stays closed and unwired.

## Rules (identical limits to CRITERIA.md / CRITERIA-attempt2.md)
- **DH-2:** composites, wrong-person frames reaching measurement outside same-spot swaps ≤ 19 (today 196), and 0 reps
  involving the wrong person outside swaps.
- **DH-3:** real clips: labelled exact ≥ 28 and total error ≤ 24 (today), ≥ 97 % of single-person clips (excluding
  dr-squat-2/-3) with the same count; composites alone/background/reflection lose no reps versus V = -4.
- **DH-4:** median recovery ≤ 2 s after the other person leaves.
- **DH-5 (report, laptop):** detector time per frame in headless Chrome (CPU and, if it starts, GPU), model size.
  Phone cost, battery and memory are not measured here.

Even a full pass gives SYNTHETIC/RECORDED composite evidence only: real two-person recordings, a phone cost
measurement, a legal answer on COCO-trained weights and patient guidance (mockups, Fola line) remain required
before any patient use.
