# Detector identity hold, attempt 2 (the last allowed): frozen before code (28 Dec 2026)

Attempt 1 failed DH-3 (`RESULT-attempt1.md`). Diagnosis used development clips only.

**Change:** a box counts as another person only if, in addition to attempt 1's rule (score >= 0.30, IoU with the
patient's box < 0.4, intersecting the patient's box enlarged by 25 %):
- at most 50 % of the box's area lies inside the patient's box (not part of the same body);
- it does not contain 80 % or more of the patient's box (not an oversized box around the patient);
- its height is at least half the patient's box height (a person at a similar distance, not a small object or a
  distant background figure).
Rule B (two boxes overlapping the patient) is removed. Hold, release (1.5 s), readiness and stale handling unchanged.

**Known in advance:** a mirror image beside the patient is a confident, person-sized box that moves with the patient;
it cannot be told from a same-size neighbour without risking the most important safety case, so no mirror exception
is added. Composite reflection is therefore expected to keep pausing (DH-3 composite rule).

**Rules:** DH-1 to DH-5 exactly as in `CRITERIA.md`. If attempt 2 fails, the hold stays experimental and unwired, and
the evidence goes to the owner.
