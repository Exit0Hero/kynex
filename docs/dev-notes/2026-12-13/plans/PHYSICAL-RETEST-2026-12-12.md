# Consolidated physical retest (before batch 2) — build dev/kynex-integrated 805da15

Test account, experimental engine, diagnostics on (USB), recorder as before. For EVERY set: an independent count
(second-phone video or an observer). The app's own numbers are not ground truth.

| # | Exercise / action | What to check | Pass if |
|---|---|---|---|
| R1 | Squat 1x10, feet near the bottom of the picture | start is held; spoken + shown "feet too close to the bottom"; step back, then it starts | no start until room; then starts within ~2 s |
| R2 | Squat 1x10 after stepping back | out-of-frame pauses during the set | fewer pauses than baseline (3); counts vs observer |
| R3 | Calf raise 1x10 with room below the feet | pauses; then press End set mid-set | summary keeps counted reps; set not completed; status stopped |
| R4 | Forward lunge 1x(8+8) with room | tracking losses (baseline 26 toggles) | fewer losses; counts vs observer per side |
| R5 | Glute bridge 1x10, holding 2 s at the top | full vs partial | full when held >= 1.5 s (observer times the holds) |
| R6 | Elbow flexion 1x10, full bend; second phone side-on | partial count vs observer; side-on video for angle | report only (no fix pending) |
| R7 | Neck side bend 1x10 close (head+shoulders), then at hip-visible distance | diagnostics "face" samples vs body pose availability | face found much more often than body pose up close |
| R8 | Chin tuck 1x10 close | same as R7; pitch follows tucks | as R7 |
| R9 | Neck rotation 1x(8+8) | yaw follows turns | as R7 |
| R10 | Any upper-body exercise (shoulder flexion) | no foot-room hold | starts as before |
| R11 | Diagnostics | "inference" event | reads main-thread |
Record phone temperature at start and end. Then, if R1-R5 behave, proceed to batch 2.
