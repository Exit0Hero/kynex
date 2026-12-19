# Exercise video and timeline across an automatic camera reconnect: frozen criteria (20 Dec 2026)

Frozen before code. At most two attempts.

## Problem (SOURCE, `a9b5d90`)

PR #61 (C2) restarts the camera once after a drop. Its results doc said "the session video recording stops at a
reconnect". Reading `lib/videos.ts` shows it is worse: the restart stops the old stream's tracks, the browser ends the
`MediaRecorder` (state `inactive`), and `CameraRecorder.stop()` treats an inactive recorder as "nothing recorded" and
discards it. **The whole exercise video is lost**, including everything before the drop. Nothing restarts recording on
the new stream. The session timeline gets no event for the drop or the recovery (only a generic "Pose unavailable").

## Criteria

- **V1:** after a reconnect the saved video keeps every segment, in order (before and after the drop), each with its
  start time on the exercise clock. Nothing recorded before the drop is lost.
- **V2:** the report's player plays the segments one after the other with the body outline aligned to each segment's
  start. A video with one segment is stored and played exactly as before (no `segments` field).
- **V3:** the session timeline records "Camera disconnected" when the automatic restart begins and "Camera
  reconnected" when the new stream runs.
- **V4:** the 128 MB video limit counts all segments together; over it, the video is discarded as before (a partial
  recording is never presented as complete).
- **V5:** no second camera stream and no recorder left running: the old recorder is detached before the new one
  starts; `discard()` releases every segment.
- Gates: typecheck, all tests, build. UNIT tests use a fake `MediaRecorder`; V1, V3 and V4 tests fail on the old code.

Not covered: a real browser camera drop (needs a device; PHYSICAL), playback smoothness between segments.
