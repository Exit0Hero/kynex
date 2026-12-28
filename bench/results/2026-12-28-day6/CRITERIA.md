# Day 6: device and environment robustness, frozen criteria (28 Dec 2026, before any run)

Directive items: low light; camera distance; supported angles; fast and slow movement; frame rates; phone and laptop;
prolonged sessions; full exercise-library regression.

**What can be measured here:** no new real recordings exist, so real-world conditions are covered by simulation
(SYNTHETIC) and by the existing recordings; phone figures are QUOTED from earlier sessions, not re-measured.

## Environment matrix (SYNTHETIC, new `bench/camera/environment-matrix.ts`)
Every rep-counted exercise the generator can move, at its intended view, 6 reps, patient setting. One factor varied at
a time from the default (30 fps, person filling the picture as today, clean landmarks, 2.4 s movement):
- **Distance:** person's picture size x 0.4, 0.6, 0.8, 1.0, 1.2 about the picture centre.
- **Low light (proxy):** landmark noise SD 0, 0.004, 0.008, 0.015 (picture units) together with landmark confidence
  0.99, 0.8, 0.65, 0.55 (dark scenes give noisier, less confident landmarks). Real low-light footage is not available.
- **Speed:** whole movement 0.8, 1.2, 2.4, 4, 6 s.
- **Frame rate:** 10, 15, 20, 24, 30, 60 fps.
- **E1:** no cell counts more than the 6 reps performed (no invented reps in any condition).
- **E2 (report):** reps counted per cell; the conditions where counting stops are named.

## Existing evidence, re-cited not re-run
- Angles: `docs/CAMERA_VIEW_SENSITIVITY.md` (Day 2), form sweep (Day 4), D-FORM-2 (Day 4 follow-up).
- Prolonged sessions: Day 5 long session (30 min, D1-D3 pass).
- Phone and laptop: QUOTED from `bench/results/2026-12-25-phone-session/`, the 27-28 Dec phone sessions and the
  roadmap.

## Full library regression
- **E3:** with every switch at its default, today's synthetic patient row, the 65 clips, and the gap, form and
  occlusion sweeps are identical to their Day 3-5 results (nothing changed for patients today).
