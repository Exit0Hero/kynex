# "Good form" needs an unbroken look, attempt 2: FAILED R1, item closed (28 Dec 2026)

Criteria `CRITERIA-form-needs-sight-attempt2.md` (29f3d2a, before code). SYNTHETIC.

- Squat, trunk-side-lean, 55 deg, 2x and 3x: still 1 rep reads "ok" -> **R1 fails**. R2-R4 not run. Switch
  `formNeedsSight` stays **off** and is not wired into the app; with it off the form sweep, the gap sweep and all 65
  clips (counts and per-rep detail) are identical to before.
- **Item closed after two attempts.** Both attempts rested on a wrong diagnosis (view flicker resetting the fault
  timer).

## The real cause (traced after attempt 2; SOURCE + SYNTHETIC) -> new defect D-FORM-2
At an input turn of 55 deg the computed body turn is 55 + 7e-15 deg, just over `FRONT_MAX_TURN`. The squat then switches
to its **side-on variant** (`stepSideMode`, Phase 3), whose fault list is empty: knee-valgus and trunk-side-lean "need
the front view and are not judged side-on" (`exercises/lower.ts`). But the rep record then carries **neither a fault
nor "not assessed"** for those two checks: they are simply absent. Downstream:
- `ExerciseRun.tsx` blanks the form score (FA2) only when the *planned* exercise is the side-on squat
  (`def.id === "squat" && def.view === "side"`), so a front squat that the tracker moved to side-on mode still gets a
  numeric form score (100 for a full rep) although the knee and trunk checks never ran.
- The rep's `checks` map, the PDF "Unassessed" list and the commentary "unchecked" flag omit them likewise.
Reproduced at 65 deg turn: 6 reps, faults [], unassessed [] with a 24 deg side lean (2x the limit).

Squat is the only exercise with a side-on variant today (`squats-foam-pad` inherits it but is inactive). How often real
squat sessions switch to side-on mode was not measured.

**Proposed fix (needs the owner's approval: it would be a third change on this symptom):** in side-on mode, a rep lists
every front-definition check the side variant does not run as "not assessed". Reporting only: no count, limit or cue
changes; the form score then shows "-" for those reps (existing FA2).
