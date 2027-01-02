# Sprint 3 Day 6: personal baseline and timestamped data (criteria frozen before Day 6 code)

Rows S3-9 and S3-10 of `docs/sprint-3/ACCEPTANCE-CRITERIA.md`, made exact. Engine side only (`lib/motion-experimental`):
types and logic, no database migration, no API change, no screen, nothing wired into the app, nothing on for patients.
Tier: UNIT (S3-9, S3-10) and SIMULATED (the synthetic sessions that feed them). The data format is the one proposed in
`docs/architecture/DATA-SCHEMAS-AND-API.md` sections 3 and 4.

## What is built
1. `assessment/baseline-session.ts`: a baseline-session controller, steps in this fixed order:
   camera quality -> neutral capture (calibration) -> pain before -> comfortable movements -> measurement -> record.
   It shows prompts from one fixed list, never passes the tracker's own coaching cues on, has no repetition target
   (the movement step ends when the caller says the person has finished, or at a time cap), and can be stopped at any
   step (stopped by the person: no record made, a safety event logged).
2. Prescribed limits as an input: a `PrescribedLimits` value (version id, metric, side, working range, safety maximum,
   each nullable) given to the controller, copied and frozen on entry, and never returned for writing. `null` means
   "no limit set" and is handled explicitly. Values beyond a set safety maximum give a `beyond-prescribed-limit` safety
   event (with `beyondWithUncertainty`); nothing is shown live by the engine (`shownLive: false`). The engine never
   proposes, raises or writes a limit.
3. The baseline record gains optional `pain` (before / after, 0-10 or null) and `limitVersionId`; records made before
   today keep verifying unchanged.
4. `measurement/timeline.ts`: a timeline recorder producing `TimelineEvent`s of the 19 kinds in the data document, from
   tracker frames and events plus the controller's own steps, sorted by time on one clock (ms from exercise start).
5. `measurement/series.ts`: encoder and decoder for the measurement series (uint32 t ms, then per channel int16 value
   x10 with -32768 = not measured, uint8 confidence 0-255, uint8 flags; bit 2 "interpolated" must always be 0), plus a
   recorder fed by the tracker's measurement-stream samples through a new optional hook (absent = no change).

## Rules
| Rule | Pass when |
|---|---|
| S3-9a | No prompt the controller can produce, in any step, contains "further", "more", "deeper", "push", "harder", "beyond" or a number of repetitions; the controller's state and output have no repetition target; tracker "partial" cues fed to it never reach its prompts (tests) |
| S3-9b | Prescribed limits are read-only to the engine: the limits object given in is frozen, mutating the caller's copy afterwards changes nothing in the engine, and no exported function returns or writes a limit (tests) |
| S3-9c | With "no limit set" (null), a session with large movements produces no `beyond-prescribed-limit` event and the record's `limitVersionId` is null; with a safety maximum set, a value beyond it produces exactly one event per movement (test) |
| S3-9d | A restricted synthetic person (squat 30 deg knee bend, arm raise 50 deg, below the counting edges) completes the controller and makes a baseline record with a usable summary (SIMULATED, seed 501) |
| S3-9e | Pain before is required before the movement step, stored in the record as given (0 stored as 0, not asked stored as null), and pain after is stored when given |
| S3-9f | The baseline record and a weekly record after it pass `verifyChain`; changing the stored pain breaks it; the Sprint 2 Day 6 record tests still pass unchanged |
| S3-10a | Series round trip: every measured value decodes within 0.05 of the original (exact to 0.1 unit), times exact to 1 ms, on synthetic sessions and edge values (-3276.7, 0, 3276.7); values outside that range are refused, never clipped |
| S3-10b | The "not measured" marker survives: null encodes to -32768 and decodes to null, never to 0; a real 0 decodes to 0; a stream with mixed nulls round-trips with the same null positions |
| S3-10c | Every one of the 19 timeline kinds is produced in synthetic session tests; events are in time order on the exercise clock |
| S3-10d | Size at most 30 KB per minute at 30 fps with 2 channels (header included) |
| S3-10e | The interpolated flag is never set: the encoder refuses it and the decoder refuses data carrying it |

Plus G1 (12 of 12 identical) and G2 (25 of 25 identical) with every switch off, G3 (`pnpm check` exit 0; no PR so no
CI), G5 (nothing new on for patients; the new hook defaults to absent). At most two attempts per rule; a failed rule is
recorded and kept. Not judged here: any clinical meaning of a limit, pain score or baseline value (physiotherapist, C4).
