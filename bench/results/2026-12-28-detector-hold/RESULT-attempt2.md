# Detector identity hold, attempt 2: FAILS DH-2 (narrowly) and DH-3. Closed; experimental and unwired (28 Dec 2026)

| Rule | Attempt 1 | Attempt 2 | Today (V = -4) |
|---|---|---|---|
| DH-1 unit tests | - | pass (3 tests, `identity-hold.test.ts`) | - |
| DH-2 wrong-person frames reaching measurement, outside swaps (limit 19) | 2 | **21 (FAIL)** | 196 |
| DH-2 reps involving the wrong person, outside swaps | 0 | 0 | 0 |
| DH-2 same-spot swaps (frames / wrong reps) | 187 / 1 | 210 / 1 | 210 / 1 |
| DH-3 labelled real clips exact (of 36) / total error | 20 / 57 | **27 / 35 (FAIL)** | 28 / 24 |
| DH-3 single-person clips with the same count (limit 97 %) | 76 % | **96.8 % (FAIL, 61 of 63)** | - |
| DH-3 composites alone / background / reflection reps | equal / B 4 → 1 / A 2 → 0, B 4 → 1 | equal / **B 4 → 2** / **A 2 → 0, B 4 → 1** | - |
| dr-squat-3 (second person in clip; owner-approved refusal) | 5 → 0 | 5 → 0 (held: correct refusal) | 5 |
| DH-4 recovery, median after the other person leaves | 1.0 s | 0.6 s | - |

Attempt 2's remaining real-clip losses: dr-squat-1 1 → 0, dr-squat-7 5 → 0 (single-person development clips).
Per-clip holds: `attempt2-real-clip-holds.txt`. Evidence: RECORDED VIDEO (real MediaPipe and NanoDet on real clips and
pasted composites); **no real two-person recording exists yet**.

## What this shows
- A person detector used as an identity sensor cuts wrong-person measurement by about 90 % on the composites (196 → 21)
  while keeping most single-person counting (96.8 % of clips). That is far better than the closed identity lock
  (155 wrong frames at best) but misses both frozen limits.
- The remaining false pauses come from the detector itself (NanoDet-Plus, COCO-trained, 320 px), and from mirrors.
- The design cannot be retried here (two attempts used). The shipping candidate (MediaPipe Object Detector,
  EfficientDet-Lite0) has not been run: it may give cleaner boxes, but that is unmeasured.

## Next steps (owner decisions, none started)
1. Permission to download EfficientDet-Lite0 (4.6 MB, Google's official model storage) to record its boxes on the same
   clips and measure its laptop cost; a re-run would be a new evaluation of a new detector under these same rules.
2. Real two-person recordings (protocol `docs/TWO-PERSON-RECORDING-PROTOCOL-2026-12-25.md`) as the held-out test.
3. A legal answer on COCO-trained weights (`LICENCES.md`).
4. Patient guidance during a hold needs mockups (D-055) and a recorded Fola line.
