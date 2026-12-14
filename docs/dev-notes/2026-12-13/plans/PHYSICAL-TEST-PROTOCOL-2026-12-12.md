# Kynex consolidated camera: physical baseline test (12 Dec 2026)

**Build:** `dev/kynex-integrated` at `81c9256` (consolidated camera plus upstream `b8809e7`), served from the local PC.

**Upstream:** 7 newer upstream commits (up to `21f833e`) are NOT included. One of them changes the camera screen
("camera screen as drawn", D-096). They are not merged.

**Scope:** this session is a baseline. Record what happens and fix nothing.

## 0. Access (iQOO Neo 9, same Wi-Fi as the PC)

1. Open **https://192.168.31.75:3443** in Chrome.
   - If the local Kynex CA is not installed yet: the certificate file is `/sdcard/Download/kynex-dev-ca.crt`. Install it
     via Settings > Security > Encryption & credentials > Install a certificate > CA certificate.
   - If Windows blocks the connection, allow Node.js on Private/Public networks.
2. Sign in as a test patient: mobile **+91 99999 00001**, code **123456**.
3. Account > Motion engine > **Experimental**. Real patients cannot reach it; the server confirms `testAccount: true` for
   this account.
4. Movement Lab: open **https://192.168.31.75:3443/lab**. It is for test accounts only.
5. Camera diagnostics (needed for sections 2 and 3) have no on-screen switch. With the phone on USB and the Kynex tab
   open, either ask Claude to switch them on over USB, or use chrome://inspect on the PC and run
   `localStorage.setItem("kynex-camera-diag","1")` in the Kynex tab only, then reload.
6. Cognitive Care AI is off: `/api/ai/status` reports `enabled:false`.
7. Voice features (Kynex AI) need `GEMINI_API_KEY`, which is not set, so they report "not set up". That is expected.

**Timekeeping:** before each run, say the time aloud or show a clock to a second camera. A second person or a second
phone filming is the **independent ground truth**. Never use the app's own counts or skeleton as the truth.

## 1. Movement Lab checks (one run per mode, about 60 s each)

| # | Mode or feature in the Lab | What to do | Record |
|---|---|---|---|
| L1 | Core body tracking | Stand, walk in and out of view, turn 90° | Does the skeleton follow the body? Any limb swaps? |
| L2 | Extended tracking (anatomy, "beyond the 33-point" counts) | Slow full-body movement | Detected, derived and estimated counts; any implausible points |
| L3 | 3D skeleton view | Squat and arm raises | Depth looks plausible? Flips or jumps? |
| L4 | Hand tracking | Hands open and closed near the camera, then at 2 m | Hands found? Delay? |
| L5 | Face / head tracking | Turn the head, then nod | Follows? Drops out? |
| L6 | Regional tracking | Close to the camera (upper body only), then full body | Switches region correctly? Freshness ("ms old") |
| L7 | Secondary-model verification (MoveNet button) | On and off during the same movement | Agreement shown; FPS drop |
| L8 | Adaptive performance modes | Run 5 min continuously | Mode changes, FPS over time, phone heat |
| L9 | Tracking recovery | Leave the view for 3 s, 10 s and 30 s; partially cover the camera | Time to recover; ghost skeleton? |
| L10 | Anatomical consistency | Hold still for 20 s | Bone lengths and joint jitter (Lab stats) |

After each run: **Export diagnostics JSON** and **Export results** (they are saved on the phone).

## 2. Performance record (from the Lab stats and the exported diagnostics)

For each Lab run, record:
- camera FPS;
- core inference FPS and median inference time (ms, backend GPU or CPU);
- extended inference FPS;
- pipeline latency (inference start → screen);
- capture-to-render latency (diagnostics);
- regional landmark age (ms);
- landmark availability (%);
- tracking interruptions (count and seconds);
- crashes, freezes and console errors.

Memory and heat (optional, with the phone on USB):
- `adb shell dumpsys meminfo com.android.chrome | head -20` before and after a run.
- `adb shell dumpsys battery | grep temperature` (tenths of °C) at the start and after 5 min.

Neither is measurable from inside the web page.

## 3. Exercise protocol (experimental engine; camera at the recommended set-up)

For **every** set, a separate observer, or a second phone video counted afterwards, records:
- **performed** reps (or hold seconds);
- **detected** reps (the app's count);
- **missed** reps;
- **duplicate or extra** counts;
- **partial or uncertain** reports;
- **wrong form feedback** (a cue that did not match what you did);
- **tracking interruptions**;
- **audio sync** (was each number spoken at the rep, or late, missing or doubled?).

**Priority order** (do these first; 2 sets each unless stated):

| # | Exercise or scenario | Sets / variations |
|---|---|---|
| P1 | Squat | 10 normal, 10 shallow, 5 slow with a pause at the bottom |
| P2 | Forward lunge | Both sides, 8 each; one set with the step taking the foot to the frame edge |
| P3 | Standing calf raise | 10 normal, 5 with a 5 s hold at the top, 5 with a hand on a wall |
| P4 | Single-leg balance | Both legs, 30 s; one deliberate foot-down at 15 s |
| P5 | Glute bridge | 10 normal, 5 resting with the hips slightly off the floor between reps |
| P6 | Tracking interruption and recovery | During a squat set, walk out for 3 s mid-rep, and block the camera for 2 s |
| P7 | Defect E4 | Squat close to the phone with the legs partly out of view; jump-start after a dropout |
| P8 | Live correction and audio | Squat with a deliberate fault (knees in) on reps 3 and 6; reps 2 s apart, then 1.5 s apart |

Then the remaining 20 exercises, 1 set each at the prescribed dose, with the same record.

**False-count checks:** during any exercise, do each of these once and record any count:
- step in place;
- sway;
- knee bend;
- small hop;
- move the phone.

## 4. Reporting template (one row per confirmed defect)

| ID | Exercise | What happened (vs the observer's truth) | Times seen / tries | Severity | Suspected shared cause |
|---|---|---|---|---|---|

**Severity:**
- **Critical:** wrong count saved, a crash, or unsafe guidance.
- **High:** systematic miss or duplicate (≥ 20 % of reps) or a tracking failure that blocks the exercise.
- **Medium:** occasional count error, wrong cue, or audio out of sync.
- **Low:** cosmetic or wording.

**Shared causes to check against** (from the 12 Dec source-code audit, `D:/dev/reviews/exercise-library-backlog-2026-12-12.md`):
- an in-progress rep is lost with no record on a gap or at session end;
- the starting reference is taken once per set;
- the range level changes start and return levels;
- squat rest re-learning;
- heels, toes, wrists and far-side points are often hidden;
- lines without a Fola clip are silent.

## 5. After the session

Copy the phone's exports and the second-phone videos to `D:/dev/kynex-fixtures/phone-<date>/`. Keep them outside Git.
Synthetic test results do not show physical accuracy; only this session's observer counts do.

**Stopping the PC side:** stop the two background programs (the server on port 3000 and the relay on port 3443).
