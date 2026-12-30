# Mobility test and baseline report

Approved by the owner on 31 Dec 2026 (mockup v2, phone and computer). Test accounts only.

## What it is
A guided camera test of four joints, with joint lines and live degrees, then one report. The first finished test is the baseline.

| Joint | Movement | View | Result |
|---|---|---|---|
| Neck | ear toward the shoulder | front | left, right |
| Shoulder | arm forward and up | side-on, tested arm nearest the phone | left, right |
| Hip | bending forward from standing, knees straight | side-on, either side | one |
| Ankle | knee forward over the toes, heel down | side-on, tested foot nearest the phone | left, right |

## Rules
- Angles are measured in the picture plane from the landmarks the camera sees. A hidden joint never gets a number.
- Three tries each. A try's result is the furthest angle held for 250 ms, so one bad frame cannot set it. The best try is reported.
- **The forward bend is off until the patient's physio allows it.** The server refuses a hip result without that permission.
- "Stop, it hurts" is always on screen. It ends the test, tells the physio, and a stopped test never becomes a baseline.
- No score, no "poor / excellent" bands, no comparison with other people: there are no physio-approved ranges.
- Each joint is compared with its first result from a finished test. A change below `CHANGE_DEG` reads "About the same".
  These limits are provisional: shoulder 23 deg comes from the simulated arm-raise repeatability (Sprint 3 Day 5); the
  other joints have no repeatability study and use 11 deg.
- Camera estimate, not a clinical measurement. Not interchangeable with Technogym's figures.
- Nothing is sent to or read from Technogym. No Technogym artwork, wording, bands or data is used.

## Approaches considered
1. Reuse the rep tracker's exercises. Rejected: its neck and arm targets are pass marks, its arm angle stops at 180, and it has no ankle or forward-bend measure.
2. **Chosen: a small separate module** (`lib/motion-experimental/src/mobility/`) that the tracker does not use, so rep counting cannot change.
3. A 3D-landmark measure. Rejected: side-on, the 3D depth is the model's guess.

## Pass marks (frozen before the code)
SIMULATED evidence only.
- M1 clean movement: every joint within 2 deg of the true peak at 15 and 30 frames a second.
- M2 landmark noise (sd 0.3 % of picture height): within 6 deg.
- M3 a single-frame jump changes the result by no more than 2 deg.
- M4 a needed joint hidden near the peak gives no number for that try.
- M5 no number when: facing the wrong way, the wrong side is nearest, the knees bend in the forward bend, the heel lifts in the ankle bend.
- M6 an arm past vertical reads above 180.
- M7 rep-counting engine unchanged: its existing tests pass and no existing engine file is edited except the export line.
Real phones and a goniometer comparison are still needed (PHYSICAL, CLINICAL).

## Added after replaying real clips (31 Dec 2026)
- M8: a turned head gives no neck number. The nose must stay within 0.9 of the way from mid-ears to an ear; real side
  bends reached at most 0.83 at the 95th percentile (`bench/mobility/replay.ts`).
- Replay of the saved clips is plausibility only (no reference angles): neck side bends 20-40 deg, side-on arm raises
  136-169 deg. Several clips named "Neck Rotation" really show head tilts or circles.
