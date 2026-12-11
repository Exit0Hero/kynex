# Camera remediation: independent Windows verification (11 Dec 2026)

Imported bundle `kynex-exercise-camera-remediation.bundle` (SHA-256 1f241836…5e2, matches SHA256SUMS), branch
`fix/exercise-camera-user-experience` at 1f3b112 on baseline 6e9415b. Phase 7 (1f9781e, PR #21) untouched and separate.
Machine: Windows 11, Node 26, pnpm 10.20.0, Chrome (desktop, headless, GPU), 6 GB RAM.

## Gates
| Gate | 1f3b112 as delivered | After fixes below |
|---|---|---|
| `pnpm check` | Pass when run sequentially (`npm_config_workspace_concurrency=1`). In parallel, api-server crashed for lack of memory (errno 1455 / spawn UNKNOWN / OpenSSL malloc failure): environment, not code | Pass (sequential) |
| Tests | 40 + 243 + 100 + 58 + bench 7 = 448, 0 fail | 40 + 243 + 100 + 66 + bench 7 = 456, 0 fail |
| `bench:typecheck` | pass | pass |
| `lib/motion` vs 6e9415b | unchanged | unchanged |

## In-app runs (INTEGRATION: desktop Chrome, fake camera, development videos; NOT a phone)
Local throwaway database, fictional test patient, experimental engine unless stated. Scripts: bench/camera/run-exercise.mjs.
| Check | Input | Result |
|---|---|---|
| FIX-05/06/07 screen | front squat | No box; green edge while counting, amber when paused; full screen while counting; one large counter |
| FIX-03 spirit level | simulated sensor roll +15 / -10 / level | "Turn the phone's top to the right" / "...left" / "Phone level ✓", 1 vibration |
| FIX-03 phone bump | simulated pitch change 30 deg mid-set | Paused at 6 ("Your phone has moved"), "Good. Carrying on." on return, set completed 10/10 |
| FIX-08 tracking loss | squat video with 30 s empty picture spliced in | 2 loss lines in the 30 s episode (25 s apart); no reps during absence; counting resumed |
| FIX-10 standing still | 40 s still frame of a standing person | 0 reps, 0 uncertain |
| FIX-09 bad-form video | Mendeley dev subject 001 "bad" front | experimental 10/10, original 10/10 (no form fault was raised by either) |
| Hindi | front squat | full flow and speech in Hindi, 6/6 |
| Side-on squat (front-view exercise) | side video | 0 counted (correct: needs a front view); before fix: silent; after fix: "Turn to face the phone." |

## Defects found and fixed here (each with tests, verified in the app)
1. **807eb04 FIX-07: last rep number never spoken.** The set's last number was replaced by the closing line ("Well done.
   Exercise complete."), already so in baseline 6e9415b. Now "5. Well done. Exercise complete." (closing-line.test.ts).
2. **4093cac Summary overstated form.** "10 with good form" on a bad-squat video whose faults a front view cannot check.
   Now "10 with no form problems seen" (new test in camera-ux.test.ts; existing tests unchanged).
3. **3689b44 Wrong view was silent.** Side-on squat: 20 s amber edge, no words (engine reason flickered, so the debounced
   view event never fired). New ViewHint: "Turn to face the phone." / "Turn side-on to the phone.", stable, spoken once
   per episode (view-hint.test.ts, 4 tests).

## Open findings (not changed)
- **Original engine drops rep numbers** (FIX-07 for patients on the Original engine): counts go through the 6 s in-set
  voice gap, so on a 10-rep set only 5, 8 and "10. Well done…" were spoken. Exempting counts was deliberately limited to
  the experimental coach in sprint D and is asserted by voice-gate.test.ts:98. Changing it changes what real patients
  hear: owner decision.
- **Experimental: a rep finished while "Begin" is still queued drops early numbers** (heard 3,4,…: 1 outranked, 2
  replaced). Stale numbers are dropped by design; the video started squatting before "Begin".
- **Not testable here (no development video):** calf raise (FIX-11/12), single-leg stance (FIX-13), forward lunge
  (FIX-15), live correction pop-up (FIX-14: no assessable fault in the available videos). Engine-level simulated tests pass.
- Desktop speech timing is a headless approximation; phone TTS durations differ.

All status remains "implemented, physical testing pending" (handover section 5 checklist), plus the side-on check:
stand side-on for a squat -> "Turn to face the phone" within about 2 s, said once.

## Approved change: rep numbers for both engines (owner, 11 Dec 2026)
Counts now skip the 6 s in-set voice gap on the Original engine too (voice-gate.ts `inSetPriority`). Unchanged: never over
a playing line, voice off respected, a count waiting over 2.5 s is dropped (no stale numbers), tips and form cues keep
the 6 s gap, framing/tracking-loss lines keep their own episode limits, the last number is said in the closing line.
The sprint-D test D3 (Original "1, 4, 7") is replaced by Original tests at 1.5/2/2.5/3/4 s per rep in English and
Hindi (all 8 numbers, in order, no overlap) plus a tip-gap test. In the app (Original engine, bad-squat video, 10 reps):
before "5, 8, 10. Well done…"; after "3, 4, 5, 6, 7, 8, 9, 10. Well done…" (1 and 2 came while "Begin" was still being
said and were dropped as stale, by design).

## Approved change: start signal before counting (owner, 11 Dec 2026)
Reps 1 and 2 went unannounced because counting began while the instruction was still being spoken. Now (start-gate.ts):
once the person is first in place the app says "Good, you're in place. Start on the beep." and shows "Get ready: start
on the beep". Counting begins only when that line has finished (at least 0.8 s; 1.5 s with voice off; at most 8 s),
with the "in" beep and a green "Begin" on screen at the same moment ("Begin." is spoken if sounds are off). Before
that no rep counts, shows, sounds or is announced, and the coach queue is cleared at the start so nothing stale plays.
Safety and set-up lines are not affected. Hindi has the same lines.

Defect found while verifying it: reps done during the instruction were left out of the live count but still saved
("13 of 10 reps completed"). Saved reps, holds and uncertain attempts now include only those that ended at or after the
start signal; faults recorded on the left-out reps are subtracted from the fault counts. Known limit: a fault episode
outside any rep before the signal, and the best range of motion, still come from the whole tracker session.

Tests: start-gate.test.ts (6). Full check run one task at a time: 40 + 243 + 100 + 82, bench 7, all pass.
In the app (INTEGRATION, desktop Chrome, bad-squat video, 10 reps, en):
- Experimental: "Good, you're in place. Start on the beep." -> beep + "Begin" -> "1 … 9", "10. Well done. Exercise
  complete." Summary "10 of 10 reps completed" (before the save fix: 13 of 10).
- Original: the same order, 1 to 10 all spoken, summary 10 of 10.
Not physically tested yet: how long the gap feels with phone speech, and whether the beep is audible outdoors.

## Physical test findings fixed (11 Dec 2026)
1. **Rest between sets never ended** (PHYSICAL, owner's phone: single-leg stance, rest between the left and right side
   stuck on 20 for over a minute). The countdown re-armed a 1 s timer on every render; during rest the camera re-renders
   the screen about once a second (picture-quality check) and a new `rounds` array each render re-created the callback,
   so the timer was cleared before it fired. Now timed from a fixed end time (rest-timer.ts, 3 tests), `rounds` is
   memoised. In the app (INTEGRATION, desktop Chrome, 2 sets of 10 squats, 20 s rest): rest 40.4 -> 60.4 s, both engines.
2. **Second set never counted on the experimental engine** (found while verifying 1; never reached before, because the
   rest never ended). The rest was fed to the same tracker as a 20 s frame gap; Defect A's rule then waits for a frame in
   the rest zone (progress <= 0.15), and the person in the test video only straightens to 0.17-0.23 between squats, so
   set 2 stayed on 0 (offline replay of the run's own frames: `rearm` true to the end). Now every set ends its tracker
   and the next set starts a new one, as a new side already did. In the app: experimental and Original both "20 of 20",
   set 2 counted 1 to 10.

Open (owner decision, engine): the same Defect A rule stalls counting after any real tracking gap of 1 s or more for a
person whose standing position stays above progress 0.15 (experimental engine only). Not changed; needs criteria frozen
before any engine change.
Full check run one task at a time: 40 + 243 + 100 + 85, bench 7, all pass.

## Accepted-rep synchronisation (owner, 11 Dec 2026, after the phone test)
Phone report: on calf raises and forward lunges the counter stopped while the rep sound went on. Code audit: the app
played the "rep" sound for every complete rep the engine reported, while the counter and the spoken number follow the
count within the set. On alternating exercises each side is capped at its share, so extra reps on a finished side
sounded like counted reps without moving the counter or being spoken. (The calf-raise cause is not established: the phone
diagnostics could not be read yet; the change below makes any such mismatch impossible.)
Now one accepted-rep signal per frame (rep-feedback.ts): a success sound ("rep", "done") only when the count within the
set rises; the spoken number already follows that count; an extra rep on a finished side gives "That side is done. Now
your left/right side." (on screen and spoken once per episode, Hindi too) and no success sound; the saved result keeps
only accepted reps (extra reps on a finished side are left out, their faults taken off the fault counts). Partial
("redo"), uncertain and broken-hold events never give success feedback.
Tests: rep-feedback.test.ts, 102 tests over all 25 exercises of both engine libraries (SIMULATED event sequences).
In the app (INTEGRATION, desktop Chrome, 2 x 10 squats): both engines 20 of 20, numbers 1-10 twice. No lunge or calf
video on desktop: physical retest needed. Full check run one task at a time: 40 + 243 + 100 + 188, bench 7.

## Phone session root causes (11 Dec 2026; PHYSICAL replay of the recovered recordings)
The phone tab's camera diagnostics (4 runs, experimental engine, build 5ed8c5d) were recovered over USB before the page
was reloaded and are kept locally only (personal movement data; never committed). Replaying them offline (smoother on
every frame, tracker only inside the recorded counting windows) reproduces the live engine events exactly for squat,
calf raise and lunge. Movements were counted independently of the engine from landmark trajectories (hip height; heel
lift where visible). Per missed or suspect repetition:
- Lunge (12 complete lunges, all attributed to the left leg; landmarks agree: left foot in front, right knee low, the far
  leg less visible): reps 6-12 were complete on a side that already had its 5 -> rep sound without count (app counter
  cap, no instruction to switch; fixed 83c7218). 3 further lunges were not counted: 2 by framing (ankles left the bottom
  of the picture mid-lunge, 24.5 s and 36.9 s, rep dropped at the placement loss; guidance "Step back" came at 40.8 s),
  1 by the defect A rule after re-placement (30.1 s; the attempt-3 candidate is squat-only). 2 more during repositioning
  after a 10 s tracking loss (correctly not counted).
- Calf raise (5 counted, 9 partial, 5 uncertain): body turn about 54 degrees (side-on in 42 % of frames; the exercise
  needs side-on), lower-leg landmark visibility about 0.5. The ankle-rise measurement was unreliable both ways: 5
  rejected by the knee corroboration, 6 partials at 2.0-2.7 cm and 3 not held, and 2 accepted with implausible measures
  (65 cm in 1.1 s; 18.7 cm over 11.9 s). The sounds heard while the count stood still were the "redo" sound of partials
  and "Not complete" lines, not success sounds. No threshold lowered; open, needs frozen criteria and owner approval.
- Squat (10 counted): 2 dips before placement or during the instruction (correct); 2 short shallow dips rejected as
  "movement too quick to be a rep" (whether intended reps is unknown). Defect found: the start signal fired as the person
  stepped out of place (37.9 s; back at 40.2 s). Fixed: the signal waits until the person is in place.
- Balance: the recording shows the 20 s rest lasting 91 s (fixed 30d6a3f).
Engines on the same frames: Original squat 10 / calf 0 full, 10 partial / lunge 9 (all left); experimental and the
defect A candidate: squat 10 / calf 5, 9, 5 / lunge 12 (all left), identical.
Replay tests: phone-replay.test.ts (fixture fidelity x3, lunge feedback, start signal; 2 "todo" open defects: lunge after
re-placement, calf reps accepted without a side-on view). Skipped when the local fixtures are absent.
Full check run one task at a time: 40 + 243 + 100 + 196 (2 todo), bench 7.

## Defect A attempt 3 integrated for squats (owner approval, 11 Dec 2026)
Cherry-picked e80c294 (frozen criteria and 520 tests, unchanged) and ed34789 (candidate, independently QA-passed) as
d54ec70 and 3e50103; only lib/motion-experimental/src/tracker.ts, the frozen test file and CAMERA_ROADMAP.md change. The
recovery logic applies only to exercises with restAdapt (squat); no other exercise changes (robust_ex identical).
Re-run on the integrated branch: sprint-a3 520/520; sprint-a + sprint-e4 18/18; research harness run_suite.sh: phone
replays (E4-1, E4-2) byte-identical to the QA-passed candidate and to the engine before it; the 36 development
recordings identical counting (compare.ts) and DF2/PH1/TR1/CF1 pass on all 313 reps; squat and eight-exercise robustness
byte-identical; the owner's 11 Dec phone recordings replay unchanged (phone-replay.test.ts, fixtures executed). Full check
run one task at a time: 40 + 763 + 100 + 196 (2 todo), bench 7; web build OK; lib/motion unchanged.
Phone-replay tests now report whether the local fixtures ran ("PHONE FIXTURES EXECUTED ... sha256"); without them every
test is reported skipped as "NOT RUN ... NOT physical regression verification"; KYNEX_REQUIRE_PHONE_FIXTURES=1 fails a
run without them.

## Hold timer before the start signal (PHYSICAL report, 11 Dec 2026, retest run 3)

Report: on single-leg stance the hold timer ran before the beep and the "Begin" overlay.

Root cause (code reading, confirmed with the recorded balance run, fixture run 3):
1. The start gate was created once per exercise. After the rest, the second side (and every later set of any exercise)
   started with "Now the right side. Begin." and counted at once: no placement wait, no beep, no overlay.
2. On the first side, the hold ring read the engine's hold time directly. The engine starts a hold on the first frame in
   the hold zone, so a foot lifted during the instruction ran the timer before the signal (fixture run 3: on one leg
   14.1-16.7 s, start signal 17.3 s). A hold that began before the signal and ended after it was also kept.

Fix (app only; neither engine changed):
- Every set and side gets its own start gate: "Next set / Now the right side. Start on the beep.", then the beep and
  "Begin" overlay once the line has finished and the person is in place.
- Hold exercises (single-leg stance, plank): the signal waits while a hold is in progress, with one line "Put your foot
  down first. Then start on the beep." / "Relax first. Then start on the beep.". So every saved hold starts after it.
- No hold time, "foot down" line or reset sound before the signal. Each set keeps its own start time for the saved result.

Tests: start-gate.test.ts (later set waits for its own signal; a hold in progress holds the signal back past MAX_MS;
no hold time shown before the signal); phone-replay.test.ts P5 (fixture run 3: the pre-start hold is not shown, the
signal comes at the recorded time, and would have waited for the foot to come down). Physical retest: pending.
