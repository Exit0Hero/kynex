# D-FORM-2 fix: result (28 Dec 2026)

Criteria: `CRITERIA-side-mode-unassessed.md` (frozen and pushed in 78a0964 before code). Owner approved this third
change on the slanted-squat symptom in chat ("Yes, fix it").

**Change:** tracker option `sideModeUnassessed` (off by default). When a rep closes in side-on mode, the front checks the
side variant does not run (squat: `knee-valgus`, `trunk-side-lean`) are added to `rep.unassessed` and read
"not-assessed" in the rep analysis. Web switch `sideModeUnassessed` (code SU, test link `?camsu=1`), off in ORIGINAL
and EXPERIMENTAL. The app already hides the form score when any rep has a not-assessed check (FA2), so with the switch
on the score shows "–" for such a set. No limit, count, peak, fault or spoken correction changes.

## Rules
| Rule | Result | Evidence |
|---|---|---|
| D1 | **Pass on its stated test, with one wording caveat (below).** Switch on: squat F2 now passes (55 deg, 2x and 3x: `4F 2N 0ok`, was `4F 1N 1ok`); F1 still passes for all 4 judged pairs. Rep by rep, at 55, 60, 75 and 90 deg and every multiple, no rep judged side-on reads "ok" for either check (55 deg: 1 of 6 reps side-on; 60-90 deg: 6 of 6). | SYNTHETIC: `form-sweep.ts` with `SWEEP_OPTS={"sideModeUnassessed":true}`, plus a per-rep scratch check |
| D2 | Pass. Squat at 0-45 deg and the other 3 judged pairs at every turn: identical readings on and off. Front-judged reps at 55 deg identical on and off. | SYNTHETIC |
| D3 | Pass. Switch off: form sweep, gap sweep and all 65 clips identical to before the change. Switch on: gap sweep identical; clip counts, peaks and faults identical; 6 reps change from "ok" to "not-assessed", all squat (dr-squat-1: 1 rep, dr-squat-8: 5 reps), which by construction closed in side-on mode. | SYNTHETIC + RECORDED VIDEO (this is a reporting change, so no count ground truth is involved) |
| D4 | Pass. 3 unit tests: side-on reps list both checks with the switch on and not with it off, everything else identical; front-view reps identical. `pnpm check` passes. | UNIT |

**Wording caveat on D1.** D1 says squat "at every turn where side-on mode is used gives no 'ok' reading for any check at
any multiple". At 55 deg most reps (5 of 6) are still judged front-on, where both checks do run, and they read "ok" at
0x, 0.5x and 0.8x (correct: no fault) and also at **1.5x** (a real lean 1.5 times the limit not flagged). That 1.5x miss
is not caused by this change (identical with the switch off) and is not part of F2 (which starts at 2x): it is the front
check losing sensitivity at the edge of its 55 deg view gate. Logged as a follow-up, not fixed here.

## Status
Switch stays **off for everyone**. Turning it on for test accounts or patients needs the owner's phone check
(`?camsu=1`, squat filmed at a slant: the form score should show "–") and the owner's decision. Physio review of all
draft limits is still outstanding.
