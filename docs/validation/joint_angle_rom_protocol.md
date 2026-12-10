# Validation protocol: joint angles and range of motion (Phase 4, VP1)

Status: **draft for QI Spine review, not started.** Prepared 7 Dec 2026. No participant has been recorded under this
protocol and no accuracy is claimed. Acceptance limits are left to QI Spine; this document only fixes how the comparison
will be made, so that the limits can be set before any data is seen.

## Question
How closely do the experimental engine's per-rep measurements (`analysis` in a saved session) agree with an independent
reference, per exercise, camera view and phone, for:
1. **Joint angle at the end of the movement** (absolute), e.g. knee angle at the bottom of a squat.
2. **Range of motion relative to rest** (`rom.excursion`): change from the person's own resting angle.
3. **Timing** (rep duration, out / peak / return phases) and **speed** (degrees per second).
4. **Left/right** (which side moved; bilateral symmetry).

## Reference methods (one or more, chosen with QI Spine)
| Reference | Measures | Notes |
|---|---|---|
| Universal goniometer, read by a physiotherapist | static end-range angle | Clinically standard; the participant holds the end position; reader blinded to the app's value |
| Inertial sensors (IMU) on the segments | angle over time | Time-synchronised to the phone with a clap or a light flash in view |
| Optical motion capture (markers), if a laboratory is available | angle over time, 3D | Strongest reference; the phone records at the same time from a fixed position |
| Frame-by-frame annotation by two independent human reviewers | timing, side, rep boundaries | Not for angles; Claude (the developing AI) is never a reviewer |

## Exercises and views (first round)
Squat (front, 45 deg, side), shoulder flexion (side), shoulder abduction (front), seated knee extension (side). Each in
the exercise's designed view plus one off-axis view, because view dependence is a known risk (CAMERA_ROADMAP.md, Phase 4
investigation: up to 16 deg difference in excursion between views for one person).

## Participants and recording
- Adults who consent in writing to a research recording; number set with QI Spine (a typical agreement study uses about
  15-30 participants with 5-10 reps each). Clinical approval is obtained before any patient takes part.
- Phones: at least the owner's test phone and one other model; 30 fps; diagnostics on, so every set can be replayed.
- Phone placement fixed and measured (height, distance, angle); lighting recorded.
- Per participant: resting position held 3 s, then 5-10 reps; for the goniometer, end positions held 3 s.
- Recordings and reference data stay within the authorised research scope; nothing identifiable is committed to the
  repository. The data split (development / held-out) is assigned and recorded before any engine is run on it.

## Analysis (fixed before data collection)
- Pair each rep's app value with the reference value for the same rep (time-aligned).
- Agreement: mean difference (bias) and 95% limits of agreement (Bland-Altman), per exercise and view.
- Mean absolute error and ICC(2,1) (absolute agreement) for angles and excursions.
- Timing: absolute difference in rep boundaries and phase times (ms); side: proportion correct, with ambiguous reported
  separately (never counted as correct or wrong).
- Report every view, phone and exercise separately; no pooled headline that mixes them. Reps the app marked "not
  assessed" are counted and reported, never dropped silently.
- The engine is frozen (commit recorded) before the held-out data is processed; no change after seeing it.

## Acceptance
To be set by QI Spine per measurement and exercise **before** data collection (for example, a limit on the 95% limits of
agreement for relative range of motion). Until then the measurements stay labelled "experimental, not clinically
validated" in the clinician report.
