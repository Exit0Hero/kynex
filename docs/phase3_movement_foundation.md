# Phase 3 preparation: movement-recognition foundation (squat, shoulder flexion, shoulder abduction)

7 Dec 2026. Experimental engine only; the Original engine is not changed. Nothing here changes a clinical threshold or the
P3-2 counting convention; items marked **QI Spine** wait for clinical confirmation. This is a plan: no item below is
implemented yet except where a commit is named.

## Evidence base
- **Replayable sessions (MR5, f4699c3):** in diagnostic mode every frame now keeps the raw model output (33 image and 33
  world landmarks) and the tracker state. Offline replay reproduces the app's counts exactly (recorded video 002/003/004).
  From the next phone session on, every set can be replayed through a changed tracker before it reaches the phone.
- **Recorded video:** Mendeley development split only (persons 001-008, 010-014, 016-022; squat front and side views).
  Validation (009, 015) and test persons (023, 024, 026) stay sealed. No public shoulder flexion/abduction set is in use.
- **Ground truth:** the owner's own counts are useful but are not independent annotation. They are recorded with their
  status (confirmed / not given / sequence uncertain). The app's count is never ground truth. Independent annotation
  (not by Claude) is needed before any accuracy claim.

## Current state, gaps and proposed approach

| Capability | Today (experimental tracker) | Gap | Proposed approach (engineering) |
|---|---|---|---|
| **Movement phases** | Two phases: rest and active. A rep starts at 35% of the range, ends back at 15% (adapted to the person's rest); continuous reps split at a turning point near the top | No descent / bottom / return phases; a rep in progress continues across a tracking gap or a form-replay pause (B2 rep of 7.8 s); stepping was a rep (D-MR-1, attempt 1 in f4699c3) | Explicit phases rest, descent, bottom (or top for arms), return, from the smoothed metric and its rate of change, timed in ms (R-LL). A rep in progress is cancelled after a tracking or placement gap longer than a set time (to be fixed in criteria). Phase changes recorded in the diagnostics |
| **Full and partial reps** | Full = reached 85% of the range, held `holdMs`, and no form fault at the top; partial = reached 50% and lasted 500 ms | A form fault turns a full-depth rep into "not complete": movement detection and clinical form assessment are mixed | Each rep gets three separate results: movement detected, depth reached (fraction of range), form result. The counting rule that combines them stays as today until QI Spine answers Q4 and Q6 |
| **Isometric holds** | HoldRule (time in zone, hold broken after leaving) for hold exercises; `heldMs` at the top of each rep | None of the three exercises has a hold; time at the top is measured but not reported | Report time at the bottom (squat) or top (arms) per rep; no hold target added without QI Spine |
| **Left / right** | Flexion: one arm per set, side chosen by the app; abduction: alternating, each single-arm raise is a rep (P3-2) | No check that the arm that moved is the expected one; per-side counts exist but are not verified | Per-rep side detected from which arm moved (compared with the expected side); mismatches flagged, not counted differently. **P3-2 unchanged until QI Spine confirms** |
| **Confidence** | Per-frame visibility and presence gates; FA1/FA2 mark form checks that could not be assessed | No per-rep confidence: a rep tracked through poor frames looks the same as a clean one | Per-rep confidence from: share of active frames with all counting landmarks present, frame rate during the rep, view stability. Low-confidence reps are flagged for the clinician, not silently dropped |
| **Joint-angle trajectories** | Movement track at 10 Hz (joint positions, for the doctor's replay); per rep only the peak value | No per-rep curve | Per rep: the metric resampled over the rep (e.g. 21 points from start to end), time down and time up, peak |
| **Relative range of motion** | Best value per exercise and previous best; rest adapts to the person (squat) | Range is judged only against fixed draft targets | Per rep: range relative to the person's own resting value and to their own best in the session and previous sessions. Fixed targets unchanged (draft, QI Spine Q5) |
| **Detection vs clinical form** | Faults are judged per rep and decide "full" | See full and partial | As above: detection, depth and form reported separately; the app's counting rule is a separate, configurable combination |

## Criteria to freeze before implementing each item (drafts, to be finalised and frozen one item at a time)
- **Phases:** on replayed sessions, every rep the owner confirms has exactly one descent, one bottom and one return; no
  rep spans a gap longer than the limit; event times identical at 15 and 30 fps within one frame (as L1).
- **Detection vs form:** counts unchanged on all existing tests and recorded videos when the combining rule is set to
  today's behaviour; the three results present on every rep.
- **Confidence:** reps from frames with counting landmarks missing (presence < 0.5) more than a set share are flagged;
  the clean recorded videos give no flagged reps.
- **Trajectories / relative range:** computed values equal the tracker's own peak and rest within rounding; stored
  size per rep bounded.
- **Side check:** on replayed abduction sets, the detected side matches the alternating pattern the owner reports.

## Next physical session (combined, when the owner is available; diagnostics on, full frames saved)
1. Walk in, step toward the phone, step away, turn: expected 0 reps and 0 partials (MR4).
2. Squat 8, owner counts (MR4, P3-1); the first 3 with the head cut off (G11a repeat not needed, optional).
3. Side-on squat with the feet below the picture: framing line names the feet (G11b) and is spoken (D-FB-1 trace).
4. Shoulder flexion 8 per side and abduction 8 per arm: baseline replayable sets for the Phase 3 items above.
The owner says the step numbers aloud or notes times, so the replay can be aligned.

## Questions for QI Spine added by this plan
- Should a full-depth rep with a form fault count toward the target (today: no)?
- For alternating exercises, should the app check that the arms alternate, and what if the same arm moves twice?
- Should time at the bottom of a squat (or top of an arm raise) be reported, and is there a minimum?
