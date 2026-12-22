# Heavy on a phone: frozen criteria (written 22 Dec 2026, before any phone measurement)

Question: can MediaPipe Pose Landmarker **Heavy** replace **Full** in the live camera on a patient's phone, on speed
alone? Accuracy and visibility-threshold recalibration are separate, later experiments (see
`../2026-12-22-landmarks/README.md` section 2); this run only decides whether they are worth doing.

Evidence tier: PHYSICAL (one phone, the owner's), timing only.

## Setup (same as the app)

`bench/camera/bottleneck/heavy-phone.html`, served by `serve.mjs` over Wi-Fi HTTPS. Front camera, request 1280 x 960
at 30 fps (as `pose.ts`), GPU delegate (CPU only if GPU creation fails, recorded), VIDEO mode, numPoses 2 (the patient
setting), confidences 0.5. The person stands full-body in frame and moves (squats) throughout.

Order Full, Heavy, Full, Heavy, 45 s each after a 5 s warm-up per segment, so heat build-up affects both models
alike. Per segment: detectForVideo time per processed frame (median, p95), processed frames per second, frames with a
person, model load time, the delegate actually used and the WebGL renderer.

## Pass rule (Heavy, pooled over its two segments, compared with Full pooled on the same phone)

1. processed fps >= 24 (the app aims at 30; below ~24 the 700 ms gates and rep timing lose resolution), and
2. processed fps >= 80 % of Full's, and
3. detect time p95 <= 50 ms, and
4. the second Heavy segment's median is no more than 25 % slower than the first (no runaway thermal throttling), and
5. GPU delegate actually used for both models.

Validity (added 22 Dec before any phone run, after the laptop smoke test): a segment counts only if a person was
tracked in at least 90 % of its frames. With nobody in view only the person detector runs, and Full and Heavy share
the same detector, so the two models time the same (laptop smoke test with Chrome's synthetic camera: 14.5-15.3 ms
median for both). An invalid run is repeated, not scored.

All five → Heavy goes on to the visibility-threshold experiment (still not shipped). Any fail → Heavy stays offline;
the reason is recorded.

## Limits stated now

- One phone. The iQOO Neo 9 (owner's phone, used on 14 Dec) is a high-end phone; a pass there does **not** show that a
  mid-range or budget patient phone keeps up. A pass is necessary, not sufficient: a cheaper phone must also be run
  before any change reaches patients.
- Indoor light; one person; 45 s segments, not a full session.
