# "Good form" needs an unbroken look: frozen criteria (28 Dec 2026, before code)

**Problem (SYNTHETIC, form sweep 2216ea1 rules):** F1 (no invented fault) passes for all 4 judged pairs. F2 (no silent
pass) fails once: squat, trunk-side-lean, body turn 55 deg (the front-view gate edge), lean 2x and 3x the limit: one rep
reads "ok". Traced (SOURCE, `tracker.ts` evaluateFaults): at the gate edge the view check flips between allowed and not
allowed. Every not-seen frame resets the fault's 400 ms / 3-frame confirmation, so the fault is never confirmed. The
check was still seen for more than half the rep, so the rep reports it as good form. The same happens on a real camera
whenever a landmark the check uses flickers below the reliability level. (Turns 0-54 deg are unaffected.)

**Change (attempt 1, switch `formNeedsSight`, off by default):** a rep reports a check as "ok" only if, during the rep's
movement, the check was seen for at least one unbroken stretch of 400 ms and 3 frames (the time a fault needs to be
confirmed); otherwise the check reads "not-assessed". Only ever turns "ok" into "not-assessed": it never adds a fault,
never changes a limit, and never changes whether a rep counts (FA1: a not-assessed check does not fail a rep; FA2: the
form score shows "-").

## Pass rules
- **R1:** switch on: the form sweep has no F1 and no F2 failure for the 4 judged pairs.
- **R2:** switch on: at the intended view (0 or 90 deg), every rep reading that was "ok" or "fault" with the switch off
  is unchanged (the change does not blind clean views).
- **R3:** switch off: form sweep and all 65 clips identical. Switch on: every clip's full / partial / uncertain counts
  identical; no reading changes between "fault" and "ok"; the number of readings that move from "ok" to
  "not-assessed" on real clips is reported per exercise.
- **R4:** unit test: a clear fault with the check seen in 200 ms bursts never reads "ok"; with the check seen throughout
  it reads "fault". `pnpm check` passes.

Two attempts at most; if it fails, the switch stays off.
