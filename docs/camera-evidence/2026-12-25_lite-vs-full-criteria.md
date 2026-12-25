# MediaPipe Lite vs Full: phone test, frozen criteria and owner instructions (25 Dec 2026)

Owner approval (25 Dec 2026): prepare the real-phone benchmark. Look at adaptive Lite/Full switching only if the
first results justify it.

## What is already known

- **Offline, on the laptop (RECORDED VIDEO, `bench/results/2026-12-25-primary-model`):** Lite counts worse than Full.
  - labelled clips: 27/36 exact with error 27, against Full's 28/36 with error 24;
  - **1 false rep on the negative clips** (Full: 0).
  - **So Lite cannot replace Full for counting.**
- **Laptop dry run of the phone page (INTEGRATION; graphics card, squat video as a fake camera):**

  | | Full | Lite |
  |---|---|---|
  | Model time median | 37.4 ms | 23.1 ms |
  | Results/s | 17.4 | 20.0 (the whole camera rate) |
  | Latency median / p95 | 42.8 / 60.1 ms | 25.7 / 40.1 ms |
  | Still-standing wobble | 0.018 torso lengths | 0.022 |
  | Deepest squat knee angle | about 80° | about 68° |

  Lite reads squats about 12° deeper than Full on the same video, a systematic difference.
- **Lite has never been timed on the phone.**

## Phone test (PHYSICAL), page `bench/camera/bottleneck/lite-phone.html`

- **Settings:** the app's camera settings (front camera, GPU, video mode, two-person mode).
- **Order:** Full, Lite, Full, Lite. Each model runs the same 72-second routine:
  1. stand still (10 s);
  2. 10 slow squats;
  3. step out of view;
  4. come back;
  5. a helper walks behind.
- **Sent to the laptop:** summary numbers only. No picture, and no body points.

| Measure | How |
|---|---|
| Model results/s, model time | every frame |
| Camera-to-result latency | camera capture time to the end of the model run |
| Landmark stability | median frame-to-frame movement of hips, knees and ankles while standing still, in torso lengths |
| Joint angle | knee angle from the model's 3D points at each squat's bottom. This shows *agreement between models*. True accuracy needs the goniometer protocol, which has not been run. |
| Reps | the same simple knee-angle counter for both models (not the app's engine) |
| Occlusion recovery | time from "come back" to knees clearly visible again |
| Identity safety | frames with two people found while the helper walks behind, and jumps of the followed person larger than one torso length |

## Frozen criteria for "adaptive Lite/Full is worth investigating"

All of these must hold, on the medians of the two runs per model:
- **LF-1** Lite results/s ≥ Full × 1.25, **and** Lite latency median ≤ Full × 0.85.
- **LF-2** Still-standing wobble: Lite ≤ Full × 1.25.
- **LF-3** Occlusion recovery: Lite not slower than Full + 300 ms. No more followed-person jumps than Full.
- **LF-4** Reps from the simple counter: equal for both models.

**If all four pass:** I freeze a separate adaptive design, with Lite only between reps and Full from the start of
every movement, so counting never uses Lite. It is tested offline against the 101 clips before any phone use.

**If LF-1 fails:** Lite is closed for this phone. It stays a fallback for slower phones only (plan, area 6).

---

## Owner instructions: the 10-minute session

**You need:** the test phone, the laptop on the same Wi-Fi, a clear space of 3 m, and if possible a helper for the
last 15 seconds of each round.

1. **Tell me you are ready.** I start the test server on the laptop. To start it yourself, run this in PowerShell on
   the laptop:

   ```powershell
   cd C:\Users\kanch\kynex-lab\kynex; $env:LITE_MODEL="C:\Users\kanch\kynex-lab\models\mediapipe\pose_landmarker_lite.task"; $env:RESULT_DIR="C:\Users\kanch\kynex-lab\data\lite-phone"; mkdir -Force $env:RESULT_DIR; node bench/camera/bottleneck/serve.mjs C:/Users/kanch/kynex-lab/kynex C:/Users/kanch/kynex-lab/certs
   ```

2. **On the phone, open Chrome** and go to `https://192.168.31.79:3444/lite-phone.html`.
   - This is the laptop's current Wi-Fi address. If it changes, run `ipconfig` on the laptop and use the "IPv4
     Address".
   - If Chrome warns about the certificate, tap Advanced, then Proceed (it is the laptop's own test certificate).
3. **Set up as for a real session:**
   - phone on the floor, upright, leaning back a little;
   - stand about 2.5 m away;
   - your whole body, head to feet, on the screen.
4. **Tap Start**, allow the camera, and step back to your mark.
5. **Follow the big words at the top of the screen.** The same routine happens four times (Full, Lite, Full, Lite):
   - **STAND STILL** (10 s)
   - **10 SLOW SQUATS** (about 3 s each)
   - **STEP OUT OF VIEW (RIGHT)**: walk out of the picture
   - **COME BACK, STAND STILL**
   - **HELPER: WALK BEHIND YOU**: the helper walks slowly across behind you. With no helper, just stand still.
6. Between rounds it says "Loading …" for a few seconds. **Go back to your mark.**
7. **When it says DONE**, a table appears. It should say "sent to the laptop". If it says "send failed", take a
   screenshot and send it to me.
8. Tell me it is done. I analyse the numbers against the criteria above.

**Total:** about 6 minutes of exercise plus set-up. Do it in normal room light. The phone may get warm; that is
expected and is recorded.
