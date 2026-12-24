# Brief pose loss during a rep: frozen criteria (24 Dec 2026)

Owner approval, 24 Dec 2026 ("Yes, try it"): let a rep finish across a pose loss shorter than 1.5 s, when the person
reappears in the same place at the same size and had already reached the bottom of the rep. This loosens the 13 Dec
re-acquisition rule (docs/camera-evidence/2026-12-13_person-reacquisition-criteria.md) for that case only.

Evidence that started it: physical test 1 (lunges in the patient camera, 2026-12-24_session-diagnosis.md). All three
missed lunges and one uncertain fell on no-pose gaps of 0.9 to 1.2 s; the guard asked for readiness again and the tracker
dropped the rep under way.

## The rule

A "brief resume" is a recovery of the same lock (the existing quick recovery: three consecutive frames inside the
continuity gate of the last position, body size plausible for this patient) after a gap of at least 1 s (MAX_GAP_MS) and
less than 1.5 s. Everything else is unchanged: a full re-acquisition, a size doubt, another person nearby (overlap, several
candidates, known distractor), or a gap of 1.5 s or more still needs readiness, as before.

On a brief resume the tracker keeps the rep under way only if it had already reached the full-rep depth before the gap;
otherwise it drops it as before. The rep then completes only through the normal return to the resting position, observed
after the gap. Nothing is invented for the hidden part: the rep's timing is marked as interrupted.

## Acceptance criteria (frozen before implementation)

- B1 Replay of the test 1 file through the app's own pipeline (subject guard, integrity check, smoother, tracker with the
  app's options). Baseline (rule off) must reproduce the live count within 1 (live 15). With the rule on: at least 2 of
  the 3 missed lunges (62.3, 79.1, 174.4 s) counted, and no rep without a matching hip dip in the proxy.
- B2 Unit tests: a 1.2 s loss at the bottom then standing counts; a 1.6 s loss does not; a brief loss before reaching
  depth does not; a resume at another place or size still needs readiness.
- B3 Replay identity: 288/288 unchanged (those inputs have no brief losses); any change explained or the attempt fails.
- B4 Drive 90/90 and owner 9/9 counts unchanged; no new rep on any negative clip.
- B5 pnpm check green.

At most two attempts. If both fail, the rule stays off and this file records why.

## Result, attempt 1 (24 Dec 2026)

Implemented behind two options, both off in the app: `SubjectContinuity({ briefResume })` and the tracker's
`briefGapResume`. Replay tool: `bench/camera/replay-diag.ts` (reproduces the live count of test 1 exactly: 15/15, same
times and sides).

| Criterion | Result |
|---|---|
| B1 baseline within 1 of live | **Pass**: 15 vs live 15, identical times and sides |
| B1 at least 2 of 3 missed lunges recovered | **Fail: 1 of 3** (62.1 s recovered, matching a real hip dip) |
| B1 no rep without a hip dip | Pass |
| B2 unit tests | Pass (tracker 5, guard 1). The first build kept the rep in one place but the unseen-cycle rule (Defect E) dropped it again; fixed in the same attempt, which did not change the B1 result. |
| B3 replay identity, rules off | Pass 288/288 |
| B5 pnpm check | Pass |

Why the other two cannot be recovered under the approved rule:
- 79.1 s: on return the person was standing, outside the continuity gate of the last position (the bottom of the
  lunge), so the guard ran a full re-acquisition (2.4 s). Recovering it would loosen the identity gate, which was not
  approved.
- 174.4 s: the loss began before the bottom was reached (no rep under way at full depth). Counting it would invent it.

Decision: the attempt fails B1 as frozen, so the rule stays off. A second attempt could only pass by loosening the
identity gate, which is outside the approval, so none was made. Whether to switch it on anyway for the one case it does
recover is the owner's decision.
