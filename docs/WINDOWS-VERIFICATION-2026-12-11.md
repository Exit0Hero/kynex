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
