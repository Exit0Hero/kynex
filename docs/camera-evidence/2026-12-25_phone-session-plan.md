# Consolidated phone session (prepared 25 Dec 2026)

One sitting, about 20 minutes, on the owner's phone. Page: `bench/camera/bottleneck/phone-session.html`, served from
the laptop by `bench/camera/bottleneck/serve.mjs`. Development diagnostic only: it is not part of the app and touches
no production setting.

## What it measures (frozen before any phone result)

Four camera set-ups, each run twice, alternating so heat build-up is shared fairly:

| Code | Set-up |
|---|---|
| `full2` | **Today's camera:** MediaPipe Full, two-person mode every frame |
| `hy1` | **Hybrid:** NanoDet-Plus in a CPU worker (1 thread, what production allows today) + MediaPipe Full on the GPU, switching between one- and two-person mode through the app's own hybrid gate |
| `hy4` | The same with 4 detector threads (the laptop server sends the isolation headers just for this test) |
| `lite2` | MediaPipe Lite, two-person mode every frame |

Then a **6-minute sustained run** of today's camera to detect heat slow-down.

**Every set-up uses the app's own identity guard** (`subject-continuity.ts`, served directly from the app source), so
"which person is the patient" is decided exactly as in the app.

**Same routine for every part (80 s after a 4 s get-ready):**

| Time | Big words on screen | What happens |
|---|---|---|
| 0–10 s | STAND STILL | jitter of hips, knees and ankles |
| 10–42 s | 10 SLOW SQUATS | knee angle, depth, rep count (truth: you did 10) |
| 42–50 s | STEP OUT OF VIEW (RIGHT) | frames still showing a "patient" when nobody is there |
| 50–58 s | COME BACK, STAND STILL | time to pick you up again |
| 58–70 s | HELPER: WALK SLOWLY BEHIND YOU | you stand still; does the patient ever jump to the helper? |
| 70–80 s | HELPER: WALK SLOWLY IN FRONT OF YOU | the same, with the helper crossing in front |

**Reported per part:**

- **Speed:**
  - model time per frame (median and 95th percentile), split into one-person and two-person frames;
  - results per second;
  - capture-to-result delay (end-to-end latency);
  - share of one-person frames (hybrid);
  - detector time and checks per second;
  - long main-thread stalls.
- **Contention:** hybrid one-person frame time compared with `full2`. The detector competes with the pose model, so
  this shows the real cost of running both.
- **Identity:**
  - frames where the patient's position jumped by more than a torso length (swaps);
  - frames where the reported patient was more than a torso length from where you stood (off-patient);
  - availability while the helper walks.
- **Joint angles and reps:** still-standing jitter, knee-angle minimum and median, squats counted by one simple
  knee-angle counter. That counter is identical for every set-up; it is not the app's own counter.
- **Battery:** level at the start and after every part (Chrome reports it to the nearest 1 %).
- **Heat:** results per second and frame time in each 30-second block of the sustained run.

**Decision marks (fixed now):**

- **Heat slow-down:** the last 30-second block of the sustained run is more than 15 % slower than the first.
- **The hybrid "earns" further work only if, on the phone:**
  - its median model time is at least 25 % lower than `full2`;
  - and it has no more swaps or off-patient frames than `full2`;
  - and its squat count is no worse.

  Even then, it stays closed for shipping under the two-attempt rule. A third design would need the owner's approval
  (`2026-12-25_hybrid-detector-criteria.md`).
- **Lite** is judged by the earlier LF-1 to LF-4 marks (`2026-12-25_lite-vs-full-criteria.md`).

**Room:** leave the room as it normally is. In the owner's earlier recordings, the detector saw a fixed "person" at the
left edge of the picture (an object or a reflection). The phone test should show whether that happens in real use.

**Privacy:** only summary numbers go to the laptop. No picture, video or landmark leaves the phone.

## Laptop dry run (INTEGRATION, 25 Dec 2026; headless Chrome, fake camera playing a squat video, short sustained run)

| Part | Model ms (median) | Results/s | Latency ms | One-person share | Detector ms | Squats counted |
|---|---|---|---|---|---|---|
| full2 | 28.0 | 16.2 | 35.7 | — | — | 6 |
| hy1 (1 thread) | 17.3 (one 16.8 / two 28.1) | 18.5 | 29.0 | 88 % | 45 | 6 |
| lite2 | 26.2 | 18.4 | 29.7 | — | — | 6 |
| hy4 (4 threads) | 18.7 | 16.9 | 33.5 | 81 % | 40 | 6 |

- This only proves the page works end to end. Laptop numbers say nothing about the phone.
- The fake camera has a single person, so the identity columns are not meaningful here.

## Owner's instructions

**You need:** the phone (charged above 50 %, **unplugged**), the laptop on the same Wi-Fi, a clear space about 2.5 m
from where the phone stands, and a helper for the last 22 seconds of each part. Without a helper the parts still
run, but the identity rows will be empty.

1. **On the laptop**, open PowerShell and paste this whole line:

   ```powershell
   cd C:\Users\kanch\kynex-lab\kynex; $env:ISOLATE="1"; $env:LITE_MODEL="C:\Users\kanch\kynex-lab\models\mediapipe\pose_landmarker_lite.task"; $env:ORT_DIST="C:\Users\kanch\kynex-lab\tools\node_modules\onnxruntime-web\dist"; $env:DET_DIR="C:\Users\kanch\kynex-lab\models\detectors"; $env:RESULT_DIR="C:\Users\kanch\kynex-lab\data\phone-session"; mkdir -Force $env:RESULT_DIR; node bench/camera/bottleneck/serve.mjs C:/Users/kanch/kynex-lab/kynex C:/Users/kanch/kynex-lab/certs
   ```

   Wait for `bench on :3444`. Leave the window open.

2. **On the phone:**
   - Close other apps and turn on Do Not Disturb.
   - Let the phone cool for 5 minutes if it is warm.
   - In Chrome, open **https://192.168.31.79:3444/phone-session.html**.
     - If the laptop's address has changed, run `ipconfig` on the laptop and use its Wi-Fi IPv4 address.
     - If Chrome warns about the certificate, tap Advanced, then Proceed.
3. **Stand the phone** upright on the floor or a low shelf, as for a normal session, so your whole body is in view at
   your mark. Tap **Start** and allow the camera.
4. **Follow the big words at the top.** There are 9 parts.
   - Each part loads, says GET READY, then runs the 80-second routine.
   - In the HELPER parts, **you stand still on your mark** while the helper walks slowly behind you, then in front of
     you, from one side of the picture to the other.
   - The last part (6 minutes) says STAY IN VIEW. Do squats and rests as you like, but stay in the picture.
5. **When the screen says DONE**, check it says "sent to the laptop". If it says "send failed", take a screenshot. The
   page also sends its results after every part, so a cut-short session is not lost.
6. **Tell me it is done.** The results are in `C:\Users\kanch\kynex-lab\data\phone-session` (outside the repository).
   Then close the PowerShell window.

**If anything stops:** the screen shows the step where it stopped and the error. Take a screenshot and send it.
Shorter run, if needed: add `?sustain=180` to the address for a 3-minute heat run.

## Run on 25 Dec 2026

Done by the owner. Results: `bench/results/2026-12-25-phone-session/README.md`.

- The 4-thread detector (`hy4`) hung while loading on the phone, so the round was restarted with
  `?order=full2,hy1,lite2`.
- The page now gives up on a detector after 40 s, records it and skips that part.
