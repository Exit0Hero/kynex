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

## First phone try-out (31 Dec 2026): failed, two causes found and fixed
- **Nothing tracked with the phone held at chest height.** The camera's person lock needs a shoulder and a hip, so every
  frame was dropped (reproduced: markers in 0 of 86 checks). The neck now locks on the head and shoulders
  (`lib/mobility-camera.ts`); the other movements keep the whole-body lock, and the camera restarts between them.
- **Frozen screen after the camera opened.** The model's first run sets up its graphics code: 5.7 s blocked on the laptop.
  It now runs once on a bundled picture before the camera opens (`warmPose`); picture after 0.6 s, no long freeze.
- **Tilted start.** Up to 15 degrees was accepted as "straight" and shifted the neck result (two clips, about 14 degrees).
  The limit is now 7. The earlier replay values for lateral-flexion-3 (21 left) and rotation-9 were wrong for this reason.
- Evidence: INTEGRATION on a laptop with recorded chest-up footage (one side real, the other mirrored). PHYSICAL: pending.

## Neck method changed: protocol 2 (31 Dec 2026, owner's decision)
- The neck is a lever on the shoulder line. Shoulder to shoulder is the fixed base; upright, the neck makes a right angle
  with it on both sides; the movement away from that is the result. Before, the slope of the ear line was compared with
  the shoulders.
- The lever turns 0.15 shoulder widths above the middle of the line, about the base of the neck (provisional: the
  camera's shoulder points are the joints, which lie lower), and ends midway between the ears.
- The shoulder line is steadied over about 200 ms; the head is not. A tilted or turning phone cancels out (simulated).
- At the start the line must be within 12 degrees of level; during a try it may move 15 degrees, else the try is lost.
- One ear may be faint during a bend (never both), and the screen says why a try did not count.
- The two methods give different numbers for the same movement: 21-22 against 26-28 degrees on the same chest-up clip.
  Neither has been compared with a hand-held angle tool. Protocol 1 results are never compared with protocol 2.
- CHANGE_DEG for the neck was chosen for protocol 1 and is still provisional.
- Evidence: SIMULATED and INTEGRATION (laptop, recorded footage). PHYSICAL: pending.

## Own shoulder line first, white drawing: protocol 3 (31 Dec 2026, owner's decision)
- Step one of the neck test learns the person's own shoulder line, once both shoulders are inside the picture and steady
  for about a second. It does not have to be level. Only more than 30 degrees (phone far from upright) is refused.
  Protocol 2 refused more than 12. Uneven shoulders up to 12 degrees change the result by at most 2 (simulated).
- An upright head may be straight to the shoulder line or to the picture, so uneven shoulders are not called a tilt.
- The camera cannot tell uneven shoulders from a tilted phone, so the slope is not shown, saved or reported.
- The whole camera picture is shown for the neck: filling a tall screen cut the shoulders off.
- **Defect found and fixed:** the picture used to warm up the tracker (`warmPose`) left it looking in the wrong place. A
  whole body was squeezed onto the face for about 7 s, shoulders at mouth height (3 of 3 runs; 0 of 3 after the fix).
  Results saved from builds f46a61bb and 2c5bbcfa may be affected; e2ef8994 had the same warm-up.
- Evidence: SIMULATED and INTEGRATION (laptop, recorded footage, six of six tries). PHYSICAL: pending.

## Protocol 4: shoulders kept still (owner, 31 December 2026)

Owner: a little shoulder movement is normal and belongs in the calculation; too much must bring "Keep your shoulders still.
Move only your neck", and people are always reminded.

- **Always:** the reminder stands under the instruction during the neck test.
- **A little** is taken out of the angle. Tilt: the neck is read against the shoulder line of that moment. Lift: a shrug makes
  the neck look shorter than a bend of that size explains; beyond 0.10 neck lengths this is taken out.
- **Too much** (over 7 degrees of tilt or 0.20 neck lengths for 0.2 s): the reminder becomes the main message, with rings on
  the shoulders and a short vibration where the phone can. It stays at least 1.8 s and until the shoulders are back. The try still counts.
- **Far too much** (over 15 degrees, or 0.40 neck lengths): the try does not count and the screen says why.
- Shoulders sliding sideways are not judged: a phone moving in the hand looks the same.

Limits come from recordings (`bench/mobility/shoulders.ts`): clean bends tilt under 5 degrees and rise at most 0.10. They are
engineering values, not clinical ones. Evidence: simulated tests; replay, where the warnings outside a bend were people really
lifting their arms and shoulders; laptop with a recorded clip. Not yet on a phone.
