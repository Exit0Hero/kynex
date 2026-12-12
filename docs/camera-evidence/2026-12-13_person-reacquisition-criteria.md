# Person re-acquisition: frozen acceptance criteria (13 Dec 2026)

Frozen before code on `feat/person-reacquisition` (base 8086f76). Experimental engine only (test accounts); the
original engine and ORIGINAL_SWITCHES are not changed. Evidence: D:/dev/reviews/retest-root-cause-2026-12-13.md (RC1);
owner confirmed a possible secondary-person source in view during the retest.

## Defect
`SubjectContinuity` accepts a lone person only within 0.95 torso lengths and 0.45-2.2x size of the last ACCEPTED
position; rejected frames never move it. A patient who moves further stays rejected while alone (calf raise 69 of 95 s).
Multi-person frames are always withheld (continuitySelection off), and acquisition/recovery needs the patient alone, so
a static poster/TV person can block the camera indefinitely.

## Design (existing infrastructure)
1. `continuitySelection` on in EXPERIMENTAL_SWITCHES (existing, simulated 96.7-100 % availability, 0 intruder frames):
   with another person in view, keep the locked patient when clearly continuous and not overlapping; otherwise withhold.
2. Known distractors: people seen while the patient was kept-continuous (poster, TV, reflection, bystander) are
   remembered and followed with the same continuity gate. They are never acquired and are ignored when re-acquiring.
3. Re-acquisition after loss: when no candidate is continuous with the stale lock, a new lock is taken only if, after
   ignoring known distractors, exactly one person remains AND is seen continuously (each frame within the continuity gate
   of the previous one, gaps < 1000 ms) for >= 1000 ms and >= 3 frames (existing MAX_GAP_MS and 3-frame recovery) AND its
   distance-invariant body size (3D world shoulder width and torso length, 1 s median) is within 0.75-1.33x of the
   patient's profile (median of the last accepted frames). Same-person 1 s medians in 24 phone recordings ranged
   0.76-1.25x (D:/dev/tmp/profile-study.mts). New number for owner approval: 0.75-1.33.
4. Diagnostics (no images, no landmark dumps): every decision has a reason; pose.ts logs candidate count and, per
   candidate, image centre, torso scale and torso visibility (2 decimals), plus re-acquisition with the size ratios.

Honest limit: this is continuity plus a gross body-size plausibility check, not identity recognition. A different
person of similar build who appears alone for >= 1 s after the patient has gone can be locked (as at session start).

## Criteria (tests: artifacts/web/src/lib/subject-reacquisition.test.ts unless stated)
| ID | Scenario | Required |
|---|---|---|
| RQ1 | Patient steps back after guidance (smaller, lower; gap 0.6 s) | Re-acquired; first frame delivered >= 1 s and <= 1.5 s after reappearing |
| RQ2 | Patient moves closer (2.3x larger) | Re-acquired as RQ1 |
| RQ3 | Patient moves sideways out of the gate | Re-acquired as RQ1 |
| RQ4 | Patient leaves 5 s, returns elsewhere | Re-acquired as RQ1 |
| RQ5 | Patient changes position (standing to lying) | Re-acquired as RQ1 |
| RQ6 | Second person enters the background while the patient is tracked | Patient frames continue (>= 95 % delivered after entry); 0 intruder frames |
| RQ7 | Patient leaves; a clearly different body (0.6x) enters alone | Never delivered |
| RQ8 | Ghost detections (single frames at random places) | Never delivered; patient unaffected when present |
| RQ9 | Temporary occlusion (0.4 s, same place) | Existing 3-frame recovery; no re-acquisition used |
| RQ10 | Repeated loss and recovery (5 cycles, new places) | Each re-acquired; 0 other-person frames |
| RQ11 | Static poster in view; patient leaves and returns elsewhere | Patient re-acquired; poster never delivered, also when alone |
| RQ12 | TV person moving within a screen area | Never delivered; patient continues and is re-acquired |
| RQ13 | Mirror reflection moving with the patient | Never delivered; patient continues; reflection alone never acquired |
| RQ14 | No counting across the unseen gap | Rep under way before a loss is not counted after re-acquisition (experimental tracker, TRACKING_GAP_MS) |
| RQ15 | Diagnostics | Every select() sets a reason; candidate summary has only count, centre, scale, visibility |
| RQ16 | Protection and regressions | All existing subject-continuity and subject-selection tests pass unchanged; ORIGINAL_SWITCHES unchanged; lib/motion unchanged; web, API, both engine suites and typecheck pass; 288 replays identical (they bypass this layer: identical by construction, which shows nothing about person tracking) |
| RQ17 | Physical (after QA) | Calf raise and "step back" prompts: no loss > 2 s while the patient is alone; second-person source in view: exercise continues |

Replay limit: the recordings hold only the selected person, not rejected candidates, so they cannot reproduce person
tracking; RQ1-RQ15 are synthetic, RQ17 needs the phone (with the new candidate diagnostics).

## Process note and corrections (recorded honestly)
The criteria and tests were written before the implementation, but were not committed separately first; they are
committed together with the candidate. Test changes made after running against the candidate, each a geometry
correction, not a weakened requirement:
- RQ4, RQ5: the return position was inside the existing recovery gate, so the existing 3-frame recovery (correctly)
  resumed in 148-192 ms. Moved outside the gate so the test exercises re-acquisition.
- RQ6: the "background" person walked into the patient, where the existing overlap protection correctly withholds.
  Now stays apart.
- RQ8, RQ13: ghosts and the reflection overlapped the patient or lay partly outside the picture, where the existing
  protection withholds. Now apart; the overlapping case is kept as a separate test (RQ8b/RQ13b) asserting protection.
Owner-requested scenarios added after the first draft: mirror (RQ13), TV (RQ12), poster (RQ11), background person (RQ6),
repositioning (RQ1-RQ5), false detections (RQ8).

Existing test changed on purpose (traceability): camera-switches.test.ts experimental defaults and label now expect
continuitySelection on (CS1); the original-engine line is unchanged.

## Results of the candidate
- Bugs found and fixed while testing: (1) a remembered distractor failed the "time must advance" rule when matched
  twice in one frame, so a poster was re-acquired; (2) re-acquisition bypassed the overlap protection (an overlapping
  reflection could be re-acquired); now refused ("reacq-overlap").
- Tests: subject re-acquisition 16 + existing subject continuity 7 + subject selection 4 = 27/27. Web 296 pass, 0 fail,
  3 todo. Typecheck clean. lib/motion-experimental 895/895, lib/motion 41/41. lib/ unchanged vs 8086f76, so the 288
  replays are identical by construction; they bypass person tracking and show nothing about it.
- Measured limitation (synthetic, D:/dev/tmp/rq-avail.test.ts): with continuity selection, a second detection apart from
  the patient costs nothing (side-wall mirror 100 %); one overlapping the patient or partly outside the picture is
  withheld by the existing protection (ghosts near the patient 77 %, a reflection right beside the patient 51 %).
- Not handled: a second person-like source in view from the very start (acquisition still needs exactly one person).

## Independent QA round 1 (candidate dd8a2f6): FAIL, and the fixes

QA passed every suite but found two real defects. Both are fixed. The criteria rows above are unchanged; regression
tests were added, and each was confirmed to FAIL on dd8a2f6 and PASS on the fix.

| Defect | Cause | Fix | Regression test |
|---|---|---|---|
| D1 (major): patient walks past a stationary poster; afterwards the poster is delivered as the patient | During the overlap the lock's last position ends on the poster, so the poster became the "continuous" candidate | If the stale lock lies within the continuity gate of a known *stationary* distractor (still within its own gate of where it was first seen), the quick paths are refused (`lock-ambiguous`) and only full re-acquisition (1 s, size check, distractors ignored) can resume | QA-D1 (3 walking speeds) |
| D2 (medium): side-on frames with one shoulder/hip pair hidden made body size unmeasurable, which was treated as a mismatch and could block recovery indefinitely | `dims()` required all four points | Each measure (shoulder width; torso from whichever side is visible) is used when available; an unmeasurable measure is inconclusive (allowed, recorded as `null` in `lastRatios`), never a mismatch | QA-D2 (recovery in place, re-acquisition elsewhere) and QA-D2 negative (a 0.6x body is still refused on the torso alone) |

Also: RQ10 and RQ12 now assert zero other-person frames (QA note); camera diagnostics for person tracking are capped
at 4 events per second (at least 1 per second).

First fix attempt (recorded): applying the D1 guard to *any* remembered distractor failed the existing frozen
subject-selection criterion (person crossing behind: 79.7 % availability against >= 95 % when apart), because a
moving person's stale entry stayed at the patient's spot. The guard was narrowed to stationary distractors; the
frozen criterion was not changed and passes.

Remaining limitations (documented, not fixed):
- Before 15 body-size samples exist there is no size check (as for first acquisition).
- A person who *moves* to the patient's last spot while the patient walks away can still be taken over through the
  quick paths, as before this work (the D1 guard covers stationary distractors only).
- Distractor memory holds 6 entries; the oldest is forgotten first.
- A similar-sized person alone in view after a loss is locked after the 1 s wait: no identity recognition is claimed.
- A person-like source in view from the very start blocks the first lock (exactly one person required).
- A detection overlapping the patient withholds frames by design (simulated availability 51-77 %).

Results after the round-1 fixes (459f394): person-tracking tests 30/30; web 299 pass, 0 fail, 3 todo.

## Independent QA round 2 (candidate 459f394): FAIL, and the fixes

The swap was gone, but the genuine patient was locked out indefinitely (QA repro v3.mts): while the patient walked
through the poster, the poster's distractor entry was re-assigned to the patient and then followed them, so the patient
was always "a known distractor" (`reacq-only-distractors`). The same happened after the poster vanished, and when the
patient later stood on the poster's former spot. The round-1 statement that the patient was "delivered again" was
wrong: the QA-D1 test only checked for patient frames, and the frames from before the overlap satisfied it.

Fixes:
- One candidate per remembered distractor per frame: each entry is claimed only by the candidate that continues it
  best, so a static poster keeps its own entry and the passing patient is not dragged into it.
- A distractor not seen for MULTI_RECOVERY_MS (the existing 2 s constant, no new number) is forgotten.
- QA-D1 now requires patient frames after the patient is clear of the poster; two liveness tests were added (poster
  gone with the patient in view; patient returning to the poster's former spot at two sizes).

QA's repros after the fix: walk-past at all speeds and end positions, poster vanishing, return to the poster's spot,
TV figure, standing bystander, two posters: patient delivered again in each, and no poster, TV or bystander frame. Two
cases still end withheld (`reacq-overlap`), by design of the existing overlap protection: the patient stopping within
0.6 combined sizes of a poster, and a poster twice the patient's size.

Added limitation: a remembered background figure that the detector misses for 2 s is forgotten; if it is then the
only figure in view, it can be locked after the 1 s re-acquisition wait unless the body-size check refuses it.

Results (this candidate): person-tracking tests 32/32; web 301 pass, 0 fail, 3 todo; typecheck clean; lib/ identical
to 8086f76, so the engine suites (895/895, 41/41) and the 288 replays are unaffected.
