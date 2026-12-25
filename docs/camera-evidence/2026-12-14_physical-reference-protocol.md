# Physical reference protocol: knee angle and repetitions (DRAFT, for review; no test before approval)

**Purpose:** an independent reference for Kynex knee measurement (R1–R5 in 2026-12-14_independent-validation-criteria.md) using a supervised goniometer and a reference video. Engineering verification only, not a clinical validation.

## People and consent
- **Participant:** adult, no current knee or hip pain or injury, able to squat and lunge comfortably. Written consent for recording.
- **Supervisor/rater:** goniometer reading, safety, rep tally. Ideally a physiotherapist; a second rater if available, for inter-rater repeatability.
- **Assistant:** cameras and the time log.
- **Data:** recordings stay on the local D: drive (`D:/dev/kynex-fixtures/`), never in git or uploads.

## Equipment
- Universal goniometer, long arms, 1° graduations.
- Skin-safe markers on both legs: greater trochanter, lateral femoral epicondyle, lateral malleolus.
- Kynex phone (iQOO Neo 9) on a tripod, test account, experimental engine, diagnostics on.
- Reference video phone on a tripod, 30 fps or more, side-on.
- Tape measure, floor tape, chair or box for supported static angles, stopwatch.

## Camera placement (standardised; floor-taped)
- **Kynex phone:** 3.0 m from the participant's standing spot, lens at about 1.0 m (hip height), portrait, level. Whole body in frame with foot room.
- **Kynex views** (one block each, order randomised and recorded): front (0°), diagonal (45°), side (90°, the participant's left side to camera).
- **Reference camera:** fixed side-on (90°), 3.0 m, lens at knee height, perpendicular to the sagittal plane, for all blocks.
- **Synchronisation:** one hand clap visible to both cameras at the start of every block. The time log notes the clap time.

## Static knee angles (per view block)
1. Targets: standing (about 0° flexion), then supported positions near 30°, 60° and 90° flexion (box or chair height adjusted), each held 5 s.
2. During each hold the rater reads the goniometer on the **camera-near leg** (axis at the lateral epicondyle, arms to trochanter and malleolus), then the far leg. Record both and the time.
3. Three holds per target. The participant stands and resets between holds.
4. Convert: Kynex knee angle = 180° − goniometric flexion.

## Dynamic movements (per view block, comfortable range, self-selected pace)
- Squat: 2 sets × 5 reps (normal pace), 1 set × 5 reps (slow, about 3 s down and 3 s up).
- Forward lunge: 1 set × 5 reps per leg.
- Hold test: 1 squat held at the bottom for 5 s.
- The rater tallies completed reps live. Rep boundaries and bottoms are later annotated **blinded** from the reference video with `bench/datasets/annotate/annotate.html`.

## Repeatability
- Repeat the full static set once after a 10-minute rest (test-retest).
- Second rater, if available: independent static readings on the same holds (inter-rater).
- Annotation: about 20 % of frames re-annotated automatically by the tool (R5).

## Safety and stop rules
Pain, dizziness, loss of balance or a participant request stop the session. Supported positions only for the static holds near 90°. Nothing is pushed beyond a comfortable range.

## Records
- Time log: block, view, clap time, each hold's goniometer readings (both legs, rater), rep tallies, deviations.
- Kynex diagnostics file per set, and the reference video per block.

## Analysis (after review and data collection)
- R1: static goniometer against each method (M1–M4) at hold times (median of the 5 s hold), per view and per near/far leg. Dynamic: against annotated reference-video angles (side view only treated as approximate 3D).
- R2–R5 as in the criteria. Report goniometer test-retest and inter-rater differences as the reference uncertainty.
