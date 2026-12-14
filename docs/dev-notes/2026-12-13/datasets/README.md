# Kynex dataset pipeline (local only)

`node tools/pipeline.mjs all` = acquire -> extract -> replay -> report.
- registry.json: licence findings per dataset (12 Dec 2026). Only datasets with licence.verified AND commercialUse are acquired.
- manifest.json: videos to acquire (id, dataset, exercise, split dev|heldout, source path or url, labels { reps } if independent).
- index.json: what was kept (SHA-256 dedupe), with replay results. Budget: 5 GB, max 50 videos.
- cache/pf/<sha>.pf.json.gz: pose observations from the app's own model (repo bench/camera/extract.mjs, offline); never recomputed.
- reports/<date>.md: per-video flags (never started, mostly partial, person missing, pauses, view warning, count vs labels).
Held-out videos are reported apart and must never be used for tuning. Engine: KYNEX_REPO (default D:/dev/kynex-wt/integrated).

## Offline vs live parity (checked 12 Dec 2026)
Same: pose_landmarker_full model and MediaPipe runtime from the app; experimental engine; placement, per-exercise framing,
start-only foot room; outlier rejection (PoseIntegrity) then measurement smoothing (PoseSmoother), in live order.
Different (documented, not hidden): CPU delegate offline (GPU live); one person per frame offline (live detects 2 and picks
the subject: irrelevant for one-person videos); fixed 15 fps offline (live ~14 fps, irregular); no limb-swap / joint-jump
guards (off by default live as well).

## Demo-video results explained (12 Dec)
- Both squat demos are filmed side-on; the squat is defined for a front view, so the engine correctly reports
  "needs a front view" and counts nothing. ball-squats also starts late (9.5 s): feet at 0.90 of the frame (foot room).
- hip-abduction-gluteus-medius shows side-lying abduction; the engine's hip abduction is standing, front view, so it
  correctly never starts. Not pipeline faults; no thresholds changed. Demo videos are unsuitable as test data.

## Exercise start: live vs offline (exact)
Live (start-gate.ts): waiting -> first placement -> the app says "Good, you're in place. Start on the beep." -> when that
instruction has finished (at least MIN_MS 800 ms, at most MAX_MS 8000 ms; voice off: NO_VOICE_MS 1500 ms) one start sound
plays and counting begins. A start that would fall inside a hold waits for it to end ("wait-hold"). Reps ending before the
start signal are dropped from the saved result (ExerciseRun afterStart).
Offline: the tracker counts from the first placement. replay.mts reports both "full" (from placement) and "fullAfterGo"
(only reps ending at least 1500 ms after the first placement = the voice-off live start). With voice on, the live start
depends on speech length (about 2-4 s), so the first rep of a clip can still differ. The wait-hold rule is not reproduced.
