# Form-fault episodes for live red joints and the video recap: frozen criteria, 24 Dec 2026

Base: 8f7e313. Engine part only (`lib/motion-experimental`). No screen changes: the red joints, on-screen correction and
recap screens wait for D-055 mockup approval (shown to the owner 24 Dec). No new form rule or threshold: an episode is
exactly the existing debounced fault (the one that already triggers today's spoken/written cue).

Attempt 1 of 2. Pass when all hold:
1. An episode opens when the existing debounce confirms a fault (same 400 ms / 3 frames), with its start at the first
   frame of that run, the rule id, the side, the attempt number and the joints the rule uses (`uses(side)`, else the
   exercise's required joints).
2. It closes on the first frame the fault is no longer confirmed (corrected, joints not reliably seen, re-acquired
   subject, tracking gap); its end is the last confirmed frame. Open episodes close at finish.
3. `activeFaults()` lists only open episodes (what the live screen may colour red).
4. Nothing else changes: events, counts, fault tallies; replay identity 288/288 against 8f7e313; Drive 90-clip counts
   identical.
5. Unit tests: a held fault gives one episode with start/end; correcting it closes the episode; hidden joints give no
   episode; clean reps give none.
6. Reported, not tuned: episodes on correct-movement recordings (false red rate) on the Drive positives and the owner's
   correct clips.

## Result (attempt 1)
| rule | result |
|---|---|
| 1-3 | pass: unit tests (3 new) |
| 4 | pass: replay identity 288/288 vs 8f7e313 (results compared without the new field); Drive 90/90 and owner 9/9 counts identical |
| 5 | pass |
| 6 | reported: Drive positive clips (22, 60 full reps): 10 episodes on 3 clips (knee-valgus 6, trunk-side-lean 4). These are AI-made demo videos with physio-noted form faults and no form labels, so these cannot be called false. Owner's correct clips (calf, lunge, flexion, chin tuck): 0; correct abduction: elbow-bent 3, elbows were bent on the checked frame. No independent form annotation exists yet: false-red rate unverified. |
| pnpm check | pass (engine 1244, web 544, API 221, build) |

Not yet: drawing (red joints), the on-screen correction, saving episodes with the session and the recap screens wait
for the mockup approval (D-055).
