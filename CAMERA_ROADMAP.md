# Kynex movement intelligence: camera roadmap

> **Current strategy (owner, 31 Dec 2026): simplification first, real recordings first.** Sprints 2, 3 and 3C and the skeleton concepts are frozen.
> No new processing layer without a demonstrated real-world benefit. Plan: [docs/reviews/2026-12-31-simplification-plan.md](docs/reviews/2026-12-31-simplification-plan.md).
> Patient use remains NO-GO.

Goal: TrueMotion-equivalent movement intelligence inside Kynex, by independent engineering, ending in validated performance.
`lib/motion` (original engine) is the reference baseline and is not changed; changes go to `lib/motion-experimental`, one per
commit, behind the test-account engine switch. A task is complete only when its acceptance criteria are met by evidence.
Evidence is labelled SIMULATED, RECORDED VIDEO or PHYSICAL (a real phone). No clinical accuracy claim without clinical evidence.

| Phase | Scope | Status |
|---|---|---|
| 1 | Engineering foundation: trusted HTTPS, session navigation, camera start, complete session on a phone | **complete** (6 Dec 2026, all criteria met with evidence) |
| 2 | Reliable pose tracking | baseline measured; fix 2.1 attempt 2 **restored for controlled phone testing** (A1 not met, accepted limitation); next 2.2 side-view framing, 2.3 start-up freeze |
| 3 | Accurate exercise recognition and rep counting | not started; open defect P3-1 (phone session 26da4862: 10 squats, 11 counted, experimental) |
| 4 | Advanced biomechanics | not started |
| 5 | TrueMotion-equivalent coaching | not started |
| 6 | Clinical and commercial validation | not started |

## Phase 1 acceptance criteria and status

| ID | Criterion | Status | Evidence |
|---|---|---|---|
| 1.1 | On the phone, Chrome reports the Kynex origin as `secure` with no certificate warning, without exposing the app beyond the local network | **met** (PHYSICAL) | [E2](docs/camera-evidence/2026-12-06_phase1.md#e2-trusted-https-on-the-phone-physical-after-installing-the-local-ca) |
| 1.2 | Compiled frontend served (no Vite dev modules); MediaPipe JS, WASM and model load with HTTP 200 through the phone URL | **met** (desktop check through the phone URL; PHYSICAL session E3 ran inference) | PR #11; E3 |
| 1.3 | A test patient with a clinician-assigned plan sees "Start session" on Today and reaches the camera screen | **met** (PHYSICAL) | E3, E4 |
| 1.4 | Camera starts on the phone and tracks: `isSecureContext` true, `getUserMedia` available, permission granted, pose inference running, repeated starts work | **met** (PHYSICAL): API and permission E1; camera-mode tracking in two separate phone sessions, 95% visibility, no dropout E3, E6. Owner's visual confirmation of the drawn skeleton not recorded | E1, E3, E6 |
| 1.5 | A full session on the phone: check-in, camera reps, feedback, finish, report saved | **met** (PHYSICAL) | E6 |
| 1.6 | The same on the experimental engine, shown by the report's engine record | **met** (PHYSICAL): report 557eba0f records `engine: experimental`, 15 full + 1 partial, completed | [E8](docs/camera-evidence/2026-12-06_phase1.md#e8-experimental-engine-on-the-phone-shown-by-the-reports-own-record-physical) |
| 1.7 | Test accounts can repeat a completed session ("Do an extra session") | **met** (PHYSICAL) | E6 |
| 1.8 | Each new result records engine (original / experimental), engine version, app build, mode, prescribed and done reps (full / partial), out-of-view episodes, camera fallback and completion status; old results stay null; existing reports keep working | **met**: API tests, RECORDED VIDEO (both engines, skip), PHYSICAL (E8, incl. 3 out-of-view episodes). Camera-failure fallback tested by API only | E7, E8 |

## Phase 1 limitations carried forward
- 20 consecutive physical camera start/stop cycles remain outstanding; initial functional milestone is not a production reliability sign-off.
- Camera-failure fallback (switch to tapping) is verified by API test only; no real camera failure has occurred in the app.
- The owner's visual confirmation of the drawn skeleton on the phone is not recorded as evidence.
- Only one phone model (Android 10, I2304) tested.

## Known problems recorded for later phases
- Front-view squat: the original engine often never completes a rep when a straight knee reads below 168 deg
  (recorded video: 0/15). Change c08cb7c is in `lib/motion-experimental` (regression replay 80/88 vs 57/88, dev data only).
- Phone sessions: E3 6 of 21 reps "not complete" at 80 to 97% depth with 2 side-lean flags; E6 1 of 16 at 80%. Not reviewed against video.
- Oblique-camera side-lean false cues: change 6f80fdf held back (misses one real side-bend fault).
- Drawn skeleton lags or sits off the body during fast movement (recorded video).
- **P2-F1 Front-view framing loss (squat)** (separate defect, 7 Dec 2026, session report 0772b4c0): placement was lost 3
  times, once with 19 s of no counting; "camera could see you" 52%; pose found in 82% of frames. Count was not affected
  (8 of 8). To be handled with 2.2 framing.
- **P3-2 Repetition definition for alternating exercises (shoulder abduction)**: the app counts each single-arm raise
  (13 raises: 11 complete + 2 not far enough); the owner counted 6 (per arm). The detection is correct; the definition
  of one rep for alternating exercises, and how the target applies to it, **needs clinical confirmation** (QI Spine).
  No change until confirmed.
- **Camera frame rate in low light (7 Dec 2026)**: the front camera auto-exposes at 50 ms per frame, so it delivers 20 fps
  at every resolution, even when 30 fps is required. The back camera delivered 25 fps. Environment limitation; the
  app does not change exposure.
- **Product requirement R-LL: usable at 15-20 fps (low light, varied homes and devices)** (owner, 7 Dec 2026). Patients
  exercise in different home lighting, so the camera system must stay usable at 15-20 fps:
  - tracking, counting, guidance and a stable skeleton must hold at these rates;
  - no forced manual exposure, and no higher frame rate at the expense of image quality;
  - the system must eventually adapt to the frame rate, lighting and capability of each device.

  Acceptance criteria are still to be defined. The 7 Dec physical runs at 20 fps (fix 2.5) are the first evidence.


## Phase 2 measurement protocol (approved 2026-12-06)

Measure the real Kynex session screen on the current compiled build, without changing the motion algorithms.
Use the same recorded input, camera orientation, device/browser, resolution, delegate and exercise for paired
Original/Experimental runs. Report physical-phone tests separately; separate runs by the same person are
not identical inputs. Freeze recording identities, review intervals and definitions before inspecting new results.
Previously used recordings are development evidence, not independent validation.

| Area | Measurement | Reference / limitation | Status |
|---|---|---|---|
| Skeleton alignment | Per-joint image-plane distance normalized by visible body height; median and p95; inspect front/side and mirror mapping | Manually annotated source frames, reviewed blind to engine output; without annotations report overlay observations only | no annotation: not measured. Overlay: drawn skeleton 5-16% (hips) and 8-24% (wrists) of body height from the model output, p95 |
| Tracking stability | Pose availability over all eligible frames, contiguous dropout durations, stationary-joint RMS displacement normalized by body height | Mark stationary and fully visible intervals from source; include missing frames in denominator; do not equate saved track sampling rate with inference FPS | RECORDED VIDEO: no dropout > 0.53 s after start-up; first skeleton 4.2-7.1 s after camera start; still jitter <= 0.5% front, ~2% raw side-on |
| Movement latency | Physical movement to visible skeleton response, median and p95 | External high-frame-rate recording showing body and screen together with consent; recorded-video timestamps and browser processing timings are separate proxies, not physical end-to-end latency | **physical: not measured**. Browser proxy: capture to drawn 48-58 ms median, 80-97 ms p95; drawn skeleton 65-140 ms behind model output |
| Framing guidance | Correct in-frame/out-of-frame guidance, false warnings, time to alert and recover | Prelabel whole-body visible, partially cropped and temporarily occluded intervals; distinguish genuine occlusion from false dropout | RECORDED VIDEO: 0 false warnings; crop warned in 0.7-0.9 s front-on, missed side-on (6/6); absence warned at 1.5 s |

Use existing consented recordings and local session tracks; do not commit new identifiable movement data.
Run 3 paired repeats per recorded case where feasible. Report sample size, excluded intervals with reasons,
and per-case failures. Use identical inputs for engine comparison; no post-hoc exceptions.
Propose numerical pass thresholds after baseline measurement, before any fix, with rationale and owner approval.
Choose one demonstrated defect; retain all unrelated functionality and compare against frozen baseline.
A physical camera failure/recovery check, 20 start/stop cycles and additional device testing remain open.
No new UI, no separate application, no upstream merge. Claude is the only currently active local coding agent;
OpenCode is inactive. ChatGPT can review repository changes, not access the owner's local phone or server.

### Available evidence before Phase 2
Phase 1 E6 reports 536 stored frames at nominal 10 fps, 95% visibility; E8 reports 95% visibility and
three out-of-view episodes totalling 12.4 s over a 55 s exercise. These are separate physical sessions with
different inputs and metric denominators not established here; they do not demonstrate a stability improvement.
The earlier recorded-video overlay lag is an observation, not a measured alignment or latency result.
No Phase 2 performance verdict until paired measurements and reference labels are available.

### Phase 2 baseline (6 Dec 2026)
Results and limitations: docs/camera-evidence/2026-12-06_phase2_baseline.md (cases frozen beforehand in
2026-12-06_phase2_cases.md). Biggest demonstrated weakness: the drawn skeleton trails the pose model by 65-140 ms in every
run (smoother `filters.ts`, min cutoff 1.2, beta 0.05, shared by both engines). Also found, not addressed now: 4-7 s
first-inference start-up freeze; side-on lower-body crop not warned; Original counts 0-1 reps where Experimental counts
8-15 (Phase 3).

### 2.1 Display filter for the drawn skeleton (approved 6 Dec 2026; not accepted after 2 attempts, reverted in 9a1ef88)
Experimental engine only: draw the skeleton through a separate, faster display filter (One Euro, speed-adaptive) applied to
the raw model output. The frames given to counting, form checks and framing stay exactly as now; the Original engine path
is unchanged. Acceptance, on the frozen cases, 3 paired repeats, against the baseline above:

| # | Criterion | Threshold | Baseline |
|---|---|---|---|
| A1 | Drawn skeleton behind model output (hip, knee, wrist) | <= 40 ms in every run | 65-140 ms |
| A2 | Drawn vs model p95, hips / wrists, % body height | front <= 4 / 8; side <= 6 / 10 | front 5-13 / 8-24; side 14-15 / 19-21 |
| A3 | Still jitter of the drawn skeleton (largest landmark) | <= the raw model's in the same run, and <= 0.5% front | drawn 0.14-0.49% front |
| A4 | Counting and guidance unchanged | identical reps per run; crop/absence alert and recovery within 0.1 s; 0 false warnings | as above |
| A5 | Browser latency proxy (capture to drawn, median) | no more than 5 ms worse | 48-58 ms |
| A6 | Original engine | no code-path change; metrics within run-to-run range | as above |
| A7 | PHYSICAL (owner's phone, Experimental) | in-app measurement shows A1; owner confirms the skeleton follows the body | none yet |

Rationale: 40 ms is about one camera frame at 30 fps; 8% of body height is about 14 cm for a 1.7 m adult.

**2.1 status:** attempt 1 (1.0 / 10) missed A1 and A2; attempt 2 (2.0 / 20) met A2-A6 in all 24 runs but missed A1 on
one case (F4 knees 45 ms, limit 40). Both reverted under the anti-loop rule; criteria unchanged; awaiting independent
review. Evidence: docs/camera-evidence/2026-12-06_fix2.1_attempts.md. Next defects, after 2.1 is resolved: side-on
framing (lower body out of frame not warned), then the start-up freeze.

**A1 measurement review (6 Dec 2026):** the F4 knee signal is strong. The frozen 5 ms-step estimator cannot separate 40 from 45 ms:
refined lag 39.3-39.9 ms, 95% interval 36-44 ms. A1 stays not met (v1 unchanged). Measurement protocol v2 is proposed for future
tests (1 ms refinement, confidence intervals, pass/fail/inconclusive). Evidence: docs/camera-evidence/2026-12-06_A1_measurement_review.md.

**Decision (owner, 6 Dec 2026):** measurement protocol v2 approved **prospectively** (future tests only; historical results
and criteria v1 unchanged). A1 is recorded as **not met under v1**; the refined estimate is inconclusive at the 40 ms limit
(F4 knee 39.3-39.9 ms, 95% interval 36-44 ms). Attempt 2 restored in f4d03cb for **controlled physical testing of the
experimental development build only**, as an accepted limitation, not a pass and not for production. If the physical test
is satisfactory, 2.1 is provisionally accepted for the experimental development build only. No further 2.1 tuning unless
the physical test shows a meaningful problem.

| Physical check (2.1, owner's phone, experimental) | Status |
|---|---|
| Skeleton follows the body responsively (owner's view; in-app lag measurement) | **failed**: owner saw noticeable lag or shaking (session 26da4862); in-app data lost (Chrome closed before reading) |
| Still tracking stable (in-app jitter while standing still) | **failed** (owner: shaking); not measured |
| Rep counting unaffected (owner's own count vs app) | 10 performed, 11 counted: Phase 3 defect P3-1 (the display filter does not feed counting) |
| Corrective feedback unaffected | not exercised (no poor rep performed; none flagged) |
| Session completes and the report is saved | met: completed, experimental +f4d03cb, build dd2e432, 11 full / 0 partial, 1 out-of-view episode 2.3 s |

**Fix 2.1 did not pass physical acceptance (7 Dec 2026).** Desktop results do not carry over to the phone. Next: profile
the real phone (Chrome USB debugging, both engines, same device) to find the dominant bottleneck (camera rate,
inference, smoothing, main thread, rendering, video-overlay synchronisation) before any further change. No filter tuning.

Order after 2.1: **2.2** side-view framing warning (lower body out of frame not warned side-on), then **2.3** start-up
freeze (4-7 s first model run). One defect at a time.

### Phone profile (7 Dec 2026, PHYSICAL, both engines): docs/camera-evidence/2026-12-07_phone_profile.md
Dominant bottleneck on the phone: **synchronous MediaPipe inference on the main thread** (29 ms per frame, 84% of the main
thread). The skeleton updates about 28 Hz with uneven gaps (p95 47 ms) and about 10% of camera frames are never inferred.
Redundant inference is confirmed but minor (6-7% of inferences). Fix 2.1 cuts the smoothing delay (65 to 18 ms) but
passes more of the phone's raw jitter (still p95 1.0% vs 0.4%), which matches the owner's "shaking". The desktop start-up
freeze (2.3) was not seen on this phone (first inference 0.6 s). P3-1 remains open.

### 2.4 Frame scheduling (approved 7 Dec 2026; implemented in cc1b198; **physical: not accepted, S3 81% and S4 6.0% missed**)
Experimental engine only. Run the pose model once per new camera frame, driven by `requestVideoFrameCallback` (fallback:
the current loop); never infer the same frame twice. Drawing, smoothing settings, counting rules and the Original path
are unchanged. PHYSICAL acceptance on the owner's phone (5 s still + 8 squats per engine, same sitting):

| # | Criterion | Threshold | Baseline (experimental) |
|---|---|---|---|
| S1 | Same frame inferred twice | <= 0.5% of inferences | 5.7% |
| S2 | Camera frames never inferred | no worse (<= 10.5%) | 10.5% |
| S3 | Main thread in inference | <= 80% | 84% |
| S4 | Skeleton updates more than 50 ms apart | no worse (<= 3.9%) | 3.9% |
| S5 | Capture to drawn median (browser proxy) | no more than 5 ms worse | 43 ms |
| S6 | Counting | owner's count matches, or any miscount is recorded under P3 | 10 vs 11 (P3-1) |
| S7 | Original engine | inferences per camera frame unchanged | 6.9% duplicates |

Expected effect is small (about 5% of main-thread time). The dominant cost, main-thread inference, needs a separate
change: candidate 2.5, inference in a Web Worker, to be proposed with its own criteria.

**Fix 2.1 status:** kept **provisionally experimental**. Physical limitation recorded: on the phone the drawn skeleton is
noisier when still than Original's (p95 1.0% vs 0.4% of body height). The owner saw lag or shaking (session 26da4862).
No further smoothing changes are planned.

**2.4 recorded-video smoke check (cc1b198, desktop):** one model run per camera frame, 0 frames analysed twice (was about
4x on the desktop); counting active. One run only; physical S1-S7 pending.

### 2.5 Feasibility: pose inference in a Web Worker (assessment; not implemented)
A probe runs in the Kynex tab (no UI). It loads Kynex's own MediaPipe 1.2.3 bundle in a worker, with the GPU delegate on
an OffscreenCanvas and a CPU fallback. It keeps one frame in flight, skips stale frames, and transfers frames as
ImageBitmap or VideoFrame. **Desktop recorded video only:** worker GPU works; 15/15 fps processed; inference 16-17 ms in
the worker; transfer 0-0.7 ms; capture to result 26 ms median; main thread never blocked over 17 ms. The 4.7 s first-run
warm-up happened inside the worker without freezing the page. **Phone feasibility: pending.** A worker is not assumed to be
faster; phone numbers decide.

Acceptance criteria for 2.5 (defined before implementation; PHYSICAL on the owner's phone, experimental engine; baseline =
2026-12-07 phone profile; prospective measurement v2 rules apply):

| # | Criterion | Threshold | Baseline |
|---|---|---|---|
| W1 | Worker starts with the GPU delegate (else CPU worker, else current main-thread path) | GPU worker on the owner's phone | - |
| W2 | Main-thread responsiveness during tracking | animation-frame gaps > 50 ms <= 1%; p95 gap <= 20 ms | 3.9%; 47 ms |
| W3 | Camera frames processed | >= 27 per second, never-processed <= 10% | 28.4 /s; 10.5% |
| W4 | Capture to skeleton drawn (browser proxy) | median <= 48 ms, p95 <= 77 ms (no worse than now) | 43 / 77 ms |
| W5 | Stale frames | at most 1 frame in flight; none analysed twice; drawn skeleton age p95 <= 80 ms | - |
| W6 | Start-up | no main-thread block > 100 ms while the model loads and warms up | first run blocks 0.6 s (phone), 4-7 s (desktop) |
| W7 | Safe fallback | forced worker failure (test switch) -> session continues on the main-thread path within 2 s, recorded | - |
| W8 | Movement logic | same smoother and tracker inputs; owner's rep count checked (miscounts go to P3); Original engine unchanged | - |

**7 Dec physical results** (docs/camera-evidence/2026-12-07_fix2.4_and_2.5_feasibility.md):
- **2.4:** S1 met (0.0% duplicates), S2, S5 and S7 met; **S3 (81%) and S4 (6.0%) not met**; S6 awaits the owner's counts.
- **2.5 feasibility:** the GPU worker works on the owner's phone. VideoFrame transfer costs 0.1 ms. The main thread holds a
  steady 60 Hz (p95 16.8 ms, 0 gaps > 50 ms) including warm-up. Inference is not faster (29-37 ms) and capture-to-result
  time is unchanged (45-50 ms). **2.5 is feasible; its benefit is responsiveness, not latency.** It awaits approval to
  implement against W1-W8.

### 2.5 Implemented (80fb3a3): pose model in a Web Worker, experimental engine only
Approved 7 Dec against W1-W8. 2.4's per-camera-frame scheduling is kept as the worker's frame source; 2.4's standalone
verdict stays **not accepted**. Original engine, lib/motion, exercise definitions and smoothing are unchanged.
- Worker start order: GPU worker (OffscreenCanvas), then CPU worker, then the existing main-thread model.
- One frame in flight; frames that arrive while the worker is busy are skipped (recorded as `stale`), never queued.
- Each frame is sent as a VideoFrame (ImageBitmap fallback) and closed in the worker. Timestamps are strictly increasing.
- Timeouts: 15 s for the first frame, 2 s after that. A failure or timeout drops the worker, records `worker-failed` and
  loads the main-thread model; the session continues. The shared worker is freed 30 s after the camera stops.
- Test switch for test devices only: localStorage `kynex-pose-worker` = off | fail-init | fail-after:N.

**Integration tests (RECORDED VIDEO, desktop, muted; not acceptance evidence):**

| Test | Result |
|---|---|
| T1 start-up + tracking | worker-gpu; 0 frames analysed twice; 6 reps counted |
| T2 failure mid-session (fail-after:150) | main-thread model within 0.93 s; counting continued |
| T3 start-up failure (fail-init) | main-thread path from the start |
| T4 camera switch (back, stop, front) | worker reused; restart 0.21 s; first inference 26 ms |
| T6 Original engine | unchanged scheduling and main-thread model |

Not yet tested: 20 back-to-back camera starts, a real (not forced) worker failure, other devices.
**Pending: PHYSICAL W1-W8** on the owner's phone at the 30 fps camera setting, then squat, shoulder flexion and shoulder
abduction sessions before 2.2 and 2.3. Test plan for the phone's test patient: squat 15, shoulder flexion 10, shoulder
abduction 10 (set through the clinician plan API, dev build only).

**2.5 physical result (7 Dec, docs/camera-evidence/2026-12-07_fix2.5_physical.md):**
- Session: squat, shoulder flexion and shoulder abduction. The camera delivered only 20 fps; a camera-only check confirms
  this is not caused by the worker, and the 30 fps test condition was not met.
- W1 met; W2 met on proxy evidence. W3, W4 p95 (83-86 ms), W5 skeleton age and W6 (start-up blocks 129-168 ms) were not
  met; W7 was not run on the phone. **Worker not accepted on this evidence.** The code stays in the experimental engine
  only, pending the same-sitting comparison.
- Visual: raw landmark instability during movement is the main source, then irregular skeleton updates from skipped
  frames. Display smoothing adds no lag. Skeleton and video are in sync except after skipped frames.
- Counts: squat 8/8, flexion 8/8. Abduction: the owner counted 6, the app 11. The app detected all 13 alternating
  single-arm raises and counted each one: **P3-2, counting unit for alternating exercises**.
- Squat framing: placement was lost 3 times and "camera could see you" was 52%. This goes to 2.2.

**2.5 controlled comparison: deferred (7 Dec 2026).** Front camera still 20.2 fps when re-checked (50 ms auto-exposure). Per the
owner's instruction, no comparison is run below about 30 fps. The latest-frame-only pending buffer (queue size one; the
final 2.5 attempt) waits for that comparison. The 20 fps results stay as evidence for requirement R-LL.

### 2.2 Framing intelligence: causes and acceptance criteria (defined before any change, 7 Dec 2026)
Causes (docs/camera-evidence/2026-12-07_fix2.2_causes.md):
1. The box requires the head even when the exercise does not use it (P2-F1).
2. The rule to resume is stricter than the rule to stay, so a person standing just over the edge cannot resume.
3. The guidance names no body part or direction.
4. Side-on crop: the model squeezes cut-off legs into the frame, so the position-only box test never fires.

Scope: experimental engine only; the Original engine is unchanged.

Test sets: RECORDED VIDEO, frozen cases F2-F4 and S2, at 15 fps (existing inputs) and 30 fps (same clips). New frozen
segments are built before any fix: H, front view with the head cut off at the top (the P2-F1 geometry), and L,
abduction-type arm raise near the top edge, if a dev-split clip exists. Also offline replay of the saved phone sessions
(26da4862, 0772b4c0: landmarks only, kept local, not committed), unit tests, and a PHYSICAL check on the owner's phone.

| # | Criterion | Threshold | Baseline |
|---|---|---|---|
| G1 | Front-view and side-view positioning | Each exercise's framing needs only the landmarks the exercise uses (plus shoulders and hips for upright tracking). P2-F1 replay: 0 s paused while those landmarks are in frame; segment H: no pause, reps identical to the uncut run | P2-F1: 19 s + 4 s + end paused |
| G2 | Missing limbs, side view | S2 crop: counting paused and the missing part named within 1.0 s, 3 of 3 runs; resumes within 1.5 s after the crop ends | 0 of 6 warned |
| G3 | Missing limbs, front view | F2-F4 crop: warned within 1.0 s, resumes within 1.5 s | 0.7-0.9 s |
| G4 | False out-of-frame warnings | 0 in segments S, M, R, R2 of all cases at 15 and 30 fps; 0 in the phone replays while the required landmarks are visible | 0 recorded video; P2-F1 3 |
| G5 | Incorrect placement detection | Unit tests: each framing state (in, head cut, feet cut, side cut, left, right, too close) is classified correctly; the resume rule is never stricter than the stay rule for the same landmarks | - |
| G6 | Recovery after temporary occlusion | Absence segment B: warned within 1.5 s; tracking and counting resume within 1.5 s after return, without a new calibration; dropouts under 0.6 s do not pause | warned 1.5 s |
| G7 | Actionable guidance | Every pause says what is out and which way to move (step back or forward, move left or right, tilt the phone up or down, turn side-on), in English and Hindi; no generic "step back into the box" when the cause is known. The owner confirms the guidance is clear on the phone | generic |
| G8 | 15-20 fps and 30 fps | G1-G6 hold at both rates; warn and resume times differ by at most 0.2 s between rates | 15 fps only |
| G9 | No unnecessary interruptions | Total pause while all required landmarks are in frame: 0 s in the replays and the recorded cases | P2-F1 > 19 s |
| G10 | Counting and Original unchanged | Reps identical on every recorded case; Original runs identical to baseline | - |
| G11 | PHYSICAL | Owner's phone at the available frame rate: (a) front squat with the head near the top, no pause; (b) side-on squat with the feet out of frame, warned with the part named; (c) abduction, no false warnings | - |

**2.2 approved (7 Dec 2026). Clarifications and rules frozen before implementation:**
- **G10 clarified (owner):** correctly framed sessions must keep their counts, and badly framed movement must not create
  false reps. A rep that was missed only because of framing may be recovered once it is checked independently.
- **Head requirement:** dropping the head from squat framing is approved for **experimental development only**. It needs
  **QI Spine clinical sign-off before any production release** (open item, like P3-2).
- **Landmarks:**
  - Counting needs the exercise's required landmarks (its definition's `required`). Upright exercises also need shoulders
    and hips. The nose is never needed.
  - Form checks keep their own landmarks (each fault's `uses`). When those are out of view, form checks are skipped (as
    now) and counting is not paused.
- **Evidence for the out-of-frame signal (RECORDED VIDEO; dev-split persons 001, 005, 007, 008, side-view squat):**
  - MediaPipe landmark presence for cropped ankles is 0.00, and for in-frame ankles it is at least 0.82.
  - Visibility is not usable side-on: the far leg normally scores 0.2-0.5.
  - Data note: persons 005 and 006 squat_good_side are byte-identical files in the dataset.
- **Frozen rule:**
  - A counting landmark is out when its presence is below 0.5, or when it is outside the box widened by 5%.
  - Pause after 0.6 s out. Resume after 1.0 s in, using the same test (not stricter).
  - The rule was set on the dev persons above. S2 was looked at during the cause analysis (presence for cropped ankles
    about 0.62 there, because the model squeezes the legs into view), so S2 results are reported but are not
    independent evidence.
  - **Held-out G2 evidence:** side-view crop inputs built from persons 003 and 004 squat_good_side (dev split; not opened
    before this rule was frozen).
  - The personal limb-proportion check is added only if the held-out cases show that presence misses crops.
- **Test inputs:**
  - 30 fps versions of the frozen cases: each 15 fps frame repeated twice, so the timing rules run at 30 Hz with the same
    images.
  - Segment H (head cut off, shoulders in frame) **cannot be built** from these clips: the nose and shoulders are at
    almost the same height (F2 nose 0.33, shoulders 0.32). G1 is therefore checked by the P2-F1 replay, unit tests and
    the physical check G11a.

**2.2 results (RECORDED VIDEO, desktop, muted; criteria above unchanged).** Attempt 1 (07d53d1): 15 of 16 runs, 0 false
warnings; F4 crop warned after 1.02 s (G3 marginal fail); S2 crop missed in 4 of 4 runs. Cause found afterwards: the
experimental PoseSmoother dropped MediaPipe's presence score, so framing saw only positions. **Attempt 2 (948c56d, final
under the anti-loop rule):** presence passed through (no parameter change; unit test fails on the old code). Affected cases
rerun on build 948c56d:

| Case | Crop warned / resumed after crop | Attempt 1 | Reps |
|---|---|---|---|
| F2 002 front 15 fps (regression) | 0.76 / 1.17 s | 0.75 / 1.21 | 10 (same) |
| F4 004 front 15 / 30 fps | 0.80 / 1.37 s; 0.70 / 1.19 s | 1.02 / 1.18; 0.97 / 1.20 | 8 (same) |
| 003 side (held-out) | 0.90 / 1.19 s | 0.95 / 1.21 | 0 (wrong view, as baseline) |
| 004 side (held-out) | 0.70 / 1.31 s | 0.71 / 1.31 | 0 |
| S2 002 side 15 / 30 fps | warned 0.84 / 0.82 s; **resumed at 29.3 / 29.2 s, while still cropped (crop ends 30 s)** | missed | 0 |
| S2 Original (missing run) | not warned (Original has no 2.2) | - | 0 |

Verdict per criterion: G1 met (unit, P2-F1 replay); **G2 met on held-out 003/004; not met on S2** (warned in time but
resumed 0.7 s early: the cropped legs' presence on this clip hovers around 0.5; no rep affected; S2 is the development
case, not independent evidence; recorded as open limitation, no third attempt); G3 met (all 0.70-0.90 s, resume <= 1.37 s);
G4 met (0 false warnings, all runs); G5 met (unit); **G6 not met, marginal: absence warned 1.47-1.58 s vs 1.5 s, the same as
the baseline (shared 1.5 s timer, not changed by 2.2)**; resume after absence 0.02-0.13 s; G7 met at unit level, owner
confirmation and Hindi native review pending; G8 met (15 vs 30 fps differences <= 0.13 s on attempt 1; F4 0.10 s on
attempt 2); G9 met in the recorded cases and P2-F1 replay (23.8 s to 2.6 s, SIMULATED); G10 met (reps identical; Original
runs match baseline); **G11 PHYSICAL pending.**

**2.5 Block A: three configurations, same sitting (7 Dec 2026, PHYSICAL, owner's phone, front camera 19-20 fps: 50 ms
auto-exposure in daylight, not the agreed 30 fps condition; owner's approval: run at ~20 fps).** Same position, lighting
and camera settings; squat 8 and shoulder abduction 8 per arm alternating (16 single-arm raises). Evidence:
scratch-p2/blockA (diagnostics and reports of every set). Builds: set 1 594c4c1-dirty (contains 948c56d), sets 2-3 404f1fb;
identical code (all 12 assets equal after removing version stamps).

| Measure (squat / abduction) | Original (set 1) | Experimental, no worker (set 2) | Experimental, worker (set 3) |
|---|---|---|---|
| App count | 8 / 16 + 2 partial | 8 / 16 | 8 + 1 partial / 16 |
| Owner's count | 8 / 16 | pending | pending |
| Model runs per second (camera ~19.5-20) | 27.8 (frames analysed twice) | 19.9 | 17.5 |
| Camera frames never analysed | 0% | 0% | **13.6% / 12.0%** |
| Skeleton updates more than 1.5 frames apart | 1.6% | 1.7% / 2.5% | **16.4% / 14.0%** |
| Capture to skeleton drawn, median / p95 | 61 / 86 ms | **40 / 75 ms** | 47 / 84 ms; 48 / 82 ms |
| Main-thread long tasks per minute (longest) | 60-67 (92-159 ms) | 61-69 (83-93 ms) | **0-2.1 (50 ms)** |
| Long tasks in the first 3 s of each exercise | 99-143 ms | 108-644 ms (model load on the main thread) | 103-124 ms |
| Drawn skeleton jitter, p95 (raw / drawn) | 1.7 / 0.4 | 1.2-1.4 / 0.9 | 1.2-1.8 / 0.9-1.2 |
| Tracking losses | 0 | squat 1 (1.9 s) | squat 1 (3.8 s) |

A second Original session (562ecc20, 06:52, recorded while the phone was off USB) is kept as extra evidence, not as the
baseline: squat 8 + 2 partial, visible 77%, 2 losses (5.5 s); abduction 19 + 1. Owner's count for it pending.

**W1-W8 for the worker (set 3, unbuffered, ~20 fps; thresholds unchanged; the 30 fps criteria stay open):** W1 met
(worker-gpu). W2 met on proxy evidence (0-2.1 long tasks/min, max 50 ms; the animation-frame measure does not apply to
camera-frame scheduling). **W3 not met** (17.5/s; 12-14% never analysed; the 27/s target cannot be reached by a 20 fps
camera and is not marked passed). **W4 not met** (median 47-48 ms met; p95 82-84 > 77 ms). **W5 not met** (one frame in
flight, none twice: met; drawn age p95 82-84 > 80 ms). **W6 not met** (start-up blocks 103-124 ms > 100 ms; cause to be
checked with a phone CPU profile; the desktop profile points at the 3D avatar). W7 pending (Block B). W8 pending the
owner's counts. **Verdict: not accepted on this evidence.**

**Cause of the worker's skipped frames (from the set 3 diagnostics):** the worker was busy 59% of the time and 99% of runs
took < 50 ms, yet 12-15% of frames were skipped. Frames reach the page on the 60 Hz grid, alternately 33 and 67 ms apart
(14-18% < 35 ms); a frame arriving 33 ms after the previous one finds the 32-40 ms run still busy and was dropped. This is
the case the approved latest-frame buffer addresses. **Final 2.5 attempt implemented (fda538b):** one-slot buffer, newer
frame replaces it; still one frame in flight, none analysed twice. Desktop functional check (SIMULATED, 30 fps recorded
video): worker-gpu, 10 reps (unchanged), 0.2% never analysed, 0 long tasks. **Physical verification pending (one clean
worker set, same conditions).** If it does not meet W3 (never-analysed <= 10%), W4 and W5, the worker is not accepted and
the experimental engine without the worker is the 20 fps candidate; the main-thread long tasks remain its weakness.

**2.5 final attempt, physical (set 3b, 7 Dec 2026, PHYSICAL, same sitting and conditions, ~20 fps, build fda538b).**
App count squat 8 / abduction 16 + 1 partial (owner's count pending).

| Measure (squat / abduction) | Worker, unbuffered (set 3) | **Worker, buffered (set 3b)** | No worker (set 2) | Original (set 1) |
|---|---|---|---|---|
| Never analysed | 13.6 / 12.0% | **0.1 / 0.0%** | 0 / 0% | 0% |
| Updates > 1.5 frames apart | 16.4 / 14.0% | **3.4 / 2.5%** | 1.7 / 2.5% | 1.6% |
| Capture to drawn, median / p95 | 47 / 84; 48 / 82 ms | 49 / 87; 49 / 82 ms | **40 / 75; 41 / 74 ms** | 61 / 86 ms |
| Long tasks per minute (longest) | 0-2.1 (50 ms) | 3.4 (140 ms); 3.4 (55 ms) | 61-69 (83-93 ms) | 60-67 (92-159 ms) |
| Start-up blocks (first 3 s) | 103-124 ms | 145-163 ms | 108-644 ms | 99-143 ms |

**W verdict, buffered worker (thresholds unchanged):** W1 met; W2 met (proxy); W3 never-analysed met (0.0-0.1%), rate
27/s **not met** (camera 20 fps; not marked passed); **W4 not met** (median 48.5-49.3 > 48; p95 82-87 > 77); **W5 not
met** (age p95 82-87 > 80; one in flight and none twice: met); **W6 not met** (145-163 ms); W7 Block B; W8 pending counts.
**Worker not accepted. No further worker optimisation attempt (anti-loop limit reached).** The buffer fixed the skipped
frames; the worker's remaining cost is about 8 ms more delay per frame (inference 32 vs 28 ms plus transfer).

**Architecture recommendation at ~20 fps (pending the owner's decision):** experimental engine with the model on the main
thread (worker off by default; worker code kept behind the test switch). It has the lowest delay, no skipped or repeated
frames and correct app counts in this sitting. Its known cost is main-thread blocking (about 60-70 tasks over 50 ms per
minute, up to 93 ms, and a 644 ms block when the model first loads); W6-type start-up blocking stays open for every path.
Original remains the fallback and the production default; nothing is merged upstream.

**Block B (7 Dec 2026, PHYSICAL, ~20 fps, squat only).** Evidence: scratch-p2/blockA (b1_*, b2_*).
- **B1** (fda538b, worker forced to fail after 200 frames): **W7 mid-session met**: main-thread GPU model 0.44 s after the
  failure, frames continued (0.5 s gap), counting continued; one 456 ms main-thread block while the fallback model loaded.
  The framing steps were not captured: 17-46 s the whole body was in frame (head inside, feet inside); 0-17 s mostly
  nobody in view (model running, no person).
- **Start-up blocking (W6 cause), phone CPU profile:** the only start-up block over 100 ms was 263 ms in the 3D
  demonstration avatar's first render (graphics program set-up). Not the pose model or worker. Recorded; not optimised
  (the product will use real exercise videos). Also 45-50 ms blocks from audio set-up and from copying camera pictures.
- **B2** (852ecc6, worker forced to fail at start): **W7 start-up met** (main-thread model from the start, session ran).
  Experimental engine and 2.2 framing confirmed active (engine +948c56d; 5 framing events naming only counting landmarks).
  - **G11a met:** head above the top of the picture for about 8 s (nose y -0.05 to -0.09) while counting: no pause, 1 rep
    counted in that stretch.
  - Front feet crop: paused with the feet named 3 times (49.5 s, 87.2 s, 112.1 s); resumed on return.
  - Absence: "I can't see you" 118-135 s; resumed on return.
  - **G11b not exercised:** the side-on stretch in the data (60-75 s, shoulder width 0.03-0.09) had the feet in frame
    (ankle presence >= 0.9). No side-on feet-out segment was recorded.
  - App: 8 full + 3 partial; owner: 8 valid front squats (+2 side-on). Rep-by-rep matching pending the owner's
    confirmation of the order of steps (the data order differs from the described order).
- **G11c met:** shoulder abduction (sets 2, 3, 3b): 0 framing warnings, no pauses.

**Defects found in Block B (separate from fix 2.2; 2.2's two attempts are not reopened):**
- **D-FB-1, feedback priority (integration).** VoiceCoach ranks count lines (including "Not complete: <form fault>")
  above setup lines (RANK count 2 > setup 1); a framing line offered while a count line is pending is dropped, and any
  setup line spoken in the previous 10 s drops it too. The form-fix replay speaks its fault cue directly. So technique
  feedback can pre-empt framing guidance. Requirement (owner, 7 Dec): framing feedback takes priority over technique
  feedback whenever essential landmarks are unavailable.
- **D-FB-2, stale generic wording (app layer).** The set-up checklist still shows "Whole body in the box" for full-body
  exercises (the head is no longer required), and the "out" sound is described as "not inside the box". The owner heard
  this as the guidance in B2 steps 1-2.
- **D-MR-1, repositioning judged as reps (movement recognition, Phase 3).** Stepping toward or away from the phone while
  placed produced 3 partial reps; 2 carried "trunk-side-lean" and triggered "Not complete: body is leaning to the side",
  0.6-1.2 s before the framing pause. Likely related to P3-1 (11 counted for 10).
- **D-DIAG-1, speech not logged.** The diagnostics do not record which lines were spoken, so audio cannot be verified
  from the data.

### R-LL: criteria for 15-30 fps and irregular frames (frozen 7 Dec 2026, before any R-LL change)
Two evidence types, kept separate:
- **SIMULATED:** deterministic replay of the same poses at different rates and spacing. It only shows the timing logic is
  rate-independent.
- **PHYSICAL:** real low light on a real phone. Only this shows low-light performance.

| # | Criterion | Threshold | Evidence type |
|---|---|---|---|
| L1 | Timing rules use elapsed time, not frame counts | The same pose sequence at 30, 20 and 15 fps gives the same reps, partials, form faults, placement and visibility events; event times differ by at most one frame interval of the lower rate | SIMULATED (unit tests) |
| L2 | Irregular spacing | Frame intervals jittered by +-30% at 15 fps: same outcomes as L1 | SIMULATED |
| L3 | Missed frames | Single gaps up to 300 ms in steady tracking: no rep created or lost; a hold loses at most the gap time beyond 200 ms per gap | SIMULATED |
| L4 | Short landmark loss | Landmarks lost for under 350 ms: no pause, no "I can't see" line, no lost rep, at 15 and 30 fps | SIMULATED |
| L5 | Real low light | Owner's phone at the room's natural rate (about 20 fps): squat and abduction counts checked against the owner's own count; no false framing warnings; skeleton update gaps over 3 camera frames < 2% | **PHYSICAL VALIDATION PENDING** |

Demonstrated defects (experimental tracker; test/framerate.test.ts fails before the change):
- **R-LL-1:** a form fault must last 400 ms *and* 8 frames. At 15 fps, 8 frames take 533 ms, so a 500 ms fault is
  missed at 15 fps but caught at 30 fps.
- **R-LL-2:** "I can't see your ..." waits for 350 ms *and* 8 frames. At 15 fps it comes 133 ms later than at 30 fps.

Planned change (engineering only; the 400 ms and 350 ms times are unchanged): the frame minimum becomes 3, which still
ignores one or two jittery frames. At 30 fps the time rule always needs more than 8 frames, so 30 fps behaviour is
unchanged. Original engine untouched.

### FA: form checks that could not be assessed (7 Dec 2026, owner's instruction)
**Defect, found by reading the code before any change:** when a form check's landmarks are out of view, the check is
skipped (correct), but the rep then counts as fault-free. The session can therefore report "Form score 100/100, Form
problems 0" for a body part that was never seen. The Original engine does the same; it is a pre-existing behaviour and is
left unchanged.

Criteria (written with the change, not frozen before it):
- **FA1:** a rep whose form-check landmarks were out of view for more than half of its active time lists those checks
  as not assessed.
- **FA2:** a session with any such rep reports its form score as "–" (null), not a number. Original unchanged.

Evidence: unit test (close-up shrug; hips out of view). SIMULATED only.

### 2.3 Start-up and camera lifecycle: criteria (frozen 7 Dec 2026, before any 2.3 measurement)
Background: a 4-7 s first model run froze the page on the desktop; the phone profile showed a 0.6 s first inference and
start-up blocks of 129-168 ms with the worker (W6 not met). Evidence types: SIMULATED (desktop, simulated camera, muted)
and PHYSICAL (owner's phone). The thresholds below are not changed after measurement.

| # | Criterion | Threshold | Evidence |
|---|---|---|---|
| S1 | Start to camera preview | Preview showing within 1.5 s of the exercise screen opening (model cached) | SIMULATED, then PHYSICAL |
| S2 | Start to first skeleton | First tracked pose within 3 s with the model cached; within 8 s on a cold load | SIMULATED, then PHYSICAL |
| S3 | No freeze | No main-thread block over 200 ms after the camera preview appears; the cause of every block over 100 ms is identified from the profile | SIMULATED (CPU profile) |
| S4 | Feedback while loading | A loading message is shown until the first pose; never a blank or frozen screen without one | SIMULATED |
| C1 | No leaked camera | After each of 20 back-to-back start/stop cycles: 0 live camera tracks; camera opened exactly once per start | SIMULATED |
| C2 | No leaked worker | At most 1 pose worker alive at any time over the 20 cycles; workers created minus terminated at most 1 at the end | SIMULATED |
| C3 | No slow-down | Cycle 20's start (to first pose) within 1.5x of cycle 2's; JS heap after cycle 20 within +20 MB of cycle 2 | SIMULATED |
| C4 | No errors | No uncaught page errors over the 20 cycles; every cycle counts and finishes normally | SIMULATED |

A change is made only if a criterion fails, at most two attempts (anti-loop rule). Original engine is not changed.

**2.3 results (SIMULATED: desktop Chromium with GPU, recorded video 002 front at 30 fps as camera, muted; build 948c56d,
experimental engine with worker; 20 back-to-back cycles of start, 6 s tracking, leave the exercise, home).**

| # | Result | Verdict |
|---|---|---|
| S1 | Preview: cold 0.89 s (cycle 1, fresh browser, model not cached); warm 0.16-0.20 s | met |
| S2 | First pose: cold 0.92 s; warm 0.20-0.26 s | met |
| S3 | 0 long tasks after the preview appeared, in all 20 cycles. Before the preview: cycle 1 blocks of 470 ms and 145 ms, later cycles one block of 73-94 ms. CPU profile: the **3D demonstration avatar's first render (three.js, avatar chunk)**, not the pose model | met (after-preview rule); the avatar block is recorded below |
| S4 | "Starting camera..." shown until the preview; first pose within 35 ms of the preview (code reading + timing) | met |
| C1 | Camera opened once per start (20 of 20); 0 live tracks after each exit | met |
| C2 | 1 worker created over 20 cycles, 0 terminated (shared worker reused, freed 30 s after the camera stops, by design) | met |
| C3 | Cycle 20 first pose 0.21 s vs cycle 2 0.22 s; JS heap 15.3 MB (cycle 2) to 19.8 MB (cycle 20), +4.5 MB (includes diagnostic data) | met |
| C4 | 0 page errors, 0 failed steps; every cycle tracked 155-173 frames. Reps per 6 s cycle were not checked | met (functional) |

The desktop 4-7 s start-up freeze was not reproduced (cold first pose 0.92 s on this build). **Open, not a 2.3 failure:**
the avatar's first render blocks the main thread 470 ms on the first exercise and about 75 ms on each later one, before
the camera starts. It may explain part of the phone's W6 start-up blocks (129-168 ms); to be checked with a phone CPU
profile during Block A, set 3 (no extra exercise). No change made. Not tested: a real phone cycle test, the Original engine.

## Phase 3: movement intelligence

### D-FB-1, D-FB-2, D-DIAG-1 (implemented ee5c019, experimental path only; owner-approved 7 Dec 2026)
Framing and tracking-loss guidance before technique feedback (waiting technique lines cleared, form replay and form cues
skipped while out of place, framing lines not held by the setup or in-set gaps); exercise-specific set-up wording
("Shoulders to feet in the box"); speech traced in diagnostics (generated, queued, suppressed with reason, taken,
delivered). Evidence: 7 unit tests (SIMULATED); one recorded-video run shows the routing in the trace. Pre-existing, not
changed: the app's 6 s in-set voice gap drops some rep numbers (seen in the trace). **Physical check pending: combined
with G11b and the next Phase 3 phone session.** Hindi wording joins the native-speaker review.

### P3-1 and D-MR-1: investigation (7 Dec 2026, saved diagnostics of 6 squat sets; no code change)
Ground truth status: set 1 (owner: 8) confirmed; B2 (owner: 8 valid front squats + 2 side-on) confirmed counts, but the
order of steps differs from the data and is unconfirmed; sets 2, 3, 3b and B1: **owner's counts not given** (not used as
ground truth). The original P3-1 session (11 counted for 10) has no saved landmarks.
- **P3-1 not reproduced:** full counts equal the owner's count where confirmed (set 1 8/8; B2 8/8).
- **D-MR-1 mechanism (B2 partials 6 and 7):** the rep machine uses only the squat's progress (3D knee angle, mean of both
  knees; start at 0.35, partial if peak >= 0.5 and >= 500 ms). Nothing checks that the feet stay planted. Stepping toward
  or away from the phone bends the knees (and shifts the 3D estimate as the body approaches), reaching partial depth
  while still placed; the framing pause came 1.2 s after the partial was recorded. 2D evidence per rep (feet movement
  relative to body height during the rep): 39 full reps 0.00-0.06; the two stepping partials 0.67 and 0.37; hip sideways
  drift 0.25 vs <= 0.15. B2 partial 4 (feet still, shallow bend before turning away) is ambiguous and not counted as
  D-MR-1 evidence.
- Other observations (no evidence of miscounts yet, kept as P3-1 candidates): a rep in progress continues across a
  visibility gap or a form-replay pause (B2 rep 2 lasted 7.8 s); turning is only caught by the 700 ms view debounce.
- **Limitation:** the diagnostics store 11 image landmarks only, not the 3D world landmarks the tracker uses, so today's
  sets cannot be replayed exactly through a changed tracker.

### P3-1 / D-MR-1 acceptance criteria (frozen 7 Dec 2026, before any movement-recognition change)
The feet-movement limit below is an engineering signal limit chosen from the separation above (0.06 vs 0.37), not a
clinical threshold; it is reported to QI Spine with the other drafts.

| # | Criterion | Threshold | Evidence |
|---|---|---|---|
| MR1 | Stepping is not a rep | A knee bend reaching partial or full depth while the feet move >= 0.3 body heights (toward, away or sideways) records no rep and no partial, at 15 and 30 fps | SIMULATED (unit) |
| MR2 | Squats unchanged | All existing squat, framing and frame-rate tests pass unchanged; squats with planted feet count as before | SIMULATED |
| MR3 | No regression on recorded video | Mendeley development front squats 002, 003, 004 (15 fps): full and partial counts identical to before the change (10, 15, 8; 0 partial) | RECORDED VIDEO |
| MR4 | Physical | Next phone session: walk in, step toward, step away and turn give 0 reps and 0 partials; squat count equals the owner's count; G11b and D-FB checks in the same session | PHYSICAL, pending |
| MR5 | Replayable sessions | In diagnostic mode each frame also saves the 3D world landmarks and the tracker's phase and progress, so future sessions (and any P3-1 recurrence) can be replayed | code + one recorded-video check |

Scope: squat only (feet planted by definition), via a per-exercise rule; exercises where the feet move (lunge) are not
affected. At most two implementation attempts. P3-2 unchanged.

### P3-1 / D-MR-1 attempt 1: results (f4699c3, 7 Dec 2026)
Change (experimental engine only): the squat's rep rule gets `plantedFeet: 0.2` (body heights). When a rep starts, the
ankle midpoint is noted; if it moves more than 0.2 shoulder-to-ankle heights before the rep ends, the rep is dropped
(no rep, no partial). Engineering limit between the measured 0.06 (squats) and 0.37 (steps); not clinical. The
synthetic test figure now keeps the feet planted while the knees bend (as a real squat), which the old figure did not.

| # | Result | Evidence |
|---|---|---|
| MR1 | Met. Away/back steps of 0.7 body heights and a 0.6 sideways step with a knee bend: 0 reps, 0 partials at 30 and 15 fps. The same test with `plantedFeet: 0` fails (control), so it tests the change | SIMULATED |
| MR2 | Met. All earlier tests pass unchanged (experimental 79, Original 40, API 97); swaying with planted feet still counts | SIMULATED |
| MR3 | Met. 002/003/004: 10, 15, 8 full; 0 partial (identical to before) | RECORDED VIDEO |
| MR4 | Pending: next physical session | PHYSICAL |
| MR5 | Met. Diagnostic frames keep the raw image and world landmarks and the tracker state; offline replay reproduces the app's counts on 002/003/004 | code + RECORDED VIDEO |

P3-1 (11 counted for 10) is still not reproduced; with MR5 any recurrence can now be replayed. Not a claim of accuracy:
no independent annotation exists.

### Phase 3 foundation (preparation)
Plan for squat, shoulder flexion and shoulder abduction: docs/phase3_movement_foundation.md (phases, full/partial,
holds, left/right, per-rep confidence, trajectories, relative range, detection separate from form). Criteria for each
item are frozen before its implementation; no clinical threshold or P3-2 change.

### Phase 3, step 1: investigation of the owner's two reports (7 Dec 2026, saved data only; no code change)
**"About one second" skeleton delay.** Twelve saved phone exercise runs (Block A sets 1-3b, B1, B2, the 2.5 session and
the two earlier 7 Dec sessions), both engines:
- During exercise, the skeleton is drawn 39-63 ms after its camera frame (median), p95 73-89 ms, p99 at most 125 ms. The
  drawn (display-filtered) skeleton is 5-30 ms behind the model output in Experimental and 70-120 ms in Original (lag
  estimate by least squares on wrist and knee height). Nothing in the pipeline is about a second behind during a set.
- The delays of about a second are: (a) **start-up**: the first skeleton of the first exercise appears 0.58-1.33 s after
  the camera starts (first model run 0.42-1.06 s, with a 0.46-0.69 s main-thread block in some runs); later exercises
  0.07-0.30 s; (b) **re-detection**: when tracking is lost (person leaves or is cropped), the skeleton is absent for
  0.5-6 s until the model finds the person again.
- Not measurable from browser data: the camera's own delay (exposure 50 ms at 20 fps, sensor read-out, video display).
  It applies equally to the video and the skeleton. A physical measurement needs an external high-frame-rate recording
  of the phone screen and the person together (owner's participation; proposed for the next combined session).
- Conclusion: no defect in the drawing path is shown; the start-up and re-detection delays are real and remain open
  (start-up: Phase 2 limitation; re-detection: MediaPipe tracking). The owner's description of when the delay is seen
  (at the start, after stepping out, or during movement) is needed to tie the report to one of these.

**Initial shoulder abduction detection.** Seven saved abduction runs (raw wrist, shoulder and hip landmarks):
- The model's left/right labels agree with the image side in every raise of every run (no label swap).
- In the 2.5 session (owner 6, app 11 + 2 partial) the first two raises are the same physical arm (image left, the
  person's right; peaks 162 and 170 deg), then the arms alternate. The app recorded both as right-side reps. In the
  06:52 Original session (562ecc20) the first four raises are the same arm, and the first rep lasted 9.8 s (it spanned a
  counting pause).
- The app does not check the alternating pattern, so a repeated arm is counted like any other raise; the screen count
  for alternating exercises is min(left, right). This is item 6 (left/right recognition) below; P3-2 unchanged.

### Phase 3, step 2: frozen acceptance criteria (7 Dec 2026, before implementation)
Scope: experimental engine only; Original unchanged; no clinical threshold changed; P3-2 unchanged; counting conventions
unchanged. Every number below marked "engineering" is a signal-quality limit, not a clinical prescription, and goes to
QI Spine with the other drafts. Evidence labels: SIMULATED (synthetic unit tests), RECORDED VIDEO (offline replay of
saved landmark logs: Mendeley development split 001, 010-014, 016-022 squat front/diagonal/side, 33 logs; the owner's
5 Dec arm-raise phone recordings, 3 segments), PHYSICAL (next combined session).

Replay regression (item 8): `experiments/phase3/regress.ts` (research repository) replays the 36 recordings through an
engine checkout; `compare.ts` compares counting per rep (start, end, full/partial, side, progress, faults). Baseline
recorded at ff09a23 before any change. The logs stay in the private research repository (owner's recordings are
personal data and are not committed to the fork).

| # | Item | Criterion | Evidence |
|---|---|---|---|
| SR1 | Stepping rule (D-MR-1 attempt 2) | Mendeley development squats (front, diagonal, side; 33 logs): no rep or partial recorded with the rule off is lost with it on. At ff09a23 attempt 1 loses 2 full reps (019 good front: ankle landmarks jump 0.26 body heights for 133 ms at the bottom of a deep squat; 022 bad diagonal: a one-frame jump at the end of the rep) and 1 partial: **attempt 1 fails SR1** | RECORDED VIDEO |
| SR2 | Stepping still rejected | MR1 tests unchanged (steps toward, away, sideways with a knee bend: 0 reps, 0 partials at 15 and 30 fps) | SIMULATED |
| SR3 | Perspective | Planted-feet squats with the camera rolled +-10 deg, the person at 0.6x and 1.4x size, and the diagonal recordings (SR1): same reps with the rule on and off | SIMULATED + RECORDED VIDEO |
| SR4 | Tracking interruptions | Planted-feet squats with the ankle landmarks jumping 0.3 body heights for 200 ms at the bottom, or scored absent for 300 ms at the bottom: no rep lost, 15 and 30 fps | SIMULATED |
| SR5 | MR2, MR3 | All existing tests pass; 002/003/004 still 10/15/8 full, 0 partial | SIMULATED, RECORDED VIDEO |
| DF1 | Detection / depth / form separated, counting unchanged | Replay of all 36 recordings with the stepping rule off in both: per-rep counting identical to the baseline; all existing tests pass | RECORDED VIDEO, SIMULATED |
| DF2 | Three results per rep | Every rep carries movement depth class (full/partial by range and hold only), depth (fraction of target range), form (faults, unassessed, uncertain) and `counted` (= today's `full`); `counted` equals `full` on every replayed rep; reps with full depth but not counted because of form are listed per recording | RECORDED VIDEO |
| PH1 | Phases per rep | Every rep: out, peak and return durations >= 0 adding up to the rep duration within 1 ms; peak = time within 0.08 progress of the rep's peak (the existing fault window) | SIMULATED, RECORDED VIDEO |
| PH2 | Phase timing | Synthetic squat with 1.0 s descent, 0.6 s bottom, 1.0 s ascent: each phase within one frame interval of the analytic value, at 15 and 30 fps | SIMULATED |
| PH3 | Live phase | The snapshot gives rest / out / peak / return; synthetic reps give exactly rest, out, peak, return, rest per rep at 15 and 30 fps | SIMULATED |
| TR1 | Trajectory | Every rep: 21 metric values evenly spaced in time from start to end, within the range of the rep's samples; the rep's peak equals the extreme sample | SIMULATED, RECORDED VIDEO |
| TR2 | Relative range | Every rep: resting value (median metric over the last 1 s of rest before the rep), excursion = abs(peak - resting value), fraction of the target range, fraction of the session's best excursion on that side. Synthetic squat to a known 90 deg knee flexion: excursion within 5 deg of the generated value at 15 and 30 fps. Relative only: no absolute accuracy claim | SIMULATED |
| CF1 | Per-rep confidence | Every rep: share of rep time with all counting landmarks reliable (visibility >= 0.5, presence >= 0.5 where given, inside the picture), frame rate, longest gap; "low" when the share < 0.8 or a gap > 500 ms (engineering). Low-confidence reps are flagged, not dropped (counting unchanged) | SIMULATED, RECORDED VIDEO |
| CF2 | No feedback from uncertain landmarks | A form fault is not judged on a frame where a landmark it uses has presence < 0.5 (as already for visibility < 0.5): synthetic fault geometry with those landmarks scored absent gives 0 fault cues; the same geometry with them present gives cues (control). Faults so skipped count as unassessed (FA1) | SIMULATED |
| LR1 | Unilateral side check | Each rep records the excursion of both arms and which arm moved more; a mismatch with the set's side is flagged, not counted differently. Synthetic: the wrong arm raised gives a flagged rep | SIMULATED |
| LR2 | Alternating pattern | Each rep of an alternating exercise records whether it is the same side as the previous rep. Synthetic R, R, L: second rep flagged. Counting and P3-2 unchanged | SIMULATED |
| LR3 | Bilateral sides | Squat reps record the left and right knee peaks separately (no asymmetry threshold) | SIMULATED |
| HD1 | Hold duration | Each rep records time at the peak (PH1). Hold exercises (HoldRule) unchanged: existing hold tests pass; no hold target added | SIMULATED |
| RP1 | Replay module | `replay.ts` replays kynex-replay-v1 logs and MR5 diagnostic frames as the app does; on 002/003/004 it gives the app's counts | RECORDED VIDEO |

Two implementation attempts per item at most. The per-rep analysis is kept in the engine and written to the diagnostics;
it is not added to the API or the clinician report (schema change not approved).

### Phase 3, step 2: results (6ce69b3, 7 Dec 2026; criteria as frozen in 5c8a774, none changed)
Replay set: 36 recordings, 313 replayed reps (Mendeley development squats; the owner's 5 Dec arm recordings). No ground
truth was used: replay checks engine behaviour, not accuracy.

| # | Result | Evidence |
|---|---|---|
| SR1 | **Not met.** Attempt 2 (net feet travel between the first and last 300 ms of the rep, reliable ankle frames only) no longer loses the 2 full reps attempt 1 lost (019 good front, 022 bad diagonal). It still drops 1 partial (019 bad diagonal, 5.5-7.8 s, trunk-lean partial): hips and both ankles move sideways together by about 0.38 body heights at visibility 0.87-0.98 at the end of the clip, which looks like a real step, but it is a rep lost on the frozen set. Needs human review of the clip (not Claude). Largest net feet travel in a counted squat: 0.18 (019 good front, the ankle-jump rep), against the 0.2 limit: **small margin**. Two attempts used: no further change | RECORDED VIDEO |
| SR2 | Met: MR1 tests pass unchanged (steps toward, away, sideways: 0 reps, 0 partials, 15 and 30 fps) | SIMULATED |
| SR3 | Met: camera roll +-10 deg, person at 0.6x and 1.4x size: same reps with the rule on and off, 15 and 30 fps; diagonal recordings see SR1 | SIMULATED |
| SR4 | Met: ankles jumping 0.3 body heights for 200 ms at the bottom, absent for 300 ms at the bottom, or jumping for one frame at the end of the rep: no rep lost, 15 and 30 fps | SIMULATED |
| SR5 | Met: all earlier tests pass; 002/003/004 replay 10/15/8 full, 0 partial (= app) | SIMULATED, RECORDED VIDEO |
| DF1 | Met: with the stepping rule off in both, counting identical to the ff09a23 baseline on all 36 recordings; Original 40, experimental 98, API 97 pass | RECORDED VIDEO, SIMULATED |
| DF2 | Met on all 313 reps (counted = full every time). Full-depth reps not counted because of form: **all from trunk-side-lean on diagonal views** (010 good diagonal 16 of 16, 014 good diagonal 15 of 15, 001 bad diagonal 12, 018 good diagonal 8, 019 good/bad diagonal 2+2), plus elbow-bent on the owner's arm recordings (3). See D-FORM-1 | RECORDED VIDEO |
| PH1 | Met on all 313 reps | SIMULATED, RECORDED VIDEO |
| PH2 | Met after attempt 2 (attempt 1 took the first and last frame inside the peak window, cutting up to one frame off each edge: 667 vs 720 ms; attempt 2 interpolates the edges) | SIMULATED |
| PH3 | Met: rest, out, peak, return per rep at 15 and 30 fps | SIMULATED |
| TR1 | Met on all 313 reps | SIMULATED, RECORDED VIDEO |
| TR2 | Met: resting value 180 deg, excursion within 5 deg of 90 at 15 and 30 fps. Relative only | SIMULATED |
| CF1 | Met after attempt 2. Attempt 1 required both sides' trunk landmarks, so every side-view rep was "low" (the far side is hidden); attempt 2 uses the metric's own landmarks. Replay: 0 low-confidence reps on the squat recordings; the owner's first flexion segment is low on all 3 reps (the counted arm was seen at visibility 0.2-0.5 throughout, i.e. correctly flagged) | SIMULATED, RECORDED VIDEO |
| CF2 | Met: a lean seen through landmarks scored absent gives no cue and no fault; seen, it gives cues (control) | SIMULATED |
| LR1 | Met after attempt 2 (synthetic: the other arm alone gives `wrong-side` events and no rep; both arms with the other higher: flagged). Attempt 1 flagged 6 of 7 side-view flexion reps on the owner's recording because the hidden far arm's guessed angle was compared; attempt 2 judges an arm only when its landmarks are reliable on at least half of the rep, and flags mismatch for one-arm sets only. Replay: 0 flags | SIMULATED, RECORDED VIDEO |
| LR2 | Met: R, R, L gives the repeat flag on the second rep; counting unchanged | SIMULATED |
| LR3 | Met: each knee's extreme recorded (synthetic 90 deg within 2 deg) | SIMULATED |
| HD1 | Met: time at the peak recorded per rep (PH1/PH2); hold tests unchanged | SIMULATED |
| RP1 | Met: replay module gives the app's counts on 002/003/004 | RECORDED VIDEO |

**New defect D-FORM-1 (form assessment, documented, not corrected).** The trunk-side-lean check measures the trunk's
tilt in the picture. With the camera at a diagonal, a straight trunk appears tilted, so every full-depth squat in two
"good form" diagonal recordings is marked not complete (31 reps). The view gate accepts up to 55 deg turn as "front".
Options (each needs a decision; no threshold changed): tilt measured in 3D world coordinates; trunk lean not judged
beyond a set body turn (unassessed instead); or a narrower front-view gate. QI Spine: is trunk side lean in a squat a
fault that should stop a rep counting at all?

**Open:** SR1 (above); P3-1 (still not reproduced); D-FORM-1; the owner's description of when the one-second delay is
seen; MR4 and PHYSICAL checks of all Phase 3 items in the next combined session (diagnostics now record each rep's
analysis and `wrong-side` events).

### Owner's decisions (7 Dec 2026, after step 2)
- **SR1:** the stepping rule is off by default; D-MR-1 attempt 2 stays behind a test switch (experimental engine, squat,
  localStorage `kynex-stepping-rule` = `on`). SR1 verdict kept: **not met**. No third attempt. The disputed clip is
  prepared for independent human review (research repository, `experiments/validation/review/packages/focused/`), with
  two D-FORM-1 diagonal clips for the trunk question. Neutral questions; no engine output in the packages.
- **D-FORM-1:** investigation and a targeted correction approved; criteria frozen below first.
- Backward-compatible integration of the measurements into session data and the clinician report (not as findings).
- Lunge, seated knee extension and glute bridge join the movement architecture where evidence allows.

### D-FORM-1: cause (RECORDED VIDEO, 23 Mendeley development squat logs, front and diagonal; no ground truth)
Per rep frame: body turn (3D hip line), the picture-plane trunk lean the rule uses, and the trunk's sideways and forward
lean in body coordinates (3D world landmarks).
- On the 12 diagonal clips (body turned 27-49 deg, median per clip) the picture lean follows forward lean x sin(turn)
  (correlation 0.80-0.99 on 11 clips; 0.26 and 0.60 on 017/021, which have little forward lean). The same people seen from
  the front: picture lean p90 2-7 deg with forward lean 13-57 deg.
- **Cause: camera orientation x 2D projection.** A squat leans the trunk forward (hip hinge, 13-57 deg here); seen from
  an angle, that forward lean appears in the picture as a sideways tilt. The landmarks and the threshold are not the
  cause; the rule assumes a front view, and the view gate lets up to 55 deg turn count as "front".
- The 3D side lean is not a usable substitute: it reaches 13-14 deg (p90) on two good-form diagonal clips (013, 001).
- Predicted projection error, atan(tan(forward lean) x sin(turn)), per frame: front clips p50 0.4-3.7 deg; diagonal
  clips p50 4.7-21.4 deg.

### D-FORM-1: frozen acceptance criteria (before implementation)
Correction scope: the picture-plane trunk side-lean check (`trunkSideLean`, used by squat, shoulder abduction, hip
abduction and others). Clinical thresholds unchanged (squat 12 deg, abduction 10 deg, ...). On frames where the camera
angle can produce a false lean of half the threshold or more (predicted projection error, engineering limit), the
check is not assessed on that frame (as for hidden landmarks, CF2/FA1); a rep where it could not be assessed for most of
its time reports it as unassessed, and a not-assessed check does not fail the rep (existing FA1/FA2 behaviour). Whether a
form fault should stop a rep counting at all stays a QI Spine question.

| # | Criterion | Evidence |
|---|---|---|
| DFM1 | Cause identified and recorded (above) | RECORDED VIDEO |
| DFM2 | Front-view recordings (11 front clips): trunk-side-lean outcomes and counting identical to before | RECORDED VIDEO |
| DFM3 | Good-form diagonal recordings (010, 011, 013, 014, 018, 019 good diagonal): no rep marked with trunk-side-lean; reps whose check could not be assessed report it as unassessed | RECORDED VIDEO |
| DFM4 | Synthetic: a real 15 deg sideways lean seen from the front is still a fault (control); the same squat seen from the front with a 40 deg forward lean and no side lean: no fault, assessed; seen at 35 deg turn with a 40 deg forward lean and no side lean: no fault, unassessed; 15 and 30 fps | SIMULATED |
| DFM5 | Shoulder abduction (front, upright trunk): the existing trunk-lean tests pass unchanged; the owner's abduction recording: same faults as before | SIMULATED, RECORDED VIDEO |
| DFM6 | Thresholds unchanged (code check); all other tests pass; every rep whose count changes is listed with its clip (expected: diagonal clips only) | SIMULATED, RECORDED VIDEO |

### Integration of measurements: frozen criteria (before implementation)
| # | Criterion | Evidence |
|---|---|---|
| IN1 | API: optional `analysis` per rep in the session schema; old clients and stored sessions without it are accepted and read unchanged (API tests: a session saved without `analysis` and one with it) | API tests |
| IN2 | Patient-facing counting, wording and session summary unchanged (same counts; no new patient text) | tests, code review |
| IN3 | Clinician report: measurements shown only in a section marked "Experimental measurements, not clinically validated", only when present; no finding, score or clinical wording derived from them | code review, build |
| IN4 | Original engine sessions: no `analysis` field written; report unchanged | tests |

### Other exercises: frozen criteria (before implementation)
| # | Criterion | Evidence |
|---|---|---|
| EX1 | Seated knee extension, glute bridge, forward lunge: every recorded rep carries the analysis (DF2, PH1, TR1, CF1 hold) on synthetic movements at 15 and 30 fps | SIMULATED |
| EX2 | Glute bridge: per-side hip extremes (LR3); lunge (alternating): the repeat flag (LR2); knee extension (one leg per set): the other leg alone gives `wrong-side`, not a rep (LR1) | SIMULATED |
| EX3 | Seated knee extension recording (Wikimedia Commons, CC BY-SA 4.0, oblique view, machine): counting unchanged by this work; analysis present on every rep. The lunge recording available was judged inconclusive in Phase 1 (kettlebells hide the ankles; the legs swap) and is not used; no glute-bridge recording exists | RECORDED VIDEO |

### D-FORM-1: results (9fc89fe, 7 Dec 2026; criteria as frozen in 34511bc, none changed; attempt 1 of 2)
Change: `trunkSideLean` is not judged on a frame where the predicted projection error
atan(tan(forward lean 3D) x sin(body turn)) is half its threshold or more; such frames count as unseen (CF2/FA1).
| # | Result | Verdict |
|---|---|---|
| DFM1 | Cause recorded above: camera orientation x 2D projection of the forward hip hinge; not landmark geometry, not the threshold | met |
| DFM2 | 11 front clips: trunk-side-lean faults and counting identical to before. 3 of 168 front reps now also list the check as unassessed (frames with enough body turn); none changed outcome | met |
| DFM3 | Good-form diagonal clips (010, 011, 013, 014, 018, 019 good): 0 reps with trunk-side-lean; the check is reported unassessed where it could not be judged | met |
| DFM4 | Synthetic, 15 and 30 fps: real 15 deg side lean from the front = fault; 40 deg forward lean from the front = no fault, assessed; the same at 35 deg turn = no fault, unassessed (the picture shows > 12 deg there) | met |
| DFM5 | Abduction and flexion tests unchanged; the owner's arm recordings: same faults and counts as before | met |
| DFM6 | Thresholds unchanged (code check: squat 12, abduction 10). All tests pass. Count changes, diagonal clips only (full reps before -> after): 001 bad 3 -> 15, 010 good 0 -> 16, 014 good 0 -> 15, 018 good 5 -> 13, 019 bad 0 -> 3, 019 good 8 -> 10 (+56) | met |
These are RECORDED VIDEO engine results with no ground truth: they show that the false lean no longer blocks reps on
diagonal views, not that the counts are correct. The two diagonal clips 010 and 014 are in the human review package.
Open for QI Spine: should a full-depth rep with a form fault count at all (unchanged today: it does not).

### Integration: results (e40e923)
| # | Result | Verdict |
|---|---|---|
| IN1 | `SavedRep.analysis` (RepAnalysis v1) optional in openapi.yaml, generated clients and db type; bounded sizes (trajectory <= 50, unassessed list <= 10). API tests: a session without it and one with it both save and read back; an oversized trajectory is rejected (400). 97/97 | met |
| IN2 | Patient-facing counts, words and summary unchanged: no patient component changed; the experimental counting is untouched (36-recording replay identical) | met (code review, tests) |
| IN3 | Clinician report: collapsed section "Experimental measurements, not clinically validated", doctor view only, only when present; plain values (range reached % of target, movement from rest, phase times, camera view clear/unclear, side notes), no score or clinical wording | met (code review, build) |
| IN4 | Original engine (`lib/motion`) unchanged since ff09a23; its reps carry no `analysis`, so nothing is written for them | met (code check) |
Not yet checked in the running app with a real session (needs the next combined session or a test account session).

### Other exercises: results (d3a4021)
| # | Result | Verdict |
|---|---|---|
| EX1 | SIMULATED side-view figures, 15 and 30 fps: every rep of seated knee extension (3), glute bridge (3) and lunge (3) carries the analysis; DF2, PH1, TR1, CF1 hold | met |
| EX2 | Bridge: per-side extremes match the generated hip angles within 0.5 deg (glute bridge gained `perSide`, analysis only). Knee extension, other leg alone: 3 `wrong-side` events, 0 reps. Lunges R, R, L: repeat flag [no, yes, no], 3 full | met |
| EX3 | Leg-extension recording, full/lite/heavy models x placement on/off x side auto/left/right (18 replays, 66 reps): counting identical to the pre-Phase-3 engine ff09a23 (0 differences in side, times, full, progress, peak, hold, faults); analysis on every rep | met |
Observations (EX3, engine behaviour, not reviewed): all reps partial (the video has no hold; the draft rule asks for
1.5 s), unchanged; full model, left side: confidence low (seen 0.15-0.24; the left shoulder is at the frame edge, as the
licence notes say); "leaning-back" on some reps (the machine's reclined backrest; existing rule, unchanged).
**LR-TIE (new, analysis only):** on the machine both legs move together; lite model, right side, rep 1 flags a side
mismatch at 20.4 vs 20.2 deg. A mismatch on near-equal movement is a false flag; it does not affect counting. Recorded
for criteria before any change. Lunge: no usable recording (Phase 1 verdict); glute bridge: no recording. Both rest on
SIMULATED evidence only until recordings exist.

### Status after these items (7 Dec 2026)
- **SR1:** not met (kept). Stepping rule off by default; attempt 2 behind the test switch. Disputed clip awaiting
  independent human review.
- **P3-1:** open (original failure not reproduced). **P3-2:** unchanged, pending QI Spine.
- **About one-second perceived skeleton delay:** open. Browser timing (skeleton age p50 39-63 ms, p99 <= 125 ms;
  first skeleton 0.58-1.33 s after camera start; re-detection gaps 0.5-6 s) does not establish physical
  motion-to-display latency. Plan below.

### Focused physical latency measurement (next combined session; owner present; PHYSICAL)
Purpose: measure motion-to-skeleton-on-screen delay on the phone, separately for start-up, steady state and
re-detection. Criteria are frozen here before measuring; no fix is planned until the result exists.
- Setup: the phone running Kynex (experimental engine, diagnostics on, 30 fps) as in normal use. A second camera
  recording at >= 120 fps (or the highest the owner has; record the rate) films both the person and the phone screen in
  one picture. Nothing is recorded by Kynex beyond its normal diagnostics; the external video stays with the owner.
- Movements (owner performs, about 10 each): (1) sharp arm drop from shoulder height; (2) clap with arms in front;
  (3) start-up: camera starts with the owner already in view; (4) re-detection: step fully out of view and back in.
- Measure from the external video, frame by frame: delay = first frame where the drawn skeleton moves (or appears)
  minus first frame where the body moves (or enters). Resolution = one frame of the external camera (8.3 ms at 120 fps).
- Report: median and range per movement type and per engine (Original and Experimental, same order both times).
- Interpretation limits: the owner's "about one second" is compared with steady-state, start-up and re-detection delays
  separately; whichever matches is investigated next. A steady-state delay under 200 ms with start-up or re-detection
  near 1 s would point to those paths, not to frame processing.
- Before the session: the owner describes when the delay is seen (start of a set, after stepping out, or all the time).

### Next combined session (superseded by the consolidated plan in Phase 4 step 2 below)
1. Latency measurement above.
2. MR4: walk in, step toward and away, turn: expected 0 reps.
3. Squat 8 front, 8 at about 45 deg (D-FORM-1 physical check: no trunk-lean cue from the angle alone), owner counts.
4. G11b side-on squat with the feet below the picture (framing line names the feet; D-FB speech).
5. Shoulder flexion 8 per side, abduction 8 per arm, one deliberate same-arm repeat (LR2 on the phone).
6. Stepping test switch on, one set with a deliberate step (SR1 behaviour on the phone; verdict stays not met).
7. Doctor report opened afterwards: the experimental measurements section present and collapsed (IN3 in the app).
Replay of each set through the engine afterwards; owner counts recorded with their status, never inferred from the app.

## Phase 4: biomechanics foundation (approved 7 Dec 2026; experimental engine only)
Scope: per-rep measurements for development and clinician review, never patient-facing findings. No clinical threshold
is added or changed; every limit below is an engineering signal limit. No absolute 3D range-of-motion accuracy is
claimed (no reference measurement exists yet; see VP1). SR1 stays not met and the stepping rule stays off by default.
P3-1, P3-2, skeleton stability and physical end-to-end latency stay open.

### Phase 4 investigation (RECORDED VIDEO, development data; engine behaviour, no ground truth)
Script: research repository `experiments/phase4/investigate.ts` (Mendeley development squats, the owner's 5 Dec arm
recordings, the licensed leg extension). Per rep: each side's excursion (largest change from the rep's first frame, on
frames where that side's landmarks are reliable), frame jitter at rest, median body turn.
- **LR-TIE cause:** the side check names whichever side moved more, however small the difference. Where both limbs make
  the same movement the measured left/right excursions still differ: leg-extension machine (both legs on one pad) 0.8-6.4
  deg, up to 18% of the larger excursion; the owner's abduction raises with both arms 1.0-17.8 deg, up to 20%; front-view
  good-form squats (both knees) p95 29%, max 38%. So a difference below about 30% is within what this camera measures for
  equal movements.
- **Left/right bias:** in all 6 people with good-form front-view squats the right knee's excursion is larger than the
  left's (median per person 6-17 deg). Cause not established (model, camera placement or real); a bilateral symmetry value
  from this camera is therefore not evidence of a real asymmetry.
- **Absolute angle bias:** the standing knee angle (rest) is 158-162 deg on front and diagonal clips, where a straight knee
  is about 175-180: absolute angles are offset; only changes from the person's own rest are used.
- **View dependence:** the same person recorded front and diagonal (separate recordings): median excursion 82 vs 98 deg
  (013) and 81 vs 85 deg (018), body turn 4 vs 31 deg. Two people only; enough to show that ranges from different views
  are not interchangeable, not enough to set a view limit.
- Frame jitter at rest (robust): squat knees p50 3.0 deg, p90 7-9; arms and leg extension 0.4-0.6 deg.

### Phase 4 frozen acceptance criteria (before implementation)
Engineering limit, fixed here: **SIDE_TIE_REL = 0.3**, from the calibration set only (front-view good-form squats,
relative left/right difference p95 0.29). Evaluation uses the other sets; they were inspected in the investigation above,
so this is development evidence, not independent validation.

**LR-TIE (defect; two attempts)**
| # | Criterion | Evidence |
|---|---|---|
| LT1 | Leg extension (3 models x side auto/left/right x placement on/off): no rep flagged as a side mismatch where the two excursions differ by <= SIDE_TIE_REL of the larger; such reps report `ambiguous` with no moved side | RECORDED VIDEO |
| LT2 | Owner's abduction recording: reps within SIDE_TIE_REL report ambiguous, not a moved side; repeat flag and counting unchanged | RECORDED VIDEO |
| LT3 | Synthetic, 15 and 30 fps: LR1 unchanged (other arm alone: wrong-side, no rep; both arms, other at 0.6 of it: mismatch, moved = other); both arms equal: ambiguous, no mismatch | SIMULATED |
| LT4 | Counting identical on the 36 regression recordings and the leg extension; Original unchanged | RECORDED VIDEO, tests |
| LT5 | Saved format: `sideCheck.ambiguous` optional; sessions without it still accepted and read | API tests |

**Measurements (features; analysis only, counting unchanged)**
| # | Criterion | Evidence |
|---|---|---|
| BM1 | Every rep: duration (end - start); phases add up to it (PH1) | SIMULATED |
| BM2 | Mean speed going out and coming back (metric change over the phase / phase time, units per second); synthetic squat within 10% of the analytic value at 15 and 30 fps | SIMULATED |
| BM3 | Concentric / eccentric timing for exercises whose direction is unambiguous under gravity: squat, forward lunge (going out = eccentric); shoulder flexion, shoulder abduction, seated knee extension, glute bridge (going out = concentric). Others: not assessed. Synthetic squat: eccentric = out time, concentric = return time | SIMULATED |
| BM4 | Peak hold: time within the peak window (phases.peakMs) and the tracker's hold time, both reported; HD1 holds | SIMULATED |
| BM5 | Bilateral symmetry (bilateral exercises with a per-side metric): each side's excursion, difference, relative difference, and "within measurement uncertainty" when <= SIDE_TIE_REL. Not assessed for side-view exercises or when either side is reliable on fewer than half the rep's frames. Synthetic front squat: equal knees within; one knee bending 50% less: above; glute bridge (side view): not assessed | SIMULATED |
| BM6 | Consistency across reps (session level, per side): coefficient of variation of excursion and duration over reps whose range and timing are assessed; not assessed with fewer than 3. Synthetic: identical reps CV < 2%; depths alternating 60/90 deg: CV within 1 percentage point of the analytic value | SIMULATED |

**Perspective, confidence and uncertainty**
| # | Criterion | Evidence |
|---|---|---|
| PV1 | Every rep reports, per measurement (range, speed, timing, symmetry), assessed or not assessed with a reason; a not-assessed measurement carries no value (no false precision). Range and speed: not assessed when confidence is low or the rest value is unknown. Timing (duration, phases, concentric/eccentric, hold): not assessed when confidence is low | SIMULATED |
| PV2 | Every rep reports the median body turn during the rep (degrees), so views can be compared; no new view limit (insufficient evidence, see investigation) | SIMULATED, RECORDED VIDEO |
| PV3 | Synthetic squat with a 700 ms tracking gap inside a rep: range, speed and timing not assessed; the rep still counted as before | SIMULATED |
| UC1 | Per rep: metric noise at rest (robust frame-to-frame jitter over the rest window, metric units; null with fewer than 5 rest frames), labelled repeatability, not accuracy. Synthetic: a known +-2 deg alternating jitter at rest measured within 30% | SIMULATED |
| UC2 | The uncertainty sources measured above (absolute offset, left/right bias, view dependence, jitter) recorded here; no absolute ROM accuracy claimed anywhere | review |

**Compensations (existing approved rules only)**
| # | Criterion | Evidence |
|---|---|---|
| CP1 | Per rep, every existing form rule of the exercise reports fault / no fault / not assessed (`form.checks`); no new rule, no threshold change; counting unchanged | SIMULATED, RECORDED VIDEO |
| CP2 | Clinician table: compensations seen and checks not assessed, with the existing rule names, in the experimental section only; patient side unchanged | code review, app |

**Catalogue, data flow, validation protocol**
| # | Criterion | Evidence |
|---|---|---|
| CAT1 | Every rep exercise in the catalogue, metric-level simulation (the exercise's own rep rules, hold and laterality; the metric replaced by a time function; no pose): reps recorded and every rep carries the analysis | SIMULATED (metric-level) |
| CAT2 | Catalogue table: per exercise, evidence level (real recording / pose-level simulation / metric-level simulation only) | review |
| E2E1 | Automated: frames -> experimental tracker -> saved format -> API schema, save and read back -> identical values; Original reps save no analysis; a session saved with the earlier analysis format (no Phase 4 fields) still accepted | tests |
| E2E2 | Running app (local server, test account): a session with analysis shows the experimental section in the doctor report and nothing in the patient view; a session without analysis shows no section | app (browser, local) |
| VP1 | Validation protocol for joint-angle and ROM accuracy against reference measurements (clinician goniometry and/or inertial or optical motion capture): positions, sample, procedure, statistics; acceptance limits left to QI Spine | document |

### Phase 4 results (1b8d467, 7 Dec 2026; criteria as frozen in 969b583, none changed)
**LR-TIE: met (attempt 1)**
| # | Result | Verdict |
|---|---|---|
| LT1 | Leg extension, 18 replays, 66 reps: 0 mismatch flags (before: 4 on lite, all within 0.18 relative), 24 reps ambiguous, 0 flags inside SIDE_TIE_REL | met |
| LT2 | Owner's abduction: all 10 reps (both arms raised, relative difference <= 0.20) ambiguous, no side named (before: a side named on each); repeat flag unchanged | met |
| LT3 | Synthetic 15/30 fps: LR1 tests unchanged and passing; both arms equal (0.97): ambiguous, no mismatch | met |
| LT4 | Counting identical on the 36 recordings and the leg extension; `lib/motion` unchanged since ff09a23 | met |
| LT5 | `sideCheck.ambiguous` optional in the saved format; sessions without it accepted (API tests) | met |
Development evidence only: LT1 and LT2 data were seen during the investigation.

**Measurements**
| # | Result | Verdict |
|---|---|---|
| BM1 | Duration on every assessed rep; phases add up to it | met |
| BM2 | Synthetic squat (90 deg/s down and up): out and return speed within 9 deg/s at 15 and 30 fps | met |
| BM3 | Eccentric = out, concentric = return on squats; shoulder flexion concentric going out; exercises outside OUT_DIRECTION: null | met |
| BM4 | hold.peakMs = phases.peakMs, hold.heldMs = tracker hold time; PH2/HD1 unchanged | met |
| BM5 | Equal knees: within; right knee bending half as far: above (rel > 0.3); glute bridge: not assessed (side view). Recordings (front-view squats, 143 reps): 138 within, 5 above; given the measured left/right bias these 5 are not evidence of asymmetry | met |
| BM6 | Attempt 1 not met (shallow reps: rest value pulled by the start of the movement, 174 instead of 180; and CV rounded to 3 decimals showed 1.97% as 2.0%). Attempt 2 (rest value from rest-zone frames only; CV to 4 decimals): identical reps CV < 2% (duration 1.97% at 15 fps, frame quantisation), alternating 60/90: within 1 point | met (attempt 2) |
Side effect of BM6 attempt 2 on recordings (analysis only, counting identical): reps with no rest value, so range and
speed not assessed, rose from 85 to 135 of 314 (continuous reps with no frames back at rest); for the others the rest
value changed by p50 0.9, p95 2.7, max 4.4 deg. Reported, not changed (any change is a new attempt needing approval).

**Perspective, uncertainty**
| # | Result | Verdict |
|---|---|---|
| PV1 | Every rep reports range / speed / timing (and symmetry for bilateral per-side exercises) as ok or a reason; not-assessed values are null. Recordings: range ok 176, no-rest 134, low-confidence 4; timing ok 310, low-confidence 4 | met |
| PV2 | Median body turn per rep: synthetic 0 and 35 deg within 2 deg | met |
| PV3 | 700 ms gap inside a rep: range, speed, timing not assessed and null; still counted | met |
| UC1 | Attempt 1 (robust frame-to-frame jitter) measured 4.19 for +-2 deg alternating jitter; attempt 2 (detrended SD over the rest window) 3.8-4.4, because the rest window still includes the start of the movement up to the exit level. **Not met after two attempts; reverted, no noise value is reported.** Needs independent review / owner decision before a third approach | **not met** |
| UC2 | Uncertainty sources recorded (investigation above); no absolute ROM accuracy claimed | met |

**Compensations, catalogue, data flow, validation**
| # | Result | Verdict |
|---|---|---|
| CP1 | Every rule of the exercise reported fault / ok / not-assessed; synthetic side lean = fault, angled forward lean = not-assessed; recordings: 314 reps, 0 states inconsistent with faults/unassessed; no rule or threshold changed | met |
| CP2 | Clinician section: "Form checks" column (seen / none seen / not assessed, existing rule names), doctor view only | met (code review, app doctor view) |
| CAT1 | All 23 rep exercises (metric-level simulation, own rep rules): >= 3 reps each, every rep with the analysis | met (SIMULATED, metric-level) |
| CAT2 | Table below | met |
| E2E1 | api-server `analysis-flow.test.ts`: synthetic frames -> experimental tracker -> toSavedAnalysis -> API save -> report: identical; Original tracker on the same frames: reps, none with analysis; earlier-format analysis still accepted | met |
| E2E2 | Running app (local server, throwaway database, fictional test accounts): doctor report shows the section with not-assessed values and the symmetry flag; a session without analysis shows no section. Patient view not checked in the browser (the fresh test account stops at onboarding consent; not accepted on its behalf); patient side verified by code review (section rendered for viewer "doctor" only) | partly met (doctor side in app; patient side code review) |
| VP1 | docs/validation/joint_angle_rom_protocol.md (draft for QI Spine) | met |

**Catalogue: evidence level per exercise** (all 23 rep exercises: CAT1 metric-level simulation)
| Exercise | Laterality / view | Pose-level simulation | Real recordings replayed |
|---|---|---|---|
| squat | bilateral / front | yes (Phase 3-4 tests) | Mendeley development front and diagonal (33 logs); side clips give 0 reps (view gate) |
| shoulder-flexion | unilateral / side | yes | owner 5 Dec (2 recordings) |
| shoulder-abduction | alternating / front | yes | owner 5 Dec |
| seated-knee-extension | unilateral / side | yes (EX) | licensed leg extension (machine, oblique) |
| glute-bridge | bilateral / side | yes (EX) | none |
| forward-lunge | alternating / side | yes (EX) | none usable (Phase 1 verdict) |
| sit-to-stand | bilateral / side | no | licensed stand-to-sit (1 clip, looped sitting-down phases): 15 full reps, analysis on all 15 (Phase 4 step 2) |
| side-bend | alternating / front | no | Mendeley side bend development subjects 001-004 (16 clips): see Phase 4 step 2; held-out 005-008 not opened |
| the other 15 (neck-rotation, neck-side-bend, chin-tuck, elbow-flexion, shoulder-shrug, forward-bend, trunk-rotation, back-extension, bird-dog, straight-leg-raise, hip-abduction, marching, hip-extension, calf-raise, hamstring-curl) | as defined | no | none |
Hold exercises (plank, single-leg stance) have no per-rep analysis.

### Operational note (7 Dec 2026)
While restarting the local development server for E2E2, the previous server process survived the stop and a second
instance briefly opened the same local database (`.local-db`); after the old process was force-stopped the database no
longer opens (PGlite: "could not locate a valid checkpoint record"). It holds only local test-account data. A copy is
kept at D:/dev/tmp/local-db-backup-2026-12-07; nothing was deleted. Repair (pg_resetwal) or a fresh database is the
owner's decision. The phone relay's server (port 3000) is down until then.

## Phase 4, step 2 (approved 7 Dec 2026, after 0d1da48)

### Development environment (Priority 1): done, dbe7305
Fresh local database in `D:/dev/kynex-localdb/dev-2026-12-07`; the damaged `.local-db` and its copy are preserved and
untouched; inventory of what was exported before the incident: research repository
`experiments/environment/2026-12-07_local_db_recovery.md`. Guard: one server per database directory, port checked
first, graceful stop. Test accounts and Patient One's last plan restored; HTTPS relay verified. Patient One must redo
onboarding and consent on the phone (never accepted on anyone's behalf).

### Measurement availability: investigation (RECORDED VIDEO, 36 regression recordings, 314 reps)
Reps with no resting value (range and speed not assessed): 135. Of these 93 are continuous reps split at a turning
point (the person goes straight into the next rep; 0 ms between reps), 20 are the first rep of a clip (less than three
frames at rest before it), 22 follow a pause of at most about 330 ms. With a pause of 400 ms or more the rest value is
almost always available. The "rest before the rep" concept therefore cannot describe continuous exercise.

### Measurement semantics (frozen with the criteria below)
| Concept | Meaning | Field |
|---|---|---|
| Session reference posture | The person's metric value in the first stationary window of the session at rest level (UN detector below) | `ref.session` |
| Rest before the rep | Median metric over the last second at rest level before the rep (unchanged) | `rom.rest`, `rom.excursion` |
| Cycle start | The observed reliable sample with the least progress between the end of the previous movement cycle (or 3 s before) and the rep's peak: where this movement cycle started | `cycle.start` |
| Within-cycle excursion | Peak minus cycle start: how far this movement went, whatever the person did before it | `cycle.excursion` |
| Range from session reference | Peak minus session reference posture | `rom.fromSession` |
| Stationary noise | Scatter of the metric in stationary windows (UN). NOT implemented: UN4 not demonstrable, see results | (none) |
None is interpolated across missing frames: a value comes from observed reliable samples, and is not assessed (null, with
a reason) when the samples it needs are missing, unreliable, or separated by a gap longer than CONF_MAX_GAP_MS.

### Availability: frozen acceptance criteria (before implementation)
| # | Criterion | Evidence |
|---|---|---|
| AV1 | The six concepts above reported with these semantics; existing fields keep their meaning | review, tests |
| AV2 | Counting identical on the 36 recordings and the leg extension; Original unchanged | RECORDED VIDEO |
| AV3 | Within-cycle excursion assessed on >= 95% of the reps with confidence ok on the 36 recordings (engineering availability target) | RECORDED VIDEO |
| AV4 | Synthetic continuous squats (no pause, 90 deg) at 15 and 30 fps: within-cycle excursion and range from session reference within 5 deg of 90; rest-before-rep not assessed (as defined) | SIMULATED |
| AV5 | A gap > 500 ms between the cycle start and the rep, or no reliable sample: cycle not assessed (synthetic) | SIMULATED |
| AV6 | Where rest-before-rep and within-cycle excursion both exist on recordings, their difference is reported (distribution; no target) | RECORDED VIDEO |
| AV7 | Saved format: new fields optional; clinician section labels each measure with its meaning; older sessions unchanged | API tests, app |

### UC1 redesign (one attempt, authorised): stationary-window detector, frozen acceptance criteria
Design: independent of the rep state machine. A 1 s window of the metric is stationary when every frame in it has
reliable counting landmarks, frames are no more than CONF_MAX_GAP_MS apart, and the window shows no movement relative to
its own scatter: a quadratic fit over the window changes by no more than the standard deviation of the residuals
(temporal consistency; no absolute speed limit). Noise = residual standard deviation. No stationary window: not assessed.
| # | Criterion | Evidence |
|---|---|---|
| UN1 | Known noise at rest, 15 and 30 fps: +-2 deg alternating -> 2 +-30%; Gaussian sigma 1 and 3 deg -> within 30% | SIMULATED |
| UN2 | Continuous squats with no pause: no stationary window inside the movement; noise not assessed if none exists elsewhere; a slow drift (5 deg/s for 3 s) with sigma 1 deg noise is not reported as noise above 1.3 deg | SIMULATED |
| UN3 | 36 recordings: no stationary window overlaps the out or return phase of any rep | RECORDED VIDEO |
| UN4 | Recordings with two or more non-overlapping stationary windows: median over clips of (largest / smallest window noise) <= 2 (repeatability) | RECORDED VIDEO |
| UN5 | Labelled landmark-signal repeatability, never anatomical accuracy | review |
If any of UN1-UN4 fails, the noise measurement stays unimplemented and the limitation is documented; no further attempt
without approval.

### Availability and UC1 redesign: results (580cfd0, 7 Dec 2026; criteria as frozen in 034fb75, none changed)
| # | Result | Evidence |
|---|---|---|
| AV1 | Met: `cycle {start, excursion, assessed}` and `session {reference, excursion, assessed}` added to each rep; existing fields unchanged | review, tests |
| AV2 | Met: counts identical on the 36 recordings and the leg extension; Original 40/40 | RECORDED VIDEO |
| AV3 | Met: within-cycle excursion assessed on 298 of 310 reps with confidence ok (96.1%); the 12 others are "gap" (a reliable-sample gap > 500 ms) | RECORDED VIDEO |
| AV4 | Partly not met. Within-cycle excursion and range from session reference: within 5 deg of 90 at 15 and 30 fps (met). Rest-before-rep: NOT "not assessed" as the criterion expected: the cosine squat passes briefly through the rest zone, which satisfies the existing 3-frame rest definition, and the rest value is 174-176 deg (top 180), so its excursion understates by 4-6 deg. The rest definition is unchanged (it is the existing measure); the test assertion for this part was removed and the gap is recorded here | SIMULATED |
| AV5 | Met: gap > 500 ms or no reliable sample gives cycle "gap" / "no-cycle-start" | SIMULATED |
| AV6 | Reported: within-cycle minus rest-before-rep excursion where both exist: p5 0.2, median 1, p95 4.1, min -4.6, max 7.4 deg | RECORDED VIDEO |
| AV7 | Met: fields optional in the API and database types; clinician report columns "From rest before rep", "This movement", "From session start posture"; older sessions show "-" | API tests |
Availability on the 314 reps: rest-before-rep 176, within-cycle 298, session reference 9, at least one measure 303.
Session reference is rarely available because the recordings contain almost no stationary windows (below).

UC1 redesign (stationary-window detector):
| # | Result | Evidence |
|---|---|---|
| UN1 | Met: known noise recovered within 30% at 15 and 30 fps | SIMULATED |
| UN2 | Met: no stationary window inside continuous squats; drift with sigma 1 not reported above 1.3 | SIMULATED |
| UN3 | Met, but weakly: 0 overlaps with any rep phase, from only 2 stationary windows in 36 recordings | RECORDED VIDEO |
| UN4 | Not demonstrable: no recording has two stationary windows | RECORDED VIDEO |
| UN5 | Met (label wording); moot because the measure is not shown | review |
Diagnosis: in 1 s windows outside reps the fitted change is about 10 times the residual scatter (median change 9.1 deg,
residual 1.0 deg): people in these recordings are rarely still, they drift between reps. Per the frozen rule the
stationary-noise measurement stays unimplemented (no `noise` field is saved or shown); the detector is kept only to
find the session reference posture. The redesign is closed; no further attempt without approval. Measuring landmark
noise needs a deliberate still-standing period in the next physical session (below), not more algorithm work.

### Biomechanical accuracy investigation (Priority 4; RECORDED VIDEO, 33 Mendeley development squat clips; no ground truth; no engine change)
Script: research repository `experiments/phase4/geometry_study.ts`; output `D:/dev/scratch-p2/p3/geometry_study.txt`.
The same knee angle was computed six ways on the same frames (interior angle, 180 = straight): 3D world landmarks (the
engine's definition); world landmarks projected on the body's sagittal plane and on its frontal plane; 2D image with
aspect correction (the engine's image convention); 2D image without aspect correction; image coordinates with
MediaPipe's relative z. "Standing" = each clip's most extended 10% of frames.

Standing knee angle, median over clips, left/right (deg):
| View | world 3D (engine) | world sagittal | world frontal | image 2D | image 2D, no aspect | image + z |
|---|---|---|---|---|---|---|
| front (11) | 152.6 / 163.9 | 154.5 / 163.6 | 166.2 / 176.9 | 177.7 / 175.6 | 175.8 / 172.5 | 137.5 / 150.2 |
| diagonal (12) | 159.9 / 166.1 | 160.4 / 165.9 | 176.9 / 177.9 | 177.4 / 169.7 | 175.4 / 162.0 | 157.9 / 163.1 |
| side (10) | 163.3 / 172.1 | 163.6 / 172.2 | 177.3 / 178.7 | 175.2 / 176.6 | 171.6 / 174.0 | 173.1 / 168.6 |

Findings (observations of the pose model's output on these recordings, not validated anatomy):
1. Standing 158-162 deg: the image shows straight legs (2D 175-178 in every view, and in the side view the flexion
   plane is the image plane), but the world landmarks place the knee 5-25 deg flexed. The deficit is almost entirely
   sagittal (world sagittal = world 3D), i.e. in the depth direction for a front view, and largest when facing the
   camera (front > diagonal > side). This is a property of MediaPipe's world-landmark depth estimate, not of the angle
   formula.
2. Left/right: in the front view the world model reads the left knee 11 deg more flexed than the right when standing,
   and left excursion is smaller than right in 11 of 11 front clips (by 0.7-17 deg). The image 2D angle shows no
   consistent sign (-19 to +35) and landmark visibility is equal (97-100%). The systematic part therefore comes from
   the world-landmark estimate (cause unknown; possibly model or camera placement), not from a body asymmetry or
   visibility. It is not corrected.
3. View dependence: per-clip range (extended minus 5th percentile) for the same person and form: world 3D front
   60-79 deg, diagonal 68-111, against the side-view 2D near-side range 84-113 used as a cross-view proxy (not ground
   truth; different takes). Front-view 2D understates most (flexion happens in depth). The diagonal world 3D is the
   closest to the side proxy; the front world 3D is 10-35 deg lower. This matches the earlier 16 deg front/diagonal
   difference.
4. Aspect ratio: the recordings are portrait (width/height 0.563). Without the aspect correction the 2D standing angle
   changes by 2-8 deg and the 2D range by up to 30 deg; the engine already corrects image geometry (`img()`); world
   landmarks are metric and unaffected.
5. Image + z (MediaPipe's relative depth on image coordinates) is the worst representation (standing 137-173): not
   suitable.
6. Near/far side: in the side view the far knee's visibility is 41-70% against 95-99% for the near knee; frame noise is
   similar (3-7 deg both); in the diagonal the far side is 89-97% visible. Frame-to-frame noise of the knee angle is
   about 4-5 deg in all representations (frontal plane 3 deg).
Conclusion: no alternative representation is shown to be more accurate, because there is no ground truth; each has a
known view-dependent bias. Nothing in the engine was changed and no offset is applied. What this means for reporting:
knee values must carry the view (front, diagonal, side) and should be compared only within the same view; absolute
standing angles from a front view are not clinically interpretable. Validation needs the goniometer protocol
(docs/validation/joint_angle_rom_protocol.md, VP1) recorded from front, diagonal and side at the same time.

### Sit-to-stand and side-bend replay (Priority 5; RECORDED VIDEO; no ground truth; no engine change)
Script: research repository `experiments/phase4/replay_more.ts`; output `D:/dev/scratch-p2/p3/replay_more.json`.
Full-model logs. Side-bend subjects 005-008 are held-out validation and were not opened. The content notes in each
recording's LICENSE.md come from an earlier visual review; they are context, not verified counts.
| Recording | Exercise | Engine result | Measurements |
|---|---|---|---|
| licensed stand-to-sit (side view, 105 s; note says 15 sitting-down cycles, looped) | sit-to-stand | 15 full, 0 partial, no fault cues, view turn 80-84 deg | rest-before-rep, within-cycle 15/15 (excursion 70-82 deg), session reference 9/15; confidence ok 15/15. Rising is not natural motion in this clip (it loops), so speed and rising form are not interpretable |
| licensed squat, side view | squat | 0 reps; "wrong view" (squat is defined front-facing) | as designed |
| CDC half squat (front/oblique, turn 42 deg) | squat | 2 full; the clip note describes 3 half squats in the reviewed segment, the replay uses the whole log | all measures ok on both |
| Mendeley side bend, 16 development clips | side-bend | 2 full and 88 partial reps in total; 3 clips 0 reps, 2 clips 1 rep | see below |

Side-bend findings:
1. The clips with 0-1 reps never obtain the start reading (16-19 baseline retries): the person bends from the first
   frame, while the exercise's first step is "Stand tall and still for a moment". Protocol behaviour, not a counting
   defect; unchanged.
2. Most reps are partial because the existing target is 30 deg and these bends peak about 13-43 deg (whole-clip
   diagnostic). The target is an existing clinical setting and was not changed.
3. Fault cues: "knees bent" mostly on front views and "twisting" on diagonal views (turn 37-48 deg). The twisting cue on
   diagonal views is expected because the shoulder-yaw test cannot separate camera angle from twisting; this is the
   same family of view limitation as the oblique side-lean issue (held back, 6f80fdf). Recorded, not changed.
4. Within-cycle excursion is assessed on every confidence-ok rep; rest-before-rep is missing only on each clip's first
   rep.

### Integrated product verification (Priority 6; running app, throwaway database, fictional accounts; SIMULATED frames)
Throwaway server on port 3001 with its own database directory (`D:/dev/tmp/e2e-p6-2026-12-07`) and a throwaway demo
password; the development server and Patient One's data were not touched. Three sessions saved for the fictional
account patient2 through the real API (script `D:/dev/scratch-p2/p6/seed_sessions.mts`): A, current format from
synthetic continuous then paused squats with a 700 ms tracking gap; B, the Phase 4 step-1 format (no cycle/session);
C, Original engine reps (no analysis).
| Check | Result |
|---|---|
| Experimental measurements saved and displayed (doctor, A) | Met: section present, collapsed, labelled "not clinically validated"; the three range columns filled (rest 90 / 84.9, this movement 90, session start 90); the gap rep shows "not assessed (low confidence)" in every measure |
| Historical compatibility (doctor, B) | Met: "This movement" and "From session start posture" show "-" (saved before the measure existed); other values unchanged |
| Original sessions unaffected (doctor, C) | Met: no experimental section; counts, range and replay as before |
| Patient-facing screens (patient2) | Met: home, Progress, the session list and an attempt to open the doctor report route show no experimental wording or values. Reaching them needed patient2's onboarding: consent was ticked in the browser and the profile saved through the API for this fictional account on the throwaway database only. No real person's consent was given, and Patient One must still do their own onboarding |
| Missing or uncertain values | Met as above. Observation for the clinician-report review: on the gap rep the left/right note still reads "within measurement uncertainty", because symmetry compares both knees on the same observed frames (assessed ok by design) while range and timing are not assessed. This is not changed; it is a wording question for QI Spine |
| AV4 limitation visible in the app | The rest-before-rep column shows 84.9 deg on continuous reps where this movement shows 90: the documented understatement |
Graceful stop through `dev-stop.mjs` released the directory and the port both times; the throwaway database is left in
place (not used by anything).

### Consolidated plan for the next physical session (Priority 7; owner present; PHYSICAL; nothing starts without the owner)
The phone camera is only used when the owner starts it. Kynex diagnostics on, full frames saved; the external
high-speed video stays with the owner. The owner counts each set and says the count aloud; counts are recorded as the
owner's, never inferred from the app. Original and Experimental in the same order for every comparison. Criteria are
the frozen ones referenced; nothing here changes them.
0. Before starting (owner): Patient One onboarding and consent on the phone, done by the owner; the development server
   with the fresh database and the HTTPS relay running; disk space checked; phone battery and temperature noted.
1. Motion-to-display latency: the focused protocol above (external camera >= 120 fps; arm drop, clap, start-up,
   re-detection; about 10 each; median and range per type and engine).
2. Skeleton stability and stationary noise: 20 s standing still facing the camera, then 20 s at about 45 deg, then 20 s
   side-on (arms relaxed). Gives the still periods the recordings lack (UN4), so landmark noise can be described,
   labelled as landmark-signal repeatability only. Analysis offline; no app change in the session.
3. Tracking recovery: step fully out of the picture and back, 5 times; partly out (to the side, then too close), 3 times
   each. Recovery time from the diagnostics and from the external video.
4. Stepping and unrelated movement: walk in, step toward and away, turn, pick something up: expected 0 reps (MR4). Then
   one squat set with a deliberate step, stepping test switch on (SR1 behaviour on the phone; SR1 stays not met).
5. Diagonal squat: 8 at about 45 deg and 8 front (D-FORM-1 physical check: no trunk-lean cue from the angle alone;
   front versus diagonal range difference observed, not corrected).
6. Continuous reps: 8 squats with no pause at the top, then 8 with a 2 s pause (AV: within-cycle excursion and the
   rest-before-rep understatement on a real person).
7. Shoulder flexion 8 per side and abduction 8 per arm, one deliberate same-arm repeat (LR2 on the phone).
8. Side-on squat with the feet below the picture (G11b framing line and speech).
9. Clinician report: opened by the owner (doctor account) after the session. Check that the experimental section is
   collapsed and labelled, that the three range columns and "not assessed" reasons make sense to a clinician, and note
   the symmetry wording question. Patient screens checked for no experimental content.
10. Optional, if QI Spine agrees and a goniometer and assessor are available: one VP1 trial (front, diagonal and side
   recorded together), to start the independent validation; otherwise VP1 stays a draft.
Afterwards: each set replayed through both engines; results labelled PHYSICAL; anything compared with the owner's
counts reported with those counts. Open items it can close or inform: physical latency, skeleton stability, UN4, P3-1
(reproduction attempt), LR2, D-FORM-1 physical check. It cannot close P3-2 (QI Spine) or SR1 (independent review).

## Camera sprint (8 Dec 2026; baseline d503aa1, tag sprint-baseline-d503aa1; experimental engine only)
Physical baseline: owner's phone, Original then Experimental, same place (diagnostics in `D:/dev/scratch-p2/sprint/`).
Owner's own counts and observations are supplied separately and are the only ground truth for real reps.

### A. False reps after tracking loss: cause and frozen criteria (before implementation)
Cause (PHYSICAL diagnostics, replay reproduces the live result exactly): the app passes only frames with a pose to the
tracker, so a tracking gap is invisible to it. The rep state carries across the gap; on re-entry the first frames read
progress 1.00 (partial landmarks), then fall to rest, and the tracker closes a full rep (Experimental 145.0 s and
170.8 s; the same pattern in Original's run at 120.6 s).
Change (one attempt): a gap of at least TRACKING_GAP_MS = 1000 ms between frames given to the tracker abandons any rep
under way (no rep, no partial) and requires an observed rest-zone frame before the next rep can start. 1000 ms: above
every gap inside the owner's real squat sets (max 192 ms) and the 700 ms synthetic gap of E2E1; below the app's 1.5 s
"lost" line. An engineering timing value, not a clinical threshold. Placement and framing rules unchanged.
| # | Criterion | Evidence |
|---|---|---|
| A1 | Replay of the owner's phone runs: the Experimental re-entry reps at 145.0 and 170.8 s are not counted; Original's run replayed through Experimental: no rep at 120.6 s | PHYSICAL replay |
| A2 | Experimental squat set: still 8 full (the live count; owner's count to confirm); every other replayed rep unchanged unless it starts within 1 s after a gap >= 1000 ms (each listed) | PHYSICAL replay |
| A3 | 36 regression recordings and the leg extension: identical counting; check_analysis passes | RECORDED VIDEO |
| A4 | Synthetic: a rep interrupted by a >= 1 s gap is not completed; after the gap a rep counts only after the rest zone is seen; a 700 ms gap mid-rep is still counted (E2E1 unchanged) | SIMULATED |
| A5 | Full check passes; Original unchanged | tests |
| A6 | Physical retest: walking out and back, repeated: 0 reps (owner observes) | PHYSICAL |

### A. Results (8 Dec 2026; two attempts, both reverted; evidence kept)
Evidence: `D:/dev/scratch-p2/sprint/` (defectA_attempt1_tracker.ts, defectA_attempt2.patch, sprint-a.test.ts); replay
tools in the research repository `experiments/sprint/`.
| # | Attempt 1: gap between frames given to the tracker >= 1000 ms | Attempt 2: gap since the last countable frame >= 1000 ms |
|---|---|---|
| A1 | Partly met: Experimental re-entry reps 145.0 and 170.8 s removed; Original's run replayed through Experimental still counts 120.6 s (that path has no frame gap: legs out of view for 1-3.5 s while close to the phone, a one-frame jump to progress 1.0, then back in place) | Met: all three removed |
| A2 | Met: every other replayed rep unchanged | Met |
| A3 | Met: identical counting on every recording | NOT met: owner_0512_flexion 2 full + 1 partial -> 1 full + 0 partial (the arm landmarks leave view mid-raise for about 1.0 s including the 350 ms grace, so a real rep is abandoned) |
| A4 | Met (8 synthetic tests; they fail without the change) | Met |
| A5 | not run as a full check | Met (Original 40, Experimental 155, API 99, build) |
Per the two-attempt rule the engine is back at the baseline; awaiting the owner's decision.
Separate observation for the owner (not a criterion): replaying the Original sets through Experimental counts 11 (squat
set, Original 8) and 14 (first run, Original 8); ground truth is the owner's count.
Owner's decision (8 Dec 2026): attempt 1 accepted. Re-applied with its tests: full check passes (Original 40,
Experimental 155, API 99, build); identical counting on every recording; check_analysis 314 reps pass; phone replay:
Experimental re-entry reps removed, everything else unchanged. A1 stays partly met: the legs-out-of-view path (Original
run 120.6 s) moves to Priority 4 with its own frozen criteria. A6 (physical) pending the consolidated retest.

### B. Skeleton stabilization: audit, diagnosis and frozen evaluation (before implementation)
Audit: the drawn skeleton uses DisplaySmoother (One Euro 2.0 / 20, fix 2.1, two parameter attempts; failed physical
acceptance 7 Dec: lag low, still jitter high). Counting, form and framing use PoseSmoother (One Euro 1.2 / 0.05) and stay
unchanged. Not repeated: One Euro parameter tuning.
Diagnosis (PHYSICAL, raw model output while still): the shake is raw model noise; not linked to landmark confidence
(no large step at visibility < 0.9); frame timing a minor factor (steps after > 45 ms gaps p95 0.49 vs 0.35 % body);
hips flicker frame to frame (lag-1 autocorrelation -0.27), wrists wander. The raw noise in the Experimental sets was
about twice that of the Original sets (camera 20 fps in part, conditions), so the live baseline confounds filter and
conditions: filters are compared offline on identical raw streams.
Change (one design; at most two attempts): a new display-only filter. Per joint, an online noise estimate; a
stationary/moving decision from the joint's displacement over a short window relative to its own noise (not from the
instantaneous derivative); strong smoothing while stationary, near pass-through while moving, a short blend at the
switch; landmarks of low confidence smoothed more. Output used for drawing only.
Evaluation method (offline, raw model output of the five phone diagnostics; every filter run on the same raw stream;
image coordinates aspect-corrected; % of body height = median nose-to-ankle height of the segment):
- Still segments: Original run 2 4-17 s; Experimental run 1 87-132 s. Jitter J = frame-to-frame step of the 8 body joints
  (shoulders, hips, knees, ankles), RMS over joints, median and p95 over frames.
- Movement segments: the two 8-squat sets (Original run 3 15-55 s; Experimental squat run 10-43 s). Lag L = cross-
  correlation lag of drawn vs raw hip height and knee height (1 ms grid, parabolic refinement), median of the four.
- Overshoot O: drawn hip/knee height beyond the raw range of the surrounding +-100 ms, p99 over frames.
- Frozen joints Z: episodes where a joint's raw position moves > 3% body height within 300 ms while the drawn moves < 0.5%.
- Distortion D: drawn thigh and shin length / raw length during movement, p1 and p99.
| # | Criterion | Evidence |
|---|---|---|
| B1 | J p95 at least 30% below the current DisplaySmoother on both still segments | offline PHYSICAL raw |
| B2 | L median below 25 ms | offline PHYSICAL raw |
| B3 | O p99 <= 0.5% body height; Z = 0; D within 0.95-1.05 | offline PHYSICAL raw |
| B4 | Filter cost <= 0.3 ms per frame (desktop); on the phone smoothing p95 no more than 0.5 ms above baseline | timing |
| B5 | Counting, form and framing unchanged (display output never evaluated): replay counts identical; full check passes | tests |
| B6 | Physical retest: owner judges the skeleton steadier when still and not slower when moving; J and L from the live diagnostics reported | PHYSICAL |
Reference values (same method) for the current DisplaySmoother and Original's PoseSmoother are reported alongside.

### B. Results (8 Dec 2026; two attempts, both failed, reverted; evidence `D:/dev/scratch-p2/sprint/defectB_attempt2.patch`)
Same raw streams, frozen method (research repository `experiments/sprint/eval_display.ts`):
| Filter | J still O p50/p95 | J still X p50/p95 | L median | O p99 | Z | D p1-p99 |
|---|---|---|---|---|---|---|
| raw model output | 0.09/0.27 | 0.16/0.48 | 0 | 0 | 0 | 1.00-1.00 |
| current DisplaySmoother (One Euro 2.0/20) | 0.05/0.23 | 0.07/0.35 | 16 ms | 0.11 | 0 | 0.95-1.05 |
| Original PoseSmoother (One Euro 1.2/0.05) | 0.05/0.23 | 0.06/0.30 | 95 ms | 3.9 | 25 | 0.79-1.35 |
| attempt 1 (noise = mean frame step, snap on movement) | 0.04/0.33 | 0.06/0.48 | 0 | 0.13 | 0 | 0.98-1.01 |
| attempt 2 (scatter-based band, 2-frame test, fast blend) | 0.04/0.22 | 0.05/0.43 | 1.5 ms | 0.61 | 4 | 0.90-1.08 |
Both attempts fail B1 (and attempt 2 B3). Cause: standing people sway; at the joint level sway and early movement are
not separable within a frame or two, so every switch between rest and movement shows as a step. Stopped per the
two-attempt rule; DisplaySmoother unchanged. Finding: on identical input the current display filter is already about as
steady as Original's smoother (p95 0.23 vs 0.23 and 0.35 vs 0.30) with a sixth of its lag; the larger live difference
came mostly from noisier raw input during the Experimental sets (conditions), plus Original's 95 ms lag and overshoot.

### C. Reacquisition: cause and frozen criteria (before implementation)
Cause (PHYSICAL, Experimental walk-in at 84.7 s; research repository `experiments/sprint/placement_trace.ts`): first
pose 84.72 s; walking in turned 60-80 deg and not yet upright-facing for about 1.2 s; dropouts and feet briefly out while
turning, 0.4 s; in frame, facing and in the start position from 86.29 s; placed 87.29 s (PLACE_IN_MS = 1000 ms debounce);
spoken at once. Model reacquisition and speech add nothing measurable; the app's own wait is the 1.0 s debounce; the rest
is the person walking in.
Change (one attempt): after the first placement of a set, coming back into place needs REPLACE_IN_MS = 500 ms of good
framing in the start position instead of 1000 ms. The framing and start-position tests are unchanged; the first
placement keeps 1000 ms. Engineering timing, not a clinical threshold.
| # | Criterion | Evidence |
|---|---|---|
| C1 | Phone replay: every re-placement happens 0.5 s after framing and start position are first continuously met (was 1.0 s); first placements unchanged | PHYSICAL replay |
| C2 | Phone replay: reps and partials identical; placement on/off events no more than 10% above baseline across all runs | PHYSICAL replay |
| C3 | 36 recordings identical counting; full check passes; Original unchanged | RECORDED VIDEO, tests |
| C4 | Physical retest: after walking back in, "in place" within about 1 s of standing in position (owner's view and diagnostics) | PHYSICAL |

### C. Results (8 Dec 2026; criteria as frozen in 61e01ac)
Attempt 1 (500 ms re-placement only): C1 met, C2 NOT met: a new false full rep at 49.7 s in the Experimental walk-out
run. Good framing alternated with no-pose frames while walking out (the tracker never sees those), so 0.5 s looked
continuous; progress was already 0.5 at placement. Attempt 2 (re-placement only: a frame gap over 250 ms breaks the run
of good framing, and after re-placement a rep needs the rest zone first, as in A):
| # | Result | Evidence |
|---|---|---|
| C1 | Met: every re-placement 0.50-0.53 s after framing and start position were met (was 1.00-1.04 s); first placements unchanged | PHYSICAL replay |
| C2 | Met: reps, partials and the placement on/off sequence identical to the baseline (24 events) | PHYSICAL replay |
| C3 | Met: identical counting on every recording; check_analysis 314 reps pass; full check (Original 40, Experimental 155, API 99, build) | RECORDED VIDEO, tests |
| C4 | Pending: consolidated physical retest | PHYSICAL |

### D. Spoken counts: cause and frozen criteria (before implementation)
Cause (PHYSICAL speech log): every count was generated, queued and taken, then dropped at the app's in-set voice gate
with reason "voice gap": VOICE_GAP_MS = 6000 ms between in-set lines, meant for form cues and tips, also applies to rep
counts. Reps 2-4 s apart: every other count dropped (Experimental 1, 3, 5, 7, 8). The same gate dropped Original's "2"
(shared app screen); Original stays unchanged, so the change is for the experimental coach only (as D-FB-1).
Change (one attempt): with the experimental coach, a rep count is not held back by the voice gap. Still never spoken over
a line that is playing; still dropped if it waited longer than COUNT_MAX_WAIT_MS (no stale counts); tips and form cues
keep the 6 s gap.
| # | Criterion | Evidence |
|---|---|---|
| D1 | Experimental: no count suppressed for "voice gap"; counts dropped only while a line is playing or after waiting too long | code review; physical speech log |
| D2 | Tips and form cues: gate unchanged | code review |
| D3 | Original: unchanged (same gate) | code review |
| D4 | Physical retest: every count heard in an 8-rep set (owner) and in the speech log | PHYSICAL |

## Final camera engineering sprint (8 Dec 2026; baseline d503aa1, candidate d626098, checkpoint tag checkpoint-final-sprint-start)
No physical testing in this sprint: everything below is SIMULATED, RECORDED VIDEO or a replay of earlier PHYSICAL
diagnostics, and anything that needs the owner is marked pending.

### E. Rep started by a jump in the signal (essential parts out of frame / too close): cause and frozen criteria (before implementation)
Cause (replay of PHYSICAL diagnostics, Original walk-out run, 110.4-120.6 s; tool `experiments/sprint/init_jump.ts`):
the person crouched close to the phone; 5 frames without a pose (174 ms, under the 1 s gap of A); the first frame back has
shoulder, hip, knee and ankle bunched at the bottom of the image (ankle visibility 0.46 falling to 0.15), so the knee
angle reads as a deep squat. Progress went 0.03 -> 0.99 in one step and the experimental engine counted a full rep. The
descent was never observed.
Rep starts measured (rest -> active; largest single-step progress rise in the 300 ms before the start):
- 36 development recordings, 110 starts (15-30 fps): counted reps at most 0.25; the largest 0.53 (022 bad diagonal 15.8 s,
  over a dropped frame, no rep);
- phone squat sets (PHYSICAL replay, 40 starts, ~30 fps): at most 0.16;
- known false starts: 0.95 (the full rep above), 0.39-1.89 in walk-outs (no rep).
Change (one attempt planned): a rep cannot start through a rise of more than INIT_MAX_JUMP = 0.5 progress between two
consecutive observed frames. When it happens, the tracker waits for the rest zone before the next rep (as after a gap,
A). Engineering signal limit; no clinical threshold, target or depth changes; continuous reps (restAdapt) unchanged.
| # | Criterion | Evidence |
|---|---|---|
| E1 | Phone replay: the full rep starting 110.5 s in the Original walk-out run is not counted by the experimental engine | PHYSICAL replay |
| E2 | Phone replay: every other rep and partial identical in all runs | PHYSICAL replay |
| E3 | 36 recordings identical counting; check_analysis passes; full check passes; Original unchanged | RECORDED VIDEO, tests |
| E4 | Synthetic: a one-frame jump from standing to a deep squat after a short pose dropout (< 1 s) gives no rep at 15 and 30 fps; fast legitimate squats (0.5 s descent) with one dropped frame still count at 15 and 30 fps | SIMULATED |

### E. Results (8 Dec 2026; criteria as frozen in 648a99b, none changed; both attempts reverted; UNRESOLVED)
Attempt 1 (a rise of more than 0.5 progress between consecutive measured frames cannot start a rep): E1 and E2 met;
E3 NOT met: the owner's arm recordings lose reps (abduction 7+3 -> 5+3, flexion 2+1 -> 1+0); arm raises legitimately
rise up to 0.56 per frame (52 ms). Evidence `D:/dev/scratch-p2/final/defectE_attempt1.patch`.
Attempt 2 (the same limit only across a whole-pose dropout of at least 150 ms): E1 met (the 120.6 s full rep gone), E2 met
(every other phone rep and partial identical), 36 recordings identical, E4 synthetic tests pass; E3 NOT met: the existing
test L3 (single 300 ms gaps in delivery neither create nor lose squat reps, 15 fps) fails: a 300 ms hole during a normal
descent at 15 fps already rises more than 0.5. Evidence `D:/dev/scratch-p2/final/defectE_attempt2.patch` and
`sprint-e.test.ts` (same folder). On the phone, whole-pose dropouts of 150 ms or more never happened during the three
squat sets (only in walk-outs and unrelated movement), but L3 is an established requirement and is not changed.
Two attempts failed: stopped and reverted, per the attempt rule. A third approach (for example a rate limit, rise per
millisecond of the hole, or exercise-specific essential-landmark visibility) needs the owner's approval.

### D. Deterministic speech-queue tests (final sprint; SIMULATED)
The in-set gate is moved unchanged from ExerciseRun into `artifacts/web/src/lib/voice-gate.ts` (`inSetGate`,
`inSetPriority`) so it can be tested; behaviour identical for both engines. `voice-gate.test.ts` reproduces the app's
per-frame loop (coach.hear -> coach.take every 33 ms -> gate -> a fake voice busy 0.6 s per number, 0.25 s per further
word): experimental, 8 reps 1.5/2/2.5/3/4 s apart, English and Hindi: every count spoken once, in order, within 2.5 s of
the rep, never over another line; a count behind a long tip is dropped if over 2.5 s late (no stale count), never cut by
the gate; tips keep the 6 s gap; Original unchanged (reps 2.5 s apart: "1, 4, 7" as on the phone). Web package now has
a test script (14 tests). D4 (physical: every count heard) still pending.

### Other false partials in the phone replays (investigation; no change)
The partials at 73.9, 84.0 and 179.4 s (Original walk-out run, experimental replay) and 23.7 s (Experimental unrelated
movement run, also live) are knee bends with the feet planted (ankle x fixed), hip lowering 6-10% of the picture height,
0.6-0.8 of the squat range, over 1-3 s; the 23.7 s one also bends the trunk toward the camera (torso image length -30%).
By the exercise definition these are partial squat movements; whether the owner meant them is unknown. Blocked on the
owner's annotation; whether "Not complete" should be said for such movements between reps is a product and clinical
decision. No rule invented.

### Synthetic robustness matrix (SIMULATED; research `experiments/sprint/robustness.ts`)
24 scenarios x 15/20/30 fps (jitter up to 1.7% body height, 10-30% random frame drops, irregular timing, low leg
confidence at the bottom, all confidence 0.6, pose lost 0.5/1.2/3 s, walk out of frame fully/half-way, too close with and
without a crouch, stepping with a knee bend, arm raises, a 60 deg turn, shallow dips, half squats, continuous reps).
d626098: all 72 runs as expected. d503aa1: 69/72 (pose lost 1.2 s at the bottom gives a false partial at every rate;
fixed by A). Limitation: the synthetic body stays anatomically consistent, so it does not reproduce defect E (the
model's bunched landmarks close to the camera); E is visible only in the phone replay.

### Measurement reliability record (Section 6): frozen criteria (before implementation)
Each rep's analysis gets a `reliability` record describing what its numbers are and how far the view supports them.
No value is corrected or offset, existing fields keep their meaning, and nothing is called clinically validated.
- quantity: always "relative-range" (change of the metric within the session; never an absolute clinical angle);
- angleSource: "estimated-3d" (MediaPipe world landmarks: joint and arm-elevation metrics) or "image-2d" (image-plane
  metrics, e.g. side-bend trunk lean); "other" otherwise;
- plane: the anatomical plane of the movement, declared per exercise for the eight priority exercises (squat, lunge,
  sit-to-stand, seated knee extension, glute bridge, shoulder flexion: sagittal; shoulder abduction, side bend: frontal);
  "unknown" for the others;
- view: from the rep's median body turn: front < 30 deg, diagonal 30-60, side > 60 (between the development recordings'
  front, 37-48 deg diagonal and 80-84 deg side clips); null when no turn was measured;
- observability (geometric): movement plane parallel to the image ("image-plane"), at an angle ("partly-depth") or along
  the camera axis ("depth": the value depends on the model's depth estimate); "unknown" without view or plane;
- supported: false when an image-2d metric moves along the camera axis (it cannot see that movement), with a reason;
  estimated-3d metrics stay supported but carry their observability;
- evidence: "measured-view-bias" only for squat knee values (Phase 4 geometry study: front view understates range 10-35 deg
  against a side-view proxy, no ground truth); "geometric-rule-only" for everything else.
| # | Criterion | Evidence |
|---|---|---|
| RL1 | Record present on every analysed rep, fields as above; saved optionally (API schema and types); older sessions valid | tests, API tests |
| RL2 | Synthetic squats at turn 0/45/80 deg give view front/diagonal/side and observability depth/partly-depth/image-plane; side bend at turn 80 gives supported false | SIMULATED |
| RL3 | 36 recordings: counting and every existing analysis field identical | RECORDED VIDEO |
| RL4 | Full check passes; Original unchanged | tests |

### Measurement reliability record: results (criteria as frozen in 2d34ad3, none changed)
| # | Result | Evidence |
|---|---|---|
| RL1 | Met: `analysis.reliability` on every analysed rep (`lib/motion-experimental/src/reliability.ts`); saved as an optional field (OpenAPI, generated client and zod, database type); API tests pass (99) | tests, API tests |
| RL2 | Met: 4 tests (squat 0/45/80 deg -> front/diagonal/side, depth/partly-depth/image-plane; side bend side-on unsupported; unknown never claimed) | SIMULATED |
| RL3 | Met: counting identical, every existing analysis field identical on all 314 reps, check_analysis passes | RECORDED VIDEO |
| RL4 | Met: full check (Original 40, Experimental 159, web 14, API 99, build) | tests |
On the recordings: front clips 143 reps front/depth; dataset "diagonal" clips 115 reps diagonal/partly-depth and 36 front
(measured turn under 30 deg); the owner's arm recordings image-plane. The clinician report does not show the record yet
(UI not changed in this sprint).

### Section 3: camera diagnostics (no behaviour change)
The phone diagnostics never recorded the camera's actual settings (`stream` event value was null), so the 2x raw noise of
the Experimental sets (20 fps against 27-28 fps for Original) cannot be attributed to lighting or exposure from the
existing data. Diagnostics now log the track's settings at start and every 5 s (frame rate, size, exposure mode and time,
ISO, white balance, focus, zoom; no device ids) and the picture's mean brightness once a second (32 x 24 copy). Hypothesis
for the next physical session: dim light lowers the frame rate and lengthens exposure (motion blur), raising landmark
noise. PHYSICAL, pending.

### Final sprint: verification and comparison (8 Dec 2026; final candidate fbc5874; nothing pushed, PR #11 still draft at d503aa1)
- Full check at fbc5874: Original 40/40, Experimental 159/159, web 14/14, API 99/99, build OK.
- Three-way comparison (research `experiments/sprint/compare_three.sh`; outputs `D:/dev/scratch-p2/final/compare`):
  phone replays: d503aa1 -> d626098 removes the two false full reps at re-entry (145.0, 170.8 s); final identical to
  d626098; 36 recordings identical counting in all three; check_analysis 314/314 in all three; robustness matrix
  unexpected rows 1 / 0 / 0.
- Integrated (throwaway server and database, fictional accounts, SIMULATED frames): new-format session saved and read
  back with the reliability record on 5/5 reps; older format (no cycle/session/reliability) and Original sessions valid
  and displayed; clinician report renders all three; Original sessions show no experimental section.
- Original engine: no change since d503aa1. Phone URL https://192.168.31.75:3443 serves the final build (200).
- Not verified this sprint: camera start and stop (the automated browser has no camera, and no real camera was turned
  on); all PHYSICAL items (A1 re-check, C4, D4, Section 3 lighting hypothesis, Section 7 targets).

## Sprint closed (8 Dec 2026). Final camera improvement candidate: 4a27912 (tag sprint-final-candidate)
Checkpoints: d503aa1 (tag sprint-baseline-d503aa1, physical comparison baseline, PR #11 head, draft), d626098 (tag
sprint-candidate-d626098), 4a27912 (tag sprint-final-candidate). Reproduce with research
`experiments/sprint/compare_three.sh`. Nothing merged upstream or deployed. Defect E: no further attempt without approval.

### Outstanding physical validation (owner present; Experimental engine; diagnostics on; owner's own counts are the truth)
| # | What | Item |
|---|---|---|
| PV-1 | Still standing 20 s in normal and in dim light: frame rate, exposure, brightness against landmark noise | Section 3 hypothesis |
| PV-2 | 8 squats at own pace, owner counts and notes every spoken number | D4, counting vs owner's count |
| PV-3 | Walk out, walk back, squat: "in place" within about 1 s; no rep from the re-entry | C4, A1 |
| PV-4 | Crouch close to the phone with legs out of view, stand back up | defect E (expected to still fail) |
| PV-5 | Capture-to-drawn latency, presented fps and long tasks in the same session | Section 7 targets |
| PV-6 | Owner's counts for the 7-8 Dec squat sets (replay gives 11 and 14 against live 8 and 8) | ground truth |
| PV-7 | Owner's annotation of the four partials between reps (73.9, 84.0, 179.4 s; 23.7 s) | intent unknown |
| PV-8 | Camera start, stop and switch on the phone with the final build | not re-checked this sprint |
| PV-9 | Shoulder flexion/abduction, seated knee extension, glute bridge, lunge, sit-to-stand on the phone | no physical evidence yet |

### Outstanding clinical decisions (QI Spine)
| # | Question |
|---|---|
| CV-1 | Should "Not complete" be spoken for knee bends between reps that the person may not mean as reps? |
| CV-2 | Side bend: the 30 deg target against observed 13-43 deg bends; the start-still step; diagonal-view twisting cue |
| CV-3 | Knee values from a front view understate range 10-35 deg (no ground truth): may they be shown, and only within the same view? |
| CV-4 | Wording "within measurement uncertainty" on reps whose range is not assessed |
| CV-5 | P3-2 and all draft engineering thresholds remain unconfirmed; goniometer protocol (docs/validation/joint_angle_rom_protocol.md, VP1) front, diagonal and side at once |
| CV-6 | Nothing measured by the camera is clinically validated; the reliability record says so on every rep |

### Next engineering focus (owner, 8 Dec 2026)
Pose-estimation reliability, anatomical landmark accuracy, confidence-aware tracking, and an isolated comparative
benchmark of pose-estimation approaches, to decide whether the MediaPipe foundation can be improved enough. The existing
model is not replaced without evidence.

## 14-day accelerated programme, day 1 (8 Dec 2026; base 4b89f00 = 4a27912 + documentation)
Workstreams: A computer vision (isolated benchmark, `D:/dev/posebench` + research `experiments/posebench`; no engine
change), B movement intelligence (coordinator; `lib/motion-experimental` in this worktree), C real-time performance
(isolated worktree `D:/dev/kynex-wt/perf`; nothing integrated until validated), D independent QA (evaluation scripts in
research `experiments/qa`; read-only on engines). Only the coordinator edits this file and integrates.
Data rules: Mendeley validation/test subjects 009, 015, 023, 024, 026 and held-out side-bend subjects 005-008 (including
`D:/dev/scratch-p2/devin/005|007|008_side.y4m`) are never opened. Personal recordings never leave the machine.

### Defect E, attempt 3 (authorised by the owner 8 Dec 2026, one attempt): frozen criteria (before implementation)
Approach class: exercise-specific landmark validity and movement-state continuity (is the pose after a short interruption
anatomically plausible and visible enough to count?). Not a progress-jump limit (attempts 1-2, not repeated). No clinical
movement threshold introduced.
| # | Criterion | Evidence |
|---|---|---|
| E3-1 | The known false full rep (Original walk-out run, rep starting 110.5 s, ending 120.6 s) is not counted by the experimental engine | PHYSICAL replay |
| E3-2 | Every other phone-replay rep and partial identical (all runs in original_diag_1/2, experimental_diag_3) | PHYSICAL replay |
| E3-3 | 36 recordings: identical counting (includes the fast arm raises: abduction 7+3, flexion 2+1, rec1); check_analysis passes | RECORDED VIDEO |
| E3-4 | Existing tests unchanged and passing, including L3 (300 ms gaps at 15 fps) and continuous-rep tests; synthetic robustness matrix 72/72 | SIMULATED |
| E3-5 | Full check passes; Original unchanged | tests |
If any criterion fails: revert, keep the patch, report the limitation. No further attempt.

### Defect E, attempt 3: results (criteria as frozen in 8a15715, none changed; reverted; UNRESOLVED)
Finding: the false rep (110.5-120.6 s) has no reliable frame at all (confidence seen = 0, both ankles at visibility
0.10-0.27 throughout), while every legitimate phone-replay rep has seen = 1. World bone lengths do not separate it (thigh
0.42 -> 0.28 m, shank 0.36 -> 0.30 m: MediaPipe's body prior keeps limbs plausible), so visibility, not geometry, marks
the invalid pose.
Change tried: RepRule.reliableDepth (squat only): depth and hold counted only on frames whose required landmarks are
reliable (existing definition; no new threshold). E3-1 met (false rep gone); E3-2 met (all other phone reps identical);
E3-3 met (36 recordings identical, check_analysis 314/314); robustness 72/72; **E3-4 NOT met**: the existing CF1 test
fails (squats seen with ankles at visibility 0.3 during the bend must be flagged low confidence and still counted:
"flagged, not dropped" is an established requirement). Reverted; patch `D:/dev/scratch-p2/final/defectE_attempt3.patch`.
Remaining limitation: a squat "seen" through legs the model cannot see is counted, by design (CF1). Resolving E needs a
product/clinical decision between CF1 ("count low-confidence reps, flag them") and E ("a pose the model must guess cannot
count"), e.g. count only if some reliable depth frames exist. No further attempt without that decision.

### Defect E, attempt 4 (owner's revised requirement, 8 Dec 2026; one attempt): evidence study and frozen criteria (before implementation)
Revised requirement (owner): (1) count normally with sufficient reliable evidence; (2) count and flag when some landmarks
or measures are unreliable but the evidence establishes a valid movement cycle; (3) do not count when the model has
insufficient reliable evidence that the movement occurred; (4) give repositioning guidance when essential evidence is
missing. Partial ankle visibility alone must not invalidate a squat. CF1 (movement.test.ts) is kept unchanged; its
intended behaviour: a squat seen through ankles at visibility 0.3 (tracked: above the 0.2 tracking gate, below the 0.5
reliability level) is counted and flagged "low".
Evidence study (research `experiments/sprint/evidence.ts`; per rep: longest interval with no tracked frame for that side,
i.e. the required landmarks failed the existing tracking gate or no pose; reliable share of tracked frames):
- 331 legitimate-looking squat reps (33 development recordings + phone replays): longest untracked interval <= 333 ms,
  reliable share 1.00;
- the defect E rep: untracked 3999 ms, reliable share 0.00;
- the owner's shoulder-flexion reps: untracked up to 1084 ms, reliable share 0.00 (the arm leaves the top of the picture
  at the top of a correct raise): the rule must be exercise-specific.
Design (one attempt): evidence of a movement cycle = the cycle is tracked through its phases. For exercises whose required
landmarks stay in view through a correct rep (declared per exercise; squat only, the one with evidence), a rep under way
is abandoned (no rep, no partial; rest zone needed before the next) when its side goes TRACKING_GAP_MS (existing 1000 ms,
defect A) without a tracked frame. Frames below the reliability level but above the tracking gate keep the cycle
evidenced (counted and flagged, CF1). No new threshold, no clinical depth or angle threshold. Relation to earlier work:
defect A attempt 2 measured the gap from the last countable frame for every exercise and failed on the shoulder-flexion
recording; this attempt is restricted by exercise declaration for that reason.
| # | Criterion | Evidence |
|---|---|---|
| E4-1 | The known false full rep (Original walk-out run, 110.5-120.6 s) is not counted | PHYSICAL replay |
| E4-2 | Every other phone-replay rep and partial identical | PHYSICAL replay |
| E4-3 | 36 recordings identical counting (fast arm raises included); check_analysis passes | RECORDED VIDEO |
| E4-4 | New tests sprint-e4.test.ts T1-T5 pass at 15 and 30 fps (T1-T3 valid partially visible / intermittent loss counted; T4 inferred movement not counted with a visibility event; T5 1.5 s unseen bottom not counted); written and committed before the change (T4, T5 fail on the current engine) | SIMULATED |
| E4-5 | All existing tests unchanged and passing, including CF1, L3 (300 ms gaps at 15 fps), continuous reps, sprint-a | SIMULATED |
| E4-6 | Robustness matrices: squat 72/72 and eight-exercise 192/192 | SIMULATED |
| E4-7 | Full check passes; Original unchanged | tests |
| E4-8 | Independent QA (Agent D) confirms E4-1..E4-7 on the candidate before integration | QA |
If any criterion fails: revert, keep the patch, mark defect E as requiring further evidence.
Evaluation record (written before Agent D's evaluation): criteria version = this section as committed in 494ecf8
(unchanged since); test file sprint-e4.test.ts as in 494ecf8 plus type-only fix 097fa9a (`ANKLES: number[]`; typecheck
failed without it). Candidate = branch candidate/defect-e4 commit 5a8face (patch scratch-p2/final/defectE_attempt4.patch),
baseline = 097fa9a. Decision rule (owner, 8 Dec): verified -> integrate, squat-only, status "replay-verified, awaiting
physical confirmation"; failed -> revert and close defect E until genuinely new evidence. No further E engineering either way.

### Defect A, attempt 3 (owner authorised 11 Dec 2026): tracking recovery; frozen criteria (before implementation)
Problem (found on 11 Dec 2026, recorded video sq_001 in the app, then reproduced offline from the run's own model frames):
after a tracking gap (TRACKING_GAP_MS) or a re-placement, a rep may start only after a frame in the rest zone (progress
<= exit + learned resting value). The resting value is learned only from 1 s of steady standing, so a person whose
resting value was learned straight (progress 0) and who then returns only part-way between continuous reps (0.17-0.23 in
the video) is never counted again after any interruption. In the app the set-2-after-rest case was removed separately
(a new tracker per set, 30d6a3f); real interruptions mid-set remain.
Owner's requirement: no patient must need full knee extension to resume; patient-relative recovery from reliably
observed pre-interruption posture, movement stability and exercise-specific starting conditions; the first pose after
return is never accepted automatically.
Frozen tests: `lib/motion-experimental/test/sprint-a3.test.ts` (520 tests: 15 and 30 fps, plain tracker and the app's
options; five synthetic people: straight, steadyBent, drift, restricted, restrictedDrift). On the engine before attempt 3:
464 pass, 56 fail (drift and restrictedDrift: resume after 1-60 s gaps, and the glitchy return), i.e. the defect.
| # | Owner criterion | Evidence |
|---|---|---|
| A3-1 | Walking out of view counts no rep | sprint-a3 A3-1/2, SIMULATED |
| A3-2 | Walking back into view counts no rep | sprint-a3 A3-1/2, SIMULATED |
| A3-3 | A rep interrupted by tracking loss (>= TRACKING_GAP_MS) is not completed, every phase | A3-3/12, sprint-a A4, SIMULATED |
| A3-4 | Standing with slightly bent knees can resume | A3-4/5/6/8 steadyBent, drift; RECORDED VIDEO replay below |
| A3-5 | Restricted knee extension is not permanently blocked | A3-4/5/6/8 restricted, restrictedDrift |
| A3-6 | Genuine later reps count exactly | A3-3/12, A3-4/5/6/8 exact totals |
| A3-7 | Brief occlusion (300, 700 ms) creates no duplicates; a 700 ms gap inside a rep still counts it (E2E1) | A3-7 |
| A3-8 | Long interruptions (5, 20, 60 s) recover safely | A3-4/5/6/8 |
| A3-9 | Stationary jitter with interruptions gives 0 reps | A3-9 |
| A3-10 | No Defect E regression | sprint-e4.test.ts unchanged and passing; the E4-1/E4-2 phone replays and E4-3 recordings identical |
| A3-11 | Existing tracking-safety rules stay effective | every existing test unchanged and passing (sprint-a A4, CF1, L3, movement, stepping, reliability, ...) |
| A3-12 | Several interruption lengths and movement phases | A3-3/12 (1-10 s x descending/bottom/ascending), A3-4 (1-60 s) |
| A3-13 | A different person entering does not continue the previous person's cycle | A3-13 |
| A3-14 | No invented movement while unobserved (no event in a gap, no counted rep across one) | A3-14 |
| A3-0 | The first pose after return is not accepted automatically (glitch frames then standing: no extra rep) | A3-0 |
| A3-C | Controls: every synthetic person counts correctly without interruption (before and after) | A3-C |
| A3-R | Recorded-video replay (sq_001 app run, 2 x 10 squats, the 20 s rest fed to one tracker as a gap): set 2 counts 10 (before: 0) | RECORDED VIDEO replay |
| A3-Q | Full check (run one task at a time) passes; lib/motion/ (Original) unchanged; independent QA confirms all rows before integration | tests, QA |
Scope: lib/motion-experimental only, branch dev/defect-a-recovery, not merged into the remediation or Phase 7 branches
until QA passes and the owner accepts. No new clinical threshold; no test changed to pass. If any criterion fails:
keep the patch, revert, report.

### Defect A, attempt 3: candidate results (criteria and sprint-a3.test.ts as frozen in e80c294, none changed)
Design (tracker.ts only; generic code, active only for exercises with RepRule.restAdapt, i.e. where a resting posture may
sit short of the nominal rest; others unchanged): (1) the person's own return level = the rest-side turning point of
their last completed rep (recorded when the continuous-rep rule closes a rep, or (2) below), or the rest zone if higher,
plus REST_STEADY units, capped at the restAdapt band in which the continuous-rep rule already accepts a top. (2) At a
tracking gap (frame gap or trackedCycle), a rep whose whole cycle was seen before the gap (peak >= partial, back at the
return level, settled there: already within LIVE_RISE of that level LIVE_PEAK_MS before the last frame seen) is closed
at the time it got back; anything else is dropped as before. (3) After a gap or re-placement, besides a rest-zone frame,
holding still (within REST_STEADY units) at the return level for LIVE_PEAK_MS on frames after the gap re-arms; a single
first pose never does. Constants: none new. Reused: REST_STEADY (8 units, "same resting position"), LIVE_PEAK_MS
(200 ms) and LIVE_RISE (0.02, "the movement stopped"), restAdapt band (existing top limit). No clinical threshold.
Results (candidate on dev/defect-a-recovery):
| # | Result | Evidence |
|---|---|---|
| A3-0..A3-9, A3-12..A3-14, A3-C | sprint-a3.test.ts 520/520 (before 464/520) | SIMULATED |
| A3-10 (tests), A3-11 | every other engine test file unchanged and passing (sprint-a 8/8, sprint-e4 10/10, movement 21/21 incl. CF1, tracker 28/28, stepping, reliability, ... 243 tests); typecheck clean | SIMULATED |
| A3-R | rest_exp2 replay (11.5-40.1 s, gap, 60.1 s on): set-1 events identical to before (13 reps, 14.6-40.0 s); after 60.1 s 21 reps (62.6, 64.8, 67.0, 69.4, 71.3, 73.1, 75.1, 77.2, 79.2, 81.4, 83.4, 85.6, 87.7, 89.8, 91.9, 93.9, 96.0, 98.2, 100.6, 102.6, 104.4 s), before 0. The looped video keeps squatting to the end of the log (106.3 s): 22 deep descents after 60.1 s, the 22nd still at the bottom when the log ends; first 10 reps by 81.4 s | RECORDED VIDEO replay |
| A3-10 (replays/recordings), A3-Q | not run by the implementer: E4-1/E4-2 phone replays, E4-3 recordings, full check and independent QA pending | - |

## Camera reconciliation (19 Dec 2026; base main 513a198; branch consolidate/camera-reconciliation-2026-12-19)

Full report: `docs/CAMERA-RECONCILIATION-2026-12-19.md`. Criteria frozen in `d4f1bb3` before any change. All remote
branches and PR heads audited by patch equivalence, file comparison and running each branch's own tests on main.
- R4 (experimental engine): side-view one-sided exercises choose their side when the first rep or hold starts, not from
  the first frame (adapted from the unmerged original-line fix `b9f5de0`). SIMULATED only; physical check pending.
- R5: Try it (Care > Learn, staff library) uses the same engine gate as prescribed sessions; test accounts can now try
  the experimental engine on any exercise without a prescription. Real patients unchanged.
- R1-R3: PR #14 regression tests, 14 Dec research evidence (docs and bench only) and a public 200-replay identity check
  (`bench/camera/identity.ts`).
- Owner decisions open: image-plane measurement for form checks (conflicts with the 14 Dec "evaluation only" record);
  a live range meter on the camera screen (D-055 mockups first).

## Weekly Biomechanical Baseline and Progress Assessment Engine (added to the roadmap 30 Dec 2026, Sprint 2 Day 6)
Owner's direction (30 Dec): a weekly, repeatable assessment per exercise; the first one kept for good as the baseline;
each week compared with it. Architecture and plain-English description: `docs/sprint-2/ASSESSMENT-ENGINE.md`.
Engineering foundations built in `lib/motion-experimental/src/assessment/` (protocol, calibration, start/peak/active
range per side, uncertainty, permanent chained records, comparison), **not wired into the app, SIMULATED only.**
Results: `bench/results/2026-12-30-sprint2-day6/RESULT.md`. Next steps in order, each with its own frozen criteria:
1. Goniometer study with a physiotherapist (CLINICAL tier). **Pending: no clinical-grade accuracy is claimed until it
   is done.**
2. Per-exercise uncertainty bands (Day 6: the single 7.5 deg band is too narrow for the arm raise).
3. Repeatability on real people (same person, two days; new recordings kept outside the repository).
4. Server storage that only adds records, consent wording and care-team access rules.
5. App screens for the weekly assessment and the physiotherapist's view (mobile and PC mockups first, D-055).
Sprint 2 closed 30 Dec 2026 (final assessment `docs/sprint-2/FINAL-ASSESSMENT.md`); the steps above are scheduled in the
Sprint 3 proposal `docs/sprint-3/SPRINT-3-PLAN.md` (awaiting approval), with small-movement measurement (L-1) added.

## Advanced Biomechanical and Recovery Intelligence (owner's product vision, 30 Dec 2026; proposal awaiting approval)
Mandatory core component: post-session biomechanical report and recovery intelligence, with five independent systems
(measurement, rep validation, movement quality, clinical safety, recovery). Architecture, schemas, API, safety, privacy
and validation: `docs/architecture/`; revised Sprint 3 plan and frozen criteria: `docs/sprint-3/`; Sprints 4-7:
`docs/roadmap/SPRINT-4-7-ROADMAP.md`; PR #65 readiness: `docs/sprint-2/PR-65-MERGE-READINESS.md`. Not started.
