# D-FORM-2: side-on squat must not imply good form on checks it never ran (frozen criteria, 28 Dec 2026, before code)

**Defect (D-FORM-2, safety register H12):** when a squat is filmed at more than about 55 deg the tracker switches to
the side-on squat variant, whose fault list is empty. The front checks (knee valgus, trunk side lean) are then neither
in `rep.faults` nor in `rep.unassessed`, so the app shows a form score (100 for a full rep) for checks that never ran.

**Owner approval:** this is a third change on the slanted-squat symptom. The owner approved it in chat on 28 Dec 2026
("Yes, fix it"). The two earlier attempts (`formNeedsSight`) targeted a different cause and stay off.

**Change (switch `sideModeUnassessed`, off by default):** when a rep closes while the tracker is in side-on mode,
every check of the front definition that the side variant does not run is added to `rep.unassessed` (and reads
"not-assessed" in the rep analysis). Reporting only: no limit, count, peak, fault, classification or spoken
correction changes. A rep never spans a mode switch (`stepSideMode` waits for the rep to end), so the mode at close
is the mode of the whole rep.

## Pass rules
- **D1:** switch on: in the form sweep, squat at every turn where side-on mode is used gives no "ok" reading for any
  check at any multiple (F2 passes for squat); F1 still passes for all 4 judged pairs.
- **D2:** switch on: every squat reading at front turns 0-45 deg, and every reading of the other 3 judged pairs at
  every turn, is identical to the switch off.
- **D3:** switch off: form sweep, gap sweep and all 65 clips identical to before. Switch on: every clip's
  full / partial / uncertain counts, peaks and faults identical; any reading moving from "ok" to "not-assessed" on
  real clips is reported, and must come only from squat reps closed in side-on mode.
- **D4:** unit test: a side-on squat rep lists the front-only checks as not assessed with the switch on, and not with
  it off; a front-view squat rep is identical either way. `pnpm check` passes.

One attempt. If it fails, the switch stays off and the failure is documented.
