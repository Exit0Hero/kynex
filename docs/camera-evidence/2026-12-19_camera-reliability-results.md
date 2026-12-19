# Camera reliability 19 Dec 2026: results (criteria as frozen in a96b843, none changed; attempt 1)

| # | Result | Evidence |
|---|---|---|
| C1-1 | Browser camera errors map to permission / in-use / not-found; the hook's own failures carry unsupported / disconnected / stalled; anything else is "other" | `camera-errors.test.ts` C1-1, UNIT |
| C1-2 | English and Hindi text for every code; ExerciseRun and Try it show `cameraErrorText(code, lang)` | C1-2, UNIT; SOURCE |
| C1-3 | English texts of permission, unsupported, disconnected and stalled unchanged (asserted word for word) | C1-3, UNIT |
| C1-4 | Busy camera: "Close other apps or tabs that use the camera"; no camera: "Connect a camera or allow one" | C1-4, UNIT |
| C1-5 | `camera.error` (English) still goes to "Count by tapping instead" and diagnostics; only the shown text changes | SOURCE |
| C2-1 | First track end or stall restarts the camera once with the same facing mode and the cached model | C2 tests, UNIT + SOURCE |
| C2-2 | A second drop within 30 s, or a failed restart, shows the error; at most one restart per 30 s | C2 tests, UNIT |
| C2-3 | A start asked for by the screen resets the budget | C2-3, UNIT |
| C2-4 | Frames stop during the restart: an ordinary tracking gap. Engines untouched; sprint-a3 520/520, sprint-a, sprint-e4 and every other engine test unchanged and passing | SIMULATED |
| C2-5 | `camera-reconnect` diagnostics event with the reason | SOURCE (test) |
| C2-6 | Reconnect code lives only inside the experimental continuity watch; the original-engine path is unchanged | SOURCE (test) |

Gates: G1 typecheck passes; G2 lib/motion 41/41, lib/motion-experimental 1107/1107, web 447 pass + 12 skipped of 459
(7 new), api-server 220/220; G3 `vite build` and `check-dist` clean (the pose-model download step cannot reach Google
storage from this sandbox; limitation, not a pass); G4 bench typecheck and 7/7; G5 `git diff 513a198 -- lib/motion
lib/motion-experimental` empty; G6 replay identity 200/200 against `identity-baseline-513a198.json` (PR #60 tool).

Not verified: PHYSICAL. Owner's retest on the experimental engine: start Try it or a session, stop the camera for a moment
(cover and disable it, unplug a USB camera, or open it in another app), and check the session resumes by itself once, and
that a second drop within 30 s shows the error in the screen's language. Known limitation (accepted in the criteria): the
session video recording stops at a reconnect; counting and measurement continue.
