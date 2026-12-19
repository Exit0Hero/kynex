# Camera reliability 19 Dec 2026: frozen acceptance criteria (before implementation)

Base: `main` at `513a198`. Branch: `feat/camera-reliability-2026-12-19`. Written before any code change and not changed
after it. At most two attempts per item; a failed item is reverted and reported. Evidence tiers as in `CAMERA_ROADMAP.md`.

## What was observed (INTEGRATION, owner's Windows laptop, Chrome and the Claude app's browser pane, 19 Dec 2026)

- O1. The Claude desktop app's browser pane refuses camera access outright (`NotAllowedError`). The app showed the English
  text "Camera permission was refused..." on a Hindi screen.
- O2. In Chrome, a running squat session (Try it) tracked the whole body (knee 165 deg), then the camera track ended and
  the session stopped with "Camera tracking stopped: Camera disconnected." The next start got no frames for 5 s and
  stopped with "Camera stopped supplying frames." A direct camera test a minute later delivered steady frames
  (1280x720, about 16 fps), so the device recovered by itself; the app had already given up.
- O3. Camera errors other than permission (`NotReadableError` "Could not start video source" when another app holds the
  camera, `NotFoundError` when there is no camera) reach the patient as raw browser English.
- O4. In development (Vite) the pose model loads in about 8 s on every start on this laptop (its disk is full, so Chrome
  cannot keep a copy). In production the server already sends the model and runtime with a 7-day cache
  (`api-server/src/web.ts`), so no change is planned for caching; recorded as an observation only.

## Scope

`artifacts/web/src/lib/pose.ts` (camera lifecycle), a new pure module `artifacts/web/src/lib/camera-errors.ts`, and the
two places that show camera errors (`components/ExerciseRun.tsx`, `pages/TryItPage.tsx`): text only, no layout change
(no new element, button or position; CLAUDE.md D-055 does not apply). `lib/motion/` and `lib/motion-experimental/` are
not touched. No API, database or migration change.

## C1. Camera errors in the patient's language, with a cause the patient can act on

Accept if (UNIT):
- C1-1 every camera failure maps to one code: `permission` (NotAllowedError, SecurityError), `in-use` (NotReadableError,
  AbortError, TrackStartError), `not-found` (NotFoundError, OverconstrainedError, DevicesNotFoundError), `unsupported`
  (no getUserMedia), `disconnected` (track ended), `stalled` (no frames), `other` (anything else);
- C1-2 every code has an English and a Hindi text; the Hindi screen shows the Hindi text;
- C1-3 the English texts for `permission`, `unsupported`, `disconnected` and `stalled` are the ones the app shows today
  (no wording change for English readers of these four);
- C1-4 `in-use` and `not-found` tell the patient what to do (close other apps that use the camera; connect or allow a
  camera) instead of showing the browser's raw message;
- C1-5 the error string passed to "Count by tapping instead" (`onManual`) and to diagnostics stays English, as before.

## C2. One automatic camera reconnect after a drop (experimental camera path only)

Applies only where the camera continuity watch already runs (experimental engine, test accounts). Real patients on the
original engine keep exactly today's behaviour.

Accept if:
- C2-1 (UNIT) on the first track end or stall in a session the camera restarts once by itself, with the same facing
  mode and the already-loaded model; the patient is not shown an error for it;
- C2-2 (UNIT) a second drop within 30 s of a reconnect, or a reconnect that itself fails, shows the C1 error as today;
  never more than one automatic restart per 30 s, so a broken camera cannot loop;
- C2-3 (UNIT) a start the patient or the screen asks for (not a reconnect) resets the budget;
- C2-4 (SOURCE + UNIT) frames stop during the restart, so the trackers see an ordinary tracking gap: no rep, hold or
  measurement is invented across it (existing Defect A/E and tracking-gap tests unchanged and passing);
- C2-5 (SOURCE) the reconnect is recorded in camera diagnostics (`camera-reconnect` event with the reason);
- C2-6 the original-engine path (no watch) is byte-for-byte the same code path as before.

Known limitation accepted in advance: the session video recorder keeps the stream it was given at the first start, so
recording stops at a reconnect (counting and measurement continue). Re-attaching the recorder is out of scope.

## Global gates

- G1 `pnpm typecheck`; G2 all package tests pass, no existing test changed or removed; G3 web build (`vite build` +
  `check-dist`; the model download step cannot run in this sandbox); G4 `bench:typecheck` and `bench:test`;
  G5 `git diff 513a198 -- lib/motion lib/motion-experimental` is empty; G6 replay identity on the committed development
  clips (`bench/camera/identity.ts` from PR #60, 200 replays) identical, since no engine file changes.
- Not reachable here: PHYSICAL (a real camera drop on the owner's laptop or phone). The owner's retest: start Try it on
  the experimental engine, cover/disable the camera for 2 s or unplug a USB camera, and confirm the session resumes.
