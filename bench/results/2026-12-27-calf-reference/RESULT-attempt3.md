# Calf-raise standing reference, attempt 3 (owner-approved): M1–M4 and M6 passed; M5 met on raises only. Switch `repLocalReference: "steadiest"` stays OFF.

**Enabling it** needs the owner's approval and a phone check.

**M1 passed.** Gap between the engine reading and the standing-level reading:

| Session | Before | After |
|---|---|---|
| 26 Dec 18-01 | −14.5 % | −2.2 % |
| 26 Dec 19-54 | −14.6 % | −0.2 % |
| 27 Dec 08-04 | −7.5 % | −0.2 % |
| 24 Dec | −15.2 % | −13.3 % |

The 24 Dec session (background worker) loses its height in peak smoothing, which this does not address.

**M2 passed:**
- On all 14 replayable phone runs, the movements found are identical.
- The owner-confirmed session still counts 15.
- **One outcome changed:** 27 Dec (`2026-12-26T19-54` run 1) at 64.3 s, the raise refused at 399 ms of 400. It went from
  "not held" at 164 % to counted at 191 %.
- Five squat runs could not be replayed with or without the switch (already so before).

**M3 passed:**
- Non-calf clips: 1 false count, as before.
- Simulated movements: 4 of 10 counted on each pose, as before (2 of the 4 are real-raise controls; the other 2 are the
  lowered camera and the near-foot step, unchanged).

**M4 passed:** library calf-raise clips are identical (none was accepted with labels, before or after).

**M5, met on raises only.** Mean peak difference against the 240 fps reference, 27 Dec selection run:
- **The six raises:** within ±2.7 points of target at every rate. Before, they were −5 to −10 at 10–15 fps.
- **All seven movements:** 10 fps averages −7.8 points. The seventh is the step-away at 66 s (1260 % of target, not
  confirmed), which is −47 at 10 fps with or without the switch.
- **Verdict:** the frozen wording does not say which movements count, so this is reported as not met with every movement
  included.

**M6 passed:**
- `pnpm check` passes.
- The search runs once per movement, over at most 1500 ms of frames: negligible per frame.

**Not changed:** the hold measurement's frame-rate error (10 fps −92 ms, 15 fps −73 ms, 20 fps −47 ms on this run). That is
the hold-timing item, whose two attempts are used.
