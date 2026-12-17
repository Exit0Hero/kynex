# Full-session timeline PDF (experimental, test accounts only)

This extends the existing session PDF with monotonic device-clock phase intervals, absolute UTC timestamps, and camera rep/hold events mapped to the first captured track frame. Manual tap/hold events are app interactions, not observed biomechanics. The new timing record is session-scoped browser storage: it survives same-tab reload/navigation but is not uploaded or synced to other devices. Hidden/disconnected or unavailable history is identified as unobserved; timestamps are never fabricated. Existing reports remain exportable without the new timeline.

## Verification

- Typecheck passed in every workspace.
- 14 focused PDF and timeline tests passed, including a 40-second rest spanning two minute buckets, exact boundary assignment, partial history, storage failure, camera frame offset alignment, and Blob/filename export.
- Headless Chromium integration harness: simulated three-minute timeline, persisted across reload, downloaded and parsed a valid three-page A4 PDF.
- Real local Kynex web app and API, disposable test database and a synthetic test account: assigned two video/manual exercises; started session, performed two sets of the first exercise and one of the second, skipped a three-second prescribed rest after approximately 1.3 seconds, entered pain scores, completed, navigated to report, reloaded and downloaded PDF. PDF verified with a parser; exact setup/rest/transition/final-save timestamps and three manual rep events present; no browser JavaScript errors.
- A second real-app run began with camera-based Squat, exercised the camera-unavailable fallback, then completed the same two-exercise workflow. The PDF recorded the setup/transition/rest phases and three taps; no browser JavaScript errors.
- Live physical-camera repetition accuracy was not exercised by the browser test. Camera clock alignment is tested with deterministic saved movement timestamps.
- No database schema, original motion engine, production deployment or upstream branch changes.
