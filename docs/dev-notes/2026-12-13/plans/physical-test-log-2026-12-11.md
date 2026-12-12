# Physical phone test log: camera remediation (local, not committed)

Build: fix/exercise-camera-user-experience 5ed8c5d for tests 1, 5, 6, 7 (web bundle index-B8dHFQJg.js); retests on 83c7218, served from this PC
(https://192.168.31.75:3443), fictional test patient on the throwaway database D:/dev/kynex-localdb/remed-phone.
Label: PHYSICAL only where the owner performed the test on the phone; everything else stays "not tested".
Results are written as reported by the owner plus what the diagnostics and saved session show. The app's own count is
never used as ground truth: the owner's own count of reps done is the reference.

| # | Test | Engine | Owner's count / observation | App result | Diagnostics | Verdict |
|---|------|--------|-----------------------------|------------|-------------|---------|
| 1 | Setup + squats, start signal, every rep spoken | experimental | Owner: "it was good" (exact count not reported) | 10 counted, 1-10 spoken | recovered; start signal fired as owner stepped out (37.9 s) | PASS for counting/speech; FAIL start timing -> fixed 242b3fe |
| 2 | Spirit level / placement | | | | | not tested |
| 3 | Imperfect-form squats, live correction pop-up | | | | | not tested |
| 4 | Stationary and shallow false counts | | | | | not tested |
| 5 | Calf raises (footwear not stated) | experimental | Count stopped at some point while the rep sound continued | 5 counted, 9 partial, 5 uncertain | body turn ~54 deg (not side-on), leg landmarks ~0.5 visibility; 2 implausible accepts (65 cm, 18.7 cm) | FAIL: measurement unreliable in that view; sounds were "redo"; open (needs approval) |
| 6 | Balance (single-leg stance, both sides) | experimental | 20 s rest between sides never ended (over 1 min) | - | code + desktop reproduction | FAIL -> fixed in 30d6a3f; retest run 2 PASS |
| 7 | Forward lunges | experimental | Count stopped while the rep sound continued and lunges went on | 12 complete, all left; counter stopped at 5 | landmarks: left leg in front every time; 3 missed (2 framing, 1 defect A after re-placement) | FAIL -> switch prompt fixed 83c7218; framing + lunge defect A open |
| 8 | Defect E walk-out (needs dev/defect-e4-integrated build) | | | | | not tested |

## Defects found during physical testing
- P1 (test 6): rest countdown never ended. Cause: timer reset on every re-render. Fixed 30d6a3f (rest-timer.ts + tests).
- P2 (found verifying P1, desktop): experimental engine never counted set 2 after a rest. Fixed 30d6a3f (tracker per set).
- P3 (tests 5, 7): count stops while rep sounds continue. Code audit: the app sounded "rep" for every complete engine rep,
  while counter/voice follow the per-set count (alternating sides capped at their share). Lunges: consistent with extra
  reps on a finished side (not yet confirmed from phone data). Calf raise: cause NOT established ("redo" is a distinct
  low thud). Phone diagnostics not recovered: phone dropped off USB (adb offline, then gone) before they could be read.
  Fix 83c7218: success sound only with an accepted rep; "switch side" prompt; saved result = accepted reps. Retest needed.
- Defect A (engine, owner authorised 11 Dec): frozen criteria e80c294 (520 tests; 56 fail before); candidate ed34789 on
  dev/defect-a-recovery passes 520/520 per implementer; independent QA running. Not in the phone build.

## Recordings recovered (11 Dec 2026)
4 runs recovered over USB before reload: D:/dev/kynex-fixtures/phone-2026-12-11/diag.json.gz (+2 copies, sha256 prefix
1eb390cb06a3821c). Local only, never committed. Root causes per missed rep: docs/WINDOWS-VERIFICATION-2026-12-11.md.

## Retest run 2 (session started 10:13 UTC, build with fixes up to 242b3fe; saved results read from the test server)
Owner: did squat, calf raise, lunges, single-leg stance, then an extra session with a squat (not saved yet when checked).
Saved by the app (not ground truth; owner's own counts/observations still to confirm):
- Squat: 10 full, 32 s.
- Calf raise: 10 full (rises 3.6-4.9 cm, all plausible), 3 partial (2.5-3.3 cm), 75 s. Conditions vs run 1 unknown.
- Forward lunge: 5 left (13-28 s), then 5 right (36-49 s); nothing extra saved. Switch-side prompt not yet confirmed by owner.
- Single-leg stance: left 20 s complete, right 20 s complete, 2 sets, exercise duration 79 s (consistent with a 20 s rest;
  run 1: the rest alone took 91 s). Owner confirmation of the countdown pending.
Diagnostics for this run: not read (phone USB link offline/disconnected).
Owner's confirmation (11 Dec 2026): heard "That side is done" on lunges; the rest counted down by itself ("yes it
counted"); did 10 calf raises (footwear not stated).
Verdicts (PHYSICAL):
- Test 6 balance rest + second side: PASS (owner: countdown ended by itself; app: both 20 s holds complete, 79 s total).
- Test 7 lunges switch-side guidance: PASS (owner heard the prompt; app: 5 left + 5 right saved, nothing extra).
- Test 5 calf raise (run 2): app 10 full = owner's 10. The app also logged 3 partial movements (2.5-3.3 cm), which the
  owner did not count as raises; no false full rep. PASS for counting in this run's conditions (view/footwear not
  recorded); the run-1 measurement defect stays open (calf candidate pending).

## Retest run 3 (session 1e3bfa5b, started 10:21 UTC, build d9d597f incl. Defect A attempt 3; saved results read from the test server)
Owner (11 Dec 2026): "did 2x squats, calf, lunges, single leg balance; calf counting and tracking needs a little
improvement; single leg balance counting begins before the beep and begin word appears on the screen; rest things were
properly done". Owner's own rep counts were not stated for this run.
Saved by the app (not ground truth):
- Squat: 2 sets, 20 full (10 + 10), 72 s.
- Calf raise: 10 full, 0 partial, 79 s; one rep lasted 12.1 s (30.2-42.3 s) and one 10.8 s (43.2-54.0 s), i.e. the
  merged-attempt pattern of run 1 (peaks 6.1-8.8 cm).
- Forward lunge: 5 left (13.2-26.6 s), 5 right (34.9-48.7 s).
- Single-leg stance: status "stopped"; left 20 s complete; right side 4 broken holds (7.1, 9.6, 1.2, 14.2 s), no complete.
Diagnostics: not read (phone not connected over USB).
Verdicts (PHYSICAL):
- Test A5-2, two sets of squats: PASS per owner ("properly done"); exact count not reported by owner.
- Lunges both legs: PASS per owner (5 + 5 saved).
- Calf raise: owner reports counting/tracking "needs a little improvement" -> open (A2 calf candidate; two long merged reps).
- Single-leg stance: FAIL - hold timer runs before the beep/"Begin".
  Root cause (code + fixture run 3 replay): (a) the start gate opened once per exercise, so after the rest the second
  side (and every later set) had no start signal at all ("Now the right side. Begin." and the timer ran at once);
  (b) on the first side the engine's hold time was shown even before the signal (fixture: on one leg 14.1-16.7 s, go at
  17.3 s). Fix: own start gate per set/side, signal waits while a hold is in progress ("Put your foot down first"),
  no hold time / foot-down line before the signal. Retest needed.

## Engineering status (not physical results), 11 Dec 2026 evening
- Lunge candidate attempt 1 (79d4c6f): QA PASS WITH CONDITIONS (split-stance bobbing overcounts) -> not integrated
  (owner). Attempt 2 criteria frozen (0344239, b0446c3).
- Calf candidate 1 (e398b8d): QA PASS WITH CONDITIONS (undercounts genuine raises) -> not integrated. Attempt 2 criteria
  frozen (1918b98); candidate 2 c1e34c1; owner chose strict 60 deg per raise (9b7e8af); candidate update in progress.
- Pending owner physical tests: balance retest (hold timer fix 6232dd6 on the phone build), tracking interruption and
  recovery, live correction replay.

## Calf candidate 2b physical test (owner chose this, 11 Dec 2026) - SEPARATE TEST BUILD, nothing integrated
Build: local branch test/calf2b-phone (D:/dev/kynex-wt/phone-calf2b, not pushed) = remediation 8e80e92 app + calf
candidate 2b engine a1fa409 (only lib/motion-experimental/src differs; remediation has no engine change since d9d597f).
Served at https://192.168.31.75:3444 (proxy-3444 -> :3001), fresh throwaway database D:/dev/kynex-localdb/calf2b-phone,
fictional test patients demo01 and demo02 with plan: calf raise 3 x 10, rest 30 s (demo01 locked 15 min after a code I had used up while testing sign-in; owner uses demo02). Engine must be set to Experimental in Account
on this address (device setting, done by the owner). Ground truth: the owner's own count per set.
Planned sets: (1) side-on, normal raises, count them; (2) hands on a wall/chair (supported); (3) about 5 raises with
one side to the camera, then turn round and do the rest with the other side.
| Set | Owner's count | App counted | Partial / uncertain | Notes | Verdict |
|---|---|---|---|---|---|
| 1 side-on | | | | | not yet tested |
| 2 supported | | | | | not yet tested |
| 3 side change | | | | | not yet tested |
Attempt 1 (18:00 UTC, demo02, session 155ce425): NOT a candidate test - capture.engine "original" (Experimental not
chosen on the 3444 address). Stopped after 178 s, 0 sets, 0 reps, 0 partial; body visible 39 % of the time, 1 tracking
loss (1.8 s). Owner: "no count, nothing" (own count not yet reported). Pain 2 -> 3 recorded. Retest requested with
Experimental selected and the whole body, feet included, in frame.
Attempt 2 (18:05 UTC, demo02, session bc1fa551): candidate engine confirmed (capture.engine experimental,
@kynex/motion-experimental 62476e8 test build). Stopped after 190 s, 0 sets completed; app: 1 full (143.9-148.2 s,
4.9 cm), 2 partial (4.0, 4.3 cm), 2 uncertain; knee-bent fault x4; visible 82 %; 7 tracking losses, 35.4 s lost.
Owner: (1) raises were not counted; (2) tracking dropped even while fully visible; (3) "poor skeleton: the feet
were on my shin" - the pose model placed the ankle/foot points on the shin. Owner's own count: not yet reported.
Interpretation (not yet verified with diagnostics): landmark misplacement upstream of the counting logic; consistent
with the run-1 "ankle under-read while knees and hips rose" pattern. Verdict: FAIL (not counted); root cause to be
confirmed with a diagnostic run (owner's consent needed).

## Calf 2b attempt 2 — held-top investigation (SIMULATED, no engine change)
- Probe (D:/dev/scratch-p2/calf-hold/probe.ts, probe2.ts): holds 1/3/5/8/10/15 s, 6 raises of 6 cm, 15/30 fps, app options.
  Clean, 0.5 cm jitter, 2 cm and 4 cm ankle sag, sway: original, base experimental (ed9e439) and cand2b all count 6/6.
- Only failing case: near-ankle visibility below 0.5 for more than 1 s while held -> cand2b reports every raise uncertain
  ("ankle not seen clearly", TRACKING_GAP_MS 1000); original and base still count. Not yet shown to happen on the phone.
- Code: no maximum rep duration; a hold does not reset state; a held raise is not re-anchored; descent is detected after the hold.
- Saved session bc1fa551: reps at 122.8-124.2 (partial), 136.5-138.1 (partial), 143.9-148.2 (full); 7 losses / 35.4 s.
- Tests committed: dev/calf-measurement-2 35fbd9c calf-hold.test.ts (H1-H7, 148 pass on all three engines, 1 todo).
- Next: USB diagnostics on the 3444 tab with the owner present, to confirm the cause before any engine change.

## 12 Dec — USB diagnostic run, calf 2b, 3 raises with ~8 s holds (PHYSICAL, diagnostics only, not a pass)
- Fixture (outside Git): D:/dev/kynex-fixtures/phone-2026-12-12/calf-hold-diag-2.json.gz (771 frames, ~15 fps, experimental 62476e8).
- Result: 0 counted. One attempt (about 9.4 s, including the hold) rejected: "turned away from side-on during the raise". Raises 2 and 3: no attempt at all.
- Hold is NOT the cause: during the holds the near (right) ankle stays visible (0.8-0.95); no reset, no tracking drop; the lift reading is steady.
- Cause 1 (blocks every later raise): the start reference was taken at 24.9-26.2 s while the user was still turning into
  position (body turn 26 -> 49 deg, then 65-70 deg when side-on). After that, standing flat reads 12-15 "cm" and raised
  reads 16-21 "cm" (a real lift of about 4-6 cm on top of a false 12 cm offset). The heels never read as back down,
  so the raise can't finish and the next one can't start (rearm stays on). It never re-anchors, because the offset is far
  outside the still-window tolerance.
- Cause 2: strict 60 deg per raise. The user's side-on stance measures 50-72 deg and dips to 51-55 during the raise -> rejected.
- Raw landmarks: the hip rises ~0.035 picture units (~8 cm) while the raw ankle moves ~0.005-0.011 (~1-2.6 cm). The pose model under-reads the ankle on tiptoe.
- No engine change made. Fix candidates need owner approval and frozen criteria first.

## 12 Dec — baseline calibration fix: criteria and investigations
- Owner approved the baseline fix (experimental engine only). Owner decision (phone rows): C3 must be segmented; C1/C2
  segmented or reported "starting position not measured"; never counted from a contaminated reference.
- Frozen criteria on dev/calf-measurement-2: bc2465a calf-baseline.test.ts (B1-B9, SIMULATED; cand2b 72/100 pass),
  1dfd026 calf-baseline-phone.test.ts (P0-P5, PHYSICAL replay of D:/dev/kynex-fixtures/phone-2026-12-12/calf-hold-diag-3.json.gz,
  sha256 4c8c3a29bb4550f4, backup D:/dev/backups/phone-2026-12-12; cand2b: P0/P4/P5 pass, P1/P2/P3 fail).
- Truth cycles from shoulder height only: C1 28.5-34.8, C2 40.9-47.2, C3 50.9-55.6 s. Later in the run: short rises,
  a walk-off at 74-89 s, and a hold of about 8.5 s at 115-124 s that the app counted as "1" (peak 8.0).
- Implementation delegated (Opus agent, branch dev/calf-baseline), then independent QA.

### Viewpoint investigation (no rule change)
- Body turn (hip pair, world landmarks) by phase: standing between raises 46-61 deg (p50 52, 61, 46); raised 64-69 deg.
- Independent picture check: horizontal hip-point separation / thigh length = 0.29-0.43 standing vs 0.05-0.14 raised.
  The hips really are more apart when standing: most of the 50-72 deg spread is genuine rotation (turning toward the
  phone between raises, squaring up to side-on for the raise), not just estimation noise.
- Noise: frame-to-frame |deviation| p90 3.6-7.2 deg; a 1 s centred median narrows each phase to about +/-2-3 deg.
- The shoulder pair reads 8-13 deg more side-on than the hip pair throughout (torso twist or model bias); far-hip
  visibility stays about 1.0 even when hidden, so visibility can't flag it.
- Implication: a 1 s median would remove flicker but would NOT change which phases pass 60 deg (standing ~52 stays below).

### Anatomical investigation (no engine change; inferred values are NOT measurements)
- Per raise (cm, engine torso ruler 220 cm/unit, near = right side): shoulder 8.7-9.0, hip 6.2-8.0, knee 5.5-8.5 rise;
  ankle 0.9-4.1, heel 0.5-4.3; toe -0.4-2.4 (stays down). Knee angle 170-174 deg standing and raised (straight knees).
- Apparent shank (knee-to-ankle picture distance) 35 cm standing vs 40-41 cm raised: physically impossible, so the
  pose model places the ankle/heel too low on tiptoe (ankle under-read of about 4-5 cm).
- Possible complementary evidence: a knee rise with unchanged knee angle, toe still down, and stable body size in the
  picture. Risks to guard against: knee extension from a bent start (knee angle changes), jumps and camera movement (toe
  rises with the rest), sway (mostly horizontal). Would need its own frozen criteria and owner approval; any value
  derived from it must be labelled as estimated, not measured.

### 12 Dec: independent QA of the baseline candidate bfeba83: FAIL (rejected)
Blocking regression: the 115-124 s hold ended at 119.1 s and was re-anchored while elevated (3 times). C2 is silent.
Engine counts against def.reps.target 3.5 cm, not the session's 5 cm goal (pre-existing). Details in CAMERA_ROADMAP.md.

## 12 Dec: prescription-integrity trace (read-only, separate workstream; no change made)
- Clinician plan item (lib/db/src/schema/care.ts prescription_items): sets, reps, hold_seconds, rest_seconds, weekdays,
  times_per_day, side, note, range_level (reduced/standard/advanced). NO movement-target field.
- Server (artifacts/api-server/src/routes/sessions.ts ~158-166): the saved target.goal = def.reps.target from
  @kynex/motion (ORIGINAL engine) whatever engine ran and whatever the range level; rest likewise.
- App (artifacts/web/src/components/ExerciseRun.tsx ~270-280): the tracker gets range: rangeLevel only on the experimental
  engine (the original has no range option); the experimental tracker scales target by RANGE_FACTOR
  {reduced 0.6, standard 1, advanced 1.2} (types.ts 181, tracker.ts 646-651). The app's "best" (~352) uses def.reps.target.
- Completion tolerance: a rep is full at 0.85 of the target (tracker.ts, both engines: original 357, experimental 635).
- Calf raise: original target 5 cm, experimental 3.5 cm ("ankle rise of a 5-6 cm heel raise is ~3.5-4.5 cm", c17a5ce
  10 Dec). The only exercise of 25 whose base target differs between the engines. Experimental full at 2.98 cm.
- So the 12 Dec report showed goal 5 cm (original engine's default) for a count judged against 3.5 cm (experimental).
  Neither number was set by a clinician.
- Every exercise with a non-standard range level on the experimental engine: the saved goal is the standard target,
  not the one counted against.

### 12 Dec: QA of baseline attempt 2 (c905544): FAIL; implementation stopped (two-failures rule)
New: reference inside held raises under sway+jitter (N1); knee/hip offset silences or merges raises (N2); phone merge
64.5-72.9 (N3); base-reported rise 101.3-103.9 now silent (N4). Pre-existing blocking: silent rises 90-100 s; finish()
loses in-progress raises. Independent architectural review next. QA evidence: scratchpad/qa-baseline-2.
