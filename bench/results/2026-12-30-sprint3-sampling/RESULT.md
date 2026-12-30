# Recording-rate benchmark: result (30 Dec 2026)

Criteria frozen before the run: `CRITERIA.md` (commit 3a8892d8). Script: `bench/sprint-3/sampling-study.ts`. Full table:
`sampling-study.md`. Evidence: SIMULATED (synthetic, validation seeds 501-520 decide) and RECORDED VIDEO (52 of the
private clips, excluding "neg" and unmapped; reference = every processed frame; no angle ground truth). Host numbers
are from the laptop, not a phone. **Battery: PENDING PHYSICAL.**

## Decision (frozen rule 2)
**Store the exercise angle for every camera frame (the Sprint 3 measurement stream) and the replay skeleton at 10 per
second with native timestamps** (the frame's own time, gaps left as gaps, missing values marked, never 0).
- Rule 1 (one stream for both) has no passing option: no skeleton rate passes the angle rules on every data set.
- Rule 2: the lowest skeleton rate passing replay, timing, cost and storage rules is 10 per second with native timing.
- Rule 3: native timestamps are required: today's grid timing fails SR-4 at every rate.
- Provisional until the phone battery and heat test (protocol below).
No app code changed: the storage change is a Sprint 4 item (database and recorder), after approval.

## Main numbers (decision data; full table in `sampling-study.md`)
| Option | Angle RMS p95 (deg) synthetic / real | Peak error p95 (deg) synthetic / real | Velocity RMS error % synthetic / real | Replay timing error p95 / max (ms), invented frames | Skeleton p95 (mm) synthetic / real | KB per minute (base64) |
|---|---|---|---|---|---|---|
| **Today: 10 per s, grid** | 1.93 / 3.22 | 30.42 / 1.20 | 25.1 / 42.2 | 40.4 / 99.1, 0.1 % (real: 34 / 67, 1.3 %) | 7.9 / 16.9 | 89 |
| 10 per s, native | 0.85 / 1.39 | 1.29 / 0.82 | 19.5 / 27.3 | 0.5 / 0.5, 0 % | 5.9 / 7.9 | 93 |
| 15 per s, native | 0.58 / 0.03 | 0.75 / 0.04 | 13.4 / 0.6 | 0.5 / 0.5, 0 % | 4.1 / 0.7 | 141 |
| 30 per s, native | 0.24 / 0.03 | 0.51 / 0.04 | 4.3 / 0.6 | 0.5 / 0.5, 0 % | 0.8 / 0.7 | 258 |
| **Chosen: angle every frame + skeleton 10 per s native** | quantisation only (0.1 unit) | quantisation only | as every frame | 0.5 / 0.5, 0 % | 5.9 / 7.9 | 93 + 23 = 116 (3.4 MB per 30 min) |

Synthetic rows: validation seeds, 30 fps camera, normal speed. Real rows: val + test + heldout clips.

## Findings
1. **Today's grid timing distorts the replay in time:** a sample is stored as if exactly on the 100 ms grid, so the
   figure is up to one interval early or late (p95 about 40 ms, max 99 ms), and frames are invented by repetition across
   gaps (1.3 % of samples on real clips). With native timestamps both go to below 1 ms and 0 %.
2. **Angular velocity cannot come from a 10 per second stream:** 20-42 % RMS error. It needs the every-frame angle.
3. **Peak angle from a 10 per second grid stream can be badly wrong:** p95 30 deg on synthetic normal speed (the peak
   moves to the wrong time across a filled gap). Today's report takes peaks from the tracker, not the track, so patients
   are not affected; a future report must not compute angles from today's track.
4. **The real clips are 15 fps**, so 15, 20 and 30 per second all equal "every frame" there (identical rows). Phones
   that deliver 30 fps would make the every-frame streams about twice as large; the 5 MB budget still holds.
5. **Joints the pose model guessed are stored as if seen:** 17-23 % of stored joint values on real clips had visibility
   below 0.5, with no flag. The Sprint 4 recorder must store a visibility flag per joint (or "not measured").
6. **Missing stored as zero:** 0 % in these data (every processed frame had all joints); the code path that writes
   0 mm for a missing joint (`track.ts` `clamp(undefined)`) still exists and must go in Sprint 4.
7. **Host cost** of recording is about 0.3-1.7 microseconds per camera frame for every option (rule SR-6: 50).

## Limitations (recorded, not hidden)
- The movement-timing measure (time of peak) is affected by plateaus and by the 0.1 unit storage step: on the real
  clips even an identical stream shows one-frame (67 ms) differences from ties. The frozen definition is kept; SR-3 is
  reported as failed for the angle-from-skeleton options, and SR-3 does not apply to the chosen option (angles every
  frame).
- The synthetic ground-truth angle series did not line up with rep windows in a check, so no ground-truth column is
  reported; the reference is every processed frame, as frozen.
- Reconstruction uses the stored angle (option a); today's track holds world positions only, so metrics that need
  image positions could not be recomputed from it at all, another reason to store the angle itself.
- Battery and heat: not measured.

## Phone test still needed (PHYSICAL, owner)
Same phone, full charge, screen brightness fixed, 30-minute camera session twice: today's build and a build with the
chosen recording (test account). Record battery % used and the phone's temperature warning (if any) for each. The
choice stands unless the chosen recording uses measurably more battery (more than 2 percentage points per 30 minutes).
