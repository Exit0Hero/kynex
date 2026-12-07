# Phase 3 preparation: exercise catalogue audit (experimental engine, 7 Dec 2026)

Source: `lib/motion-experimental/src/exercises/*.ts` and `tracker.ts`, read and dumped by script (no behaviour change).
All 25 definitions are `calibration: "draft"`: no threshold has clinical sign-off. Rep counts in this repo have been
compared only with the owner's own counts in a few phone sessions, never with independent annotation.

## Shared rep rules (every exercise; RepRule defaults)
Progress = (metric - rest) / (target - rest).

| Stage | Default |
|---|---|
| Rep starts | progress 0.35 |
| Rep ends (back to start) | progress 0.15 |
| Full rep | progress 0.85, plus the end position held `holdMs` |
| Partial rep ("not far enough") | progress 0.5 |
| Shortest rep | `minRepMs` (default 500 ms) |

Form faults are judged once per rep, at the end. A fault counts against the rep if it was present at the peak (within
0.08 progress) or for 40% of the rep, after a 400 ms persistence gate. Counting needs these gates, in order:
1. placement (fix 2.2);
2. visibility of the required landmarks (350 ms grace);
3. camera view (side/front; 700 ms debounce);
4. a 1.5 s still start-position baseline.

## Priority exercises
| | Squat | Shoulder flexion | Shoulder abduction | Seated knee extension | Glute bridge | Forward lunge |
|---|---|---|---|---|---|---|
| Camera view | front | side | front | side | side | side |
| Position | standing | standing | standing | seated | supine | standing |
| Sides | bilateral (mean of both knees) | unilateral (one arm per set) | **alternating** (each arm raise is a rep) | unilateral | bilateral | **alternating** |
| Metric | knee angle hip-knee-ankle (3D) | arm elevation | arm elevation | knee angle | hip angle shoulder-hip-knee | front knee angle |
| Rest / target | 168 / 100 deg (rest adapts by up to 20 deg) | 30 / 150 deg | 30 / 150 deg | 100 / 165 deg, held 1.5 s | 125 / 165 deg, held 1.5 s | 165 / 100 deg |
| Counting landmarks (framing, fix 2.2) | shoulders, hips, knees, ankles | shoulders, hips (+ elbows, wrists required) | same as flexion | shoulders, hips, knees (+ ankles required) | head to feet (floor: pre-2.2 box) | shoulders, hips, knees, ankles (+ feet required) |
| Form checks | knee valgus (knees < 0.8 x ankle width below 145 deg), trunk side lean | elbow bent, leaning back | elbow bent, trunk side lean | leaning back | heel lift (vs own rest) | knee past toes, leaning forward |
| Form-only landmarks (not needed to count) | none | none | none | none | heels, feet (29-32) | none |
| Evidence available | Mendeley dev-split front videos (rep counts of the app only, no human truth); 3 phone sessions (owner's counts: 10 vs 11 [P3-1], 8 vs 8) | 1 phone session (8 vs 8) | 1 phone session (6 by owner vs 11 + 2 partial [P3-2]) | none beyond synthetic tests | 23 Nov phone test (heel-lift false alarms fixed then) | none beyond synthetic tests |

## Known defects and limitations
- **P3-1 (open):** physical session 26da4862 counted 11 squats for 10 performed (Experimental). Not reproduced. The session's
  diagnostic landmarks were not saved, so it cannot be replayed; the cause is not yet found. A new physical squat set
  with diagnostics on is needed to investigate it.
- **P3-2 (clinical decision):** alternating exercises count each single-arm (or single-leg) movement as a rep. The
  target (e.g. 10) does not say whether it is per side or in total. No change until QI Spine confirms.
- **Side-view squat counts 0:** the squat is defined front-on; side-on it pauses as wrong view (recorded video
  S2/003/004). Intended, but patients get no reps if they stand side-on; the guidance "Please face the camera" is
  given.
- **Original vs Experimental squat:** Original counted 0-1 reps on the front-view dev videos where Experimental counted
  8-15 (Phase 2 baseline). The rest-adapt change (c08cb7c) lives only in the experimental engine.
- **Seated knee extension:** the ankles are required by the metric but not boxed (as before 2.2); if the feet are cut
  off, counting stops through the visibility gate ("I can't see your feet"), not the box.
- **Thresholds:** all draft. Rest/target angles, the 0.85 full and 0.5 partial fractions, hold times and form-fault limits
  are engineering defaults, not clinical prescriptions.

## Questions for QI Spine (clinical sign-off needed)
1. **Head visibility for squat** (and other lower-body exercises): may counting continue with the head out of frame?
   Approved for experimental development only.
2. **Counting versus assessment landmarks:** which joints must be visible to count a rep, and which only to assess form?
   When an assessment joint is not visible, should the rep be counted without a form score (current experimental
   behaviour: counted; form score withheld, FA2)?
3. **Rep definitions:**
   - Alternating exercises (abduction, lunge): is a rep one movement of one side, or a left-plus-right pair? Does the
     target apply per side or in total?
   - Unilateral exercises (flexion, knee extension): are sets done per side in sequence (current), and does the target
     apply per side?
4. **Full versus partial reps:** is 85% of the target range right for a full rep, and 50% for a partial? Should partial
   reps count toward the target?
5. **Target ranges per exercise** (table above), including the 1.5 s holds for the bridge and knee extension.
6. **Form-fault limits:** knee valgus ratio 0.8; trunk lean limits; whether a faulty rep counts as complete (currently
   not full).
7. **Side-on squat:** should a squat done side-on be counted (a side view allows depth measurement), or should the
   patient be asked to face the camera (current)?
