# Camera-to-tapping fallback keeps the camera's work — criteria (frozen 23 Dec 2026, before implementation)

## Defect (SOURCE)
`ExerciseRun.tsx` offers "Count by tapping instead" whenever `camera.error` is set, including after the camera fails
mid-exercise (a failed automatic restart). The button calls `onManual(error)`; `SessionPlayer` swaps to a new
`ManualRun` keyed `${index}-manual`, which unmounts the camera run without `finish()`. The camera's counted reps
(with measurements and analysis), holds, recorded video segments, motion track, set position and duration are
discarded, and tapping starts again at set 1, rep 0.

## Change
- The camera run finishes its own part first (same code path as "End set" / stopped) and hands it to the tapping run.
- Tapping continues from the camera's set and count (no repeated set, no lost set).
- One saved result: camera reps and holds keep their measurements in `reps` / `holds`; tapped reps and holds are counted
  only in the totals and recorded separately as `capture.manualReps` / `capture.manualHolds` (new optional fields).
  `capture.cameraFallback` keeps the error. Video segments and the motion track from the camera part are kept.
- If the camera counted nothing and recorded nothing (failure before the start), the result is exactly today's manual
  result (no change).
- The camera part is checkpointed (existing same-tab recovery) at the moment of the switch, so a reload during tapping
  recovers the camera part as a stopped result instead of losing it.

## Pass rules (UNIT / SIMULATED; physical confirmation pending)
1. Merge: camera 4 full + 1 partial, tapped 3 -> repsFull 7, repsPartial 1, `reps` has exactly the 5 camera reps
   unchanged, `capture.manualReps` 3, mode "camera", engine kept, cameraFallback = the error.
2. Holds: camera 1 completed hold + 1 tapped hold -> holdsDone 2, `holds` has 1, manualHolds 1.
3. Empty camera part (no reps, holds, video or track) -> result identical to today's manual result.
4. Position: tapping resumes at the camera's global set and that set's counted reps (alternating exercises: pairs).
5. Video segments and track from the camera part are carried through unchanged.
6. Duration = camera seconds + tapping seconds. setsDone from the tapping run's final position.
7. A reload after the switch recovers the camera part (stopped) from the checkpoint; the merged result later replaces
   that checkpoint (one attempt id per saved result: no duplicate save).
8. No layout change. Patient report wording unchanged; the test-account capture line adds "Tapped after camera
   failed: N reps".
9. `pnpm check` green; schema change is additive (optional fields).

## Addendum: reps of an unfinished exercise survive a reload (frozen 23 Dec 2026, before implementation)
Defect (SOURCE, SESSION-CHECK limit 1): `ExerciseRun` stores nothing before the exercise ends, so a reload or a killed
tab mid-exercise loses every rep of that exercise.
Change: after each accepted rep or hold (camera) and each tap (manual), the run writes its result so far to the existing
same-tab checkpoint as a "stopped" result (no video, as today). The experimental tracker gets a read-only `peek()` that
returns what `finish()` would, without closing a rep in progress or ending the tracker. On reload the existing recovery
shows that result on the "how did it feel" step, and it is saved like any stopped exercise.
Pass rules:
10. `peek()` returns the counted reps and holds, leaves the tracker running (later reps still count), and never adds
    the rep in progress; `finish()` output is unchanged (all engine tests pass).
11. The draft is built by the same code as the final result (same rep fields), status "stopped", no video.
12. Each accepted rep updates the draft; the finished result replaces it (one attempt id per save).
13. Tapping (with or without a camera part) also updates the draft after each tap.
14. No layout or wording change; `pnpm check` green.
