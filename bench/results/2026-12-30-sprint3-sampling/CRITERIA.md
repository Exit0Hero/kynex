# Sprint 3: recording-rate benchmark criteria (frozen 30 Dec 2026, before any run)

Owner's request (30 Dec 2026, item 4): benchmark the existing 10-per-second joint-position recording against 15, 20 and
30 per second, and choose the recording architecture from measured evidence; keep reliable native timestamps; avoid
duplicate processing; reuse `SessionReport.tsx`, the recording, the skeleton replay, the per-rep charts and pain.

## What exists today (SOURCE)
- `artifacts/web/src/lib/track.ts` `TrackRecorder`: 19 joints, world position in mm (int16), **fixed 10 per second grid**:
  sample n is assumed to be at exactly n x 100 ms (the real frame time is dropped); gaps are **filled by repeating** the
  next frame; a missing joint is stored as **0 mm** (`clamp(undefined)` = 0). Fed with the measured (smoothed) frame
  (`ExerciseRun.tsx:786`). Replayed by `FigurePlayer`.
- `artifacts/web/src/lib/videos.ts` `VideoRecorder.mark`: a second 10 per second recording (body outline in image
  coordinates) timed with `performance.now()` at drawing time, for the on-phone video overlay; `trackOffsetMs` links
  the two clocks.
- The tracker itself measures every frame (camera rate, about 30 per second); none of its angle trace is stored.

## Inputs
- **SIMULATED (ground truth):** squat, shoulder abduction (alternating), marching; slow, normal, fast; disturbance sets
  clean, noise, irregular (interval jitter and drops), combined; camera 30 fps (main) and 15 fps (where 20 and 30 per
  second equal "every frame"). Development seeds 101-120; **validation seeds 501-520, decision taken on validation only**.
- **RECORDED VIDEO (no angle ground truth):** the 65 private clips (`poses-gpu-full`, outside the repository), each at
  its recorded frame rate with native timestamps; split by the frozen map (dev / val / test / heldout / neg); the
  decision uses val + test + heldout; the full-rate pipeline output is the reference.
- Same pipeline as the patient engine for the angle (`PoseSmoother` with peak refinement, experimental tracker); the
  reference is every processed frame.

## Options compared
Rates 10, 15, 20, 30 per second (30 = every frame at a 30 fps camera), each in two timing modes:
- **grid** (today): first frame at or after each n x (1000 / rate) ms, stored as if exactly at that time, gaps filled by
  repetition;
- **native**: the same frame choice, stored with its own timestamp (1 ms), gaps left as gaps (no fill).
For each, two uses: (a) angles recomputed from the stored stream (sampled angle, linear interpolation between samples,
never across a gap longer than 2 sample intervals); (b) skeleton replay (joint positions interpolated the same way).
A further architecture is compared: **angle series at camera rate** (the Sprint 3 measurement stream, S3-10 format)
plus the skeleton at a lower rate.

## Measures
| # | Measure | Definition |
|---|---|---|
| M1 | Joint-angle accuracy | per-sequence RMS of (reconstructed - reference) angle over measured times; p95 over sequences, deg |
| M2 | Peak-angle preservation | per rep (reference reps): reconstructed peak - reference peak; median and p95 of absolute value, deg; synthetic also against ground truth |
| M3 | Movement-phase timing | per rep: time of peak, and time the angle first passes 20 % of the rep's excursion; p95 absolute error, ms |
| M4 | Replay synchronisation | time stored for a sample minus the true frame time; p95 and max absolute, ms; share of samples that are fill (invented by repetition) |
| M5 | Angular velocity | central difference (deg/s) after the same reconstruction, against the reference: RMS error / RMS reference velocity (%); per-rep peak velocity error, median % |
| M6 | Processing latency | host time per camera frame for recording (add) and per minute for encoding, microseconds; host machine, **not a phone number** |
| M7 | Battery | **PENDING PHYSICAL** (needs a phone discharge test). Reported only as a host CPU proxy (microseconds of recording work per second), labelled as a proxy, never as battery |
| M8 | Memory and storage | bytes per minute stored (raw, base64 as saved today, gzip measured on the data); in-memory size during a 30-minute session |
| M9 | Skeleton position error | interpolated joint position vs every-frame position, wrists and ankles included; p95, mm |
| M10 | Missing stored as zero | share of stored joint values that were missing in the frame and written as 0 mm (real clips) |

## Rules (engineering rules, not clinical thresholds)
| Rule | Pass when |
|---|---|
| SR-1 | M1 p95 at most 1.0 deg (synthetic validation, normal and slow speed; and real clips) |
| SR-2 | M2 p95 at most 1.0 deg (well inside the Day 7 MDC95 of 3.8-9.4 deg) |
| SR-3 | M3 p95 at most 50 ms for both peak time and movement start |
| SR-4 | M4 p95 at most 5 ms and max at most 34 ms (one frame at 30 fps); fill share 0 % |
| SR-5 | M5 relative RMS at most 10 %; per-rep peak velocity error median at most 10 % |
| SR-6 | M6 at most 0.05 ms per camera frame for recording (inside G6's 0.5 ms budget for all new work) |
| SR-7 | M8 at most 5 MB stored per 30-minute session for all streams together (base64, as saved today) |
| SK-1 | M9 p95 at most 15 mm at normal speed (replay looks continuous) |
| SK-2 | M10 = 0 for any option chosen (a missing joint is "not measured", never 0) |

## Decision rule (frozen)
1. If an option passes SR-1 to SR-7 and SK-1, SK-2 **with angles taken from the skeleton stream alone**, choose the
   lowest such rate: one stream, no duplicate processing.
2. Otherwise choose **angle series at camera rate** (it passes SR-1 to SR-5 by construction, quantisation 0.1 unit,
   checked) **plus the skeleton at the lowest rate passing SK-1, SK-2, SR-4, SR-6, SR-7**.
3. Native timestamps are kept in every case where grid timing fails SR-4.
4. Fast speed and the fast-movement case are reported; if the chosen option fails a rule only at fast speed, that is
   recorded as a limitation, not hidden, and does not change the choice unless the owner asks.
5. Battery (M7) stays PENDING PHYSICAL; the choice is provisional until a phone test confirms no measurable battery or
   heat difference between today's recording and the chosen one (protocol in the result file).

No code in the app changes from this benchmark in Sprint 3 (storage format changes are Sprint 4, after approval).
