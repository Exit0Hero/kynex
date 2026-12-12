# Physical baseline session — 12 Dec 2026 (iQOO Neo 9, experimental engine, build 81c9256)

Recordings (local only, not in Git): D:/dev/kynex-fixtures/phone-2026-12-12-physical/
(lab run, session runs 1-15, sessions.log, phone-perf.csv, saved-session.json). Analysis script: D:/dev/tmp/an.mjs.
Runs 1-15 map to the plan order (durations match the saved results within 1 s).

**Limits:** no independent observer count was recorded, so true performed reps are UNKNOWN. "Prescribed 262"
is not "performed 262". Everything below is the app's own output; it can show internal inconsistencies and
tracking failures, not accuracy. Severities are provisional until confirmed against the second-phone video / owner recall.

## Performance (no thermal degradation observed)
| | Lab (35.9 °C) | Sessions (38.4 → 39.8 °C) |
|---|---|---|
| Camera FPS | 19.7 | 19.8-20.0 every run |
| Inference FPS | 14.4 | 13.3-14.5 (no downward trend) |
| Inference ms median / p95 | 55 / 66 | 55-57 / 63-76 |
| Capture-to-draw ms median / p95 | 85 / 114 | 86-90 / 119-133 |
| Chrome memory (PSS) | ~284-291 MB | peak 319 MB, back to 290 MB |
Inference fps and latency were flat across a 6 °C rise. Long-task time is ~85 % of wall time in every run:
pose inference occupies the main thread (shared, pre-existing; not heat-related). Camera capped near 20 fps; ~30 % of camera frames are not inferred.

## Per exercise (app output)
| # | Exercise | Result | Pose seen | Key diagnostic signal |
|---|---|---|---|---|
| 1 | Squat | 20/20, done | 87 % | ankles/hips out of frame 16x before start |
| 2 | Forward lunge | 13 counted, stopped | 61 % | 26 tracking-loss toggles, 43 s lost |
| 3 | Calf raise | 0, stopped | 98 % | ankles out of frame 15x; needs side-on 3x; 1 movement marked uncertain ("knee rising with the ankle too small") |
| 4 | Single-leg stance | 1 hold, stopped | 100 % | ankles out of frame 11x |
| 5 | Glute bridge | 0 full, 4 partial, stopped | 93 % | ankles out of frame; all attempts partial |
| 6 | Neck rotation | 16, done | 94 % | ok |
| 7 | Neck side bend | 0 (1 partial), stopped | **19 %** | 11 losses, 26 s lost |
| 8 | Chin tuck | 0, stopped | **32 %** | 7 losses; needs side-on |
| 9 | Shoulder flexion | 20, done | 80 % | left elbow/wrist (13,15) not seen ~29x |
| 10 | Shoulder abduction | 20 (+3 partial), done | 100 % | ok |
| 11 | Elbow flexion | 17 full + 44 partial, stopped after 196 s | 100 % | 28 rep events; partials dominate; 5 corrections |
| 12-15 | Shrug, forward bend, side bend, trunk rotation | 0, 0-2 s each | 0 % | skipped/stopped immediately after USB reconnect |

## Defects (provisional severity)
| ID | Severity | Defect | Exercises |
|---|---|---|---|
| D1 | High | Set cannot finish when reps are not counted: the only exit is Stop, so the session "doesn't end" | calf, glute bridge, SLS, neck side bend, chin tuck, elbow, lunge |
| D2 | High | Lower-limb exercises lose the feet/ankles (out of frame) and stop counting | calf, SLS, glute bridge, squat (start), lunge |
| D3 | High | Near-camera head/neck exercises: pose detected only 19-32 % of the time | neck side bend, chin tuck |
| D4 | High | Partial-vs-full split: 44 partials vs 17 full, every glute bridge partial — likely range target/reference mismatch (backlog BL-2/BL-3) | elbow flexion, glute bridge |
| D5 | Medium | Lunge tracking repeatedly lost and recovered (26 toggles) | lunge |
| D6 | Medium | Calf raise: 0 counted; the one detected movement rejected as "uncertain" (known calf defect; Stage 1 not accepted) | calf |
| D7 | Medium | Arm on far side not seen (13,15) | shoulder flexion |
| D8 | Low | Main thread ~85 % busy with inference; 20 fps camera, 14 fps inference | all |
Not confirmed: thermal throttling (none observed), duplicate counts (no evidence without independent counts).

## Shared root causes (no fixes proposed here)
1. **Framing/visibility gating** (D2, D3, D7): one camera position per exercise does not keep the required landmarks in view; counting pauses rather than degrading. Camera-placement guidance is the shared factor.
2. **Starting-reference / range calibration** (D4, D6): reference captured once and range-level scaling (BL-2, BL-3, BL-9) make full reps register as partial or uncertain.
3. **No completion path when counting stalls** (D1): set completion depends entirely on counted reps; time-out/"mark done" behaviour is a product decision.
4. **Main-thread inference** (D8): stable, not thermal; limits headroom.

## Next (needs the owner)
- Observer/second-phone counts per exercise to confirm D1-D7 and check for duplicates.
- Batch 2 (10 exercises) paused.

## Workstreams after the baseline (12 Dec, dev/kynex-integrated ff7786e)
- WS2 set completion: DONE. "End set" (test accounts' experimental engine): counted reps kept, set not completed, exercise saved "stopped". Tests SC1-SC5.
- WS5 performance: CONFIRMED cause. Inference runs on the main thread by the owner's 7 Dec decision (worker needs localStorage
  "kynex-pose-worker"="on"; it failed W4-W6). Diagnostics now record an "inference" event with the real location. Worker stays off.
- WS1 framing: CONFIRMED cause. Ankles were inside the box (y 0.90-0.96 vs box 0.98) but MediaPipe presence fell below 0.5 near the
  bottom edge, so counting paused. Placement accepts feet with too little room below them. Proposed (NOT implemented, needs approval):
  a start-only margin for lower-limb counting landmarks (e.g. ankle y <= 0.90, to be set from this evidence + sweep).
- WS3 neck: CONFIRMED cause. Exercise sessions use only the full-body pose model; head-and-shoulders framing (hips at y > 1) makes
  it drop the person (run 7: 0-44 % per 5 s). The face/regional trackers exist only in Movement Lab, not in sessions.
  Options for approval: (a) placement for neck exercises requires shoulders+hips in view (distance guidance); (b) route the existing
  face landmarker into neck exercises (larger, needs criteria).
- WS4 prescription/partials: not yet investigated in code; BL-2/BL-3/BL-9 and R1-R11 pending. All elbow/glute partial findings remain SUSPECTED.

## Targeted physical retest (before batch 2)
Independent count (second phone or observer) for every set.
1. Squat 1x10 and calf raise 1x10, phone placed so the feet are clearly above the bottom edge: record "out of frame" pauses.
2. Calf raise: press End set mid-set; check summary shows counted reps, set not completed, status stopped.
3. Neck side bend and chin tuck: once close (head and shoulders) and once at hip-visible distance: compare detection.
4. Elbow flexion 1x10 and glute bridge 1x10 with full range: compare partial counts to observer counts.
5. Diagnostics on: confirm the "inference" event reads main-thread.

## Round 2 (12 Dec): framing, neck, partial reps — dev/kynex-integrated 805da15
- WS1 DONE e756aed: start-only foot room 0.90 (owner-approved). Sweep from ankle presence vs image height (5 lower-body runs,
  9,330 ankle samples): absent 0.1-0.6 % at 0.85-0.95, 4.2 % at 0.95-0.98, 79 % at >= 0.98; feet moved 0.02-0.04 lower in sets.
  Start limit -> expected in-set max: 0.85->~0.89, 0.88->~0.92, 0.90->~0.94 (all low loss), 0.92->~0.96 (4 %), 0.95->~0.99 (79 %).
  Of the 4 real starts (0.90-0.94) only 1 would have passed 0.90: users will be asked to step back. Confirm on the retest.
  Upper-body exercises unaffected (only counting ankles). Never interrupts an active set. Tests FR1-FR6; 288 replays identical.
- WS3 stage 1 DONE 805da15: face model shadow in neck sessions (criteria NS1-NS8 frozen first). Records only.
- WS4 partial reps (no independent counts: all SUSPECTED):
  - Glute bridge: 3 of 4 reached full height but held 0.4-0.8 s at the top; rule needs 1.5 s, instruction says 2 s; coach said
    "Hold the top a little longer". Consistent with the prescription; not a measurement defect. UX risk: hold not obvious.
  - Elbow flexion (front view, target 55 deg): partial vs completed separates consistently (3D world min angle median 73 vs 63 deg)
    but the 3D estimate reached <= 55 deg in 1 of 72 reps. Either the movement fell short or the front view underestimates flexion
    (forearm toward the camera). Needs an independent angle (goniometer/second camera) before any change. 44 partials also reflect
    repeated attempts in a set that could not finish (now: End set).
  - BL-3 range level not involved (no range level in this plan). BL-2/BL-9 (reference once per set) not implicated in these runs.
  - No duplicates or fragments seen: 72 elbow analyses in 196 s (~2.7 s each), alternating-side cap explains 28 rep vs 17 accepted.
