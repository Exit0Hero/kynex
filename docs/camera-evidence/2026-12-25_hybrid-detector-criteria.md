# NanoDet-Plus + MediaPipe Full hybrid: frozen design and criteria (25 Dec 2026)

**Owner approval (25 Dec 2026):** an isolated experimental implementation.
- NanoDet runs in a processor worker, MediaPipe Full on the graphics card.
- Identity must stay consistent when someone enters, crosses, hides or replaces the patient.
- Never assume the largest or closest person is the patient.
- Fall back conservatively to the existing architecture when confidence is insufficient.
- Measure the complete pipeline. Off by default.

This counts as **adaptive attempt 3 with a separate detector**. The owner approved attempt 3 on 25 Dec, and this
hybrid gets at most two attempts (anti-loop rule).

## Why earlier attempts failed, and what is different

| Earlier attempt | Failure | What the hybrid changes |
|---|---|---|
| Adaptive 1–2 (timer, 24 Dec) | Between two-person checks a newcomer went unseen (blind time). Overlap and crossing lost availability, and the reflection scenario lost a rep. | A full-picture detector looks continuously, so no timer decides when to look. |
| Scene sentinel 1–2 (25 Dec) | It looked only *outside* the patient's area, so a person stepping in right beside them was missed for over 1 s. | The detector looks at the whole picture, including next to and in front of the patient. |
| EfficientDet-Lite0 (25 Dec) | It was dearer than MediaPipe's own detector *on the same thread*. | NanoDet runs on the processor *in parallel*, so its cost is not added to the model's time on the graphics card (laptop: pose time unchanged, 77914a1). |

## Design (frozen)

**Two MediaPipe instances.** The two-person instance is today's path; the one-person instance is extra (`setOptions`
switching was rejected on 14 Dec). **The two-person instance is the default and the fallback.**

**The detector never chooses or identifies anyone.** It answers one question only: *is it safe to use the cheaper
one-person model on this frame?* Identity decisions stay with SubjectContinuity, unchanged:
- two-person frames go through `select`;
- one-person frames go through `selectPrimaryOnly`, with the attempt 2 shape, position and size gates, which already
  refuse a different body.

No size, nearness or box size is ever used to pick the patient.

**Gate (`artifacts/web/src/lib/hybrid-gate.ts`, pure code, unit-tested).** It returns "one" only when **every**
condition holds:
- **G1.** The identity guard has a firm lock: SubjectContinuity reports `needsVerification` false.
- **G2.** The detector is healthy: its latest result is at most **400 ms** old (measured by camera time where
  available).
- **G3.** Every detector result from the last **1 000 ms** (at least **2** results) reports **exactly one** person
  box at score ≥ **0.30**. This is lower than the detector's usual 0.40, so faint second people count as doubt.
- **G4.** That one box *is* the patient:
  - the patient's torso centre (from the last accepted frame) lies inside the box; and
  - the box overlaps the patient's landmark box (visible points, 10 % margin) with IoU ≥ **0.40**.
- **G5.** A two-person frame ran within the last **2 000 ms** (backstop). If the detector ever merged two people
  into one box, the model's own two-person check still runs at least every 2 s.
- **G6.** At least **1 000 ms** since the gate last returned "two" for any reason other than the backstop (quiet
  time).

**Anything else returns "two"**, with the reason recorded:
- a second box, no box, or a stale detector;
- a box that does not match the patient;
- a guard doubt;
- a one-person frame refused by `selectPrimaryOnly`.

**Permanent fallback.** If the detector fails to load, its worker crashes, or it gives no result for 2 s, the
session uses the existing architecture (two-person every frame) for the rest of the session, and a diagnostic event
records it.

**Detector worker.**
- NanoDet-Plus-m 320 (Apache-2.0, COCO) on ONNX Runtime Web (MIT), WebAssembly, in a Web Worker.
- Fed the newest camera frame, scaled to 320 × 320, whenever it is free (one slot).
- Uses 4 threads only where the page is cross-origin isolated; otherwise 1 thread. Production headers are not
  changed (see the COOP/COEP investigation).
- Pictures never leave the worker; only boxes come back.

**Assets.** An opt-in script, `artifacts/web/scripts/detector-assets.mjs`, never part of `build`:
- copies the pinned runtime files from the npm tarball (integrity-checked);
- downloads the model from the official GitHub release, pinned by SHA-256.

Without these files the feature reports "unavailable" and the camera runs exactly as today.

**Switch.** `hybridDetector` ("HY"):
- off in ORIGINAL and EXPERIMENTAL;
- test link `camhy=1`;
- patients cannot turn it on;
- main-thread inference path only, and only when two-person detection is on.

## Frozen criteria

- **HY-1 (UNIT).** The web suite, typecheck and all BG/RQ/AP person-tracking tests pass unchanged. New gate tests
  prove each G-condition, the reasons, and that the detector cannot select anyone.
- **HY-2 (RECORDED VIDEO, composites).** The 24 Dec scenarios are used:
  - pairing A, newcomer at frames 60, 61 and 62; pairing B, newcomer at frame 60;
  - scenarios: alone, background, crossing, substitution, larger, overlap, disappear, reflection;
  - they are rebuilt with NanoDet boxes on every composed frame and replayed through the app's chain.

  The detector result for frame *k* becomes usable at frame *k + D*. **Acceptance is at D = 3 (200 ms at 15
  fps)**, a cautious phone estimate. D = 1 and D = 6 are reported. Against shipped two-person-every-frame:
  - (a) no more wrong-person frames than shipped in any scenario, and 0 where shipped has 0;
  - (b) availability at least shipped minus 2 points;
  - (c) full reps equal to shipped;
  - (d) after a newcomer's first frame, two-person mode within (D + 1) frames.
- **HY-3 (estimate).** With the 14 Dec phone constants (31 ms one-person, 54 ms two-person, +11 ms on the first
  one-person frame after a two-person one), estimated model time is at least **25 % lower** than shipped on:
  - the alone composites; and
  - the median real single-person recording (the 101-clip set, NanoDet boxes computed offline, gate replayed with
    D = 3).
- **HY-4 (INTEGRATION, laptop, complete pipeline).**
  - **Setup:** the real app as a test account, with a fake camera squat video and 5× processor throttling (the
    eager-frames harness); hybrid on against off, 3 runs each.
  - **Required:** reps equal, no wrong-exercise or error runs, and delivered results/s not lower.
  - **Reported:** capture-to-delivery latency median and p95, detector checks/s, and one-person share.
- **HY-5 (PHYSICAL, phone, before any default).** In the consolidated phone session:
  - results/s and latency better than shipped;
  - no identity failure in the scripted walk-in, crossing and swap;
  - no extra thermal slowdown over the sustained run.

**If HY-2 or HY-3 fails, attempt 1 fails** and is recorded. Attempt 2 must be frozen before it is built. After two
failures the hybrid closes.
