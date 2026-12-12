# Prescription integrity: frozen acceptance criteria (12 Dec 2026)

Owner approval, 12 Dec 2026. Frozen BEFORE any change; not to be changed to make a candidate pass. Separate from the calf
baseline work; nothing here is combined with it.

## Problem (trace, read-only)
- A clinician's plan item has sets, reps, hold, rest, days, times per day, side, note and range level
  (reduced / standard / advanced). It has NO movement-target field.
- The server saves `target.goal` and `target.rest` from the ORIGINAL engine's built-in exercise definition
  (artifacts/api-server/src/routes/sessions.ts), whatever engine ran and whatever the range level.
- The experimental tracker counts against its own built-in target, scaled by the range level
  (RANGE_FACTOR reduced 0.6, standard 1, advanced 1.2). The original engine ignores the range level.
- A rep is full at 0.85 of the target, in both engines.
- Calf raise: original 5 cm, experimental 3.5 cm (ankle rise). It is the only one of 25 exercises whose base target
  differs between the engines.
- Result: the 12 Dec report showed "goal 5 cm" for a count judged at 3.5 cm. Every exercise with a non-standard range
  level on the experimental engine saves the standard target.

## Owner decision
Record what is counted. Make no clinical choice now: each engine counts against its own built-in target adjusted by the
clinician's range level. The saved result must record exactly that target, the completion tolerance and the engine.
"Movement detected" is reported separately from "target reached". The 3.5 vs 5 cm question waits for clinical input. No
clinical target is invented, and no default is silently substituted.

## Criteria
| Row | Requirement |
|---|---|
| R1 | For every saved exercise result, `target.goal` and `target.rest` equal the target and start level the tracker actually counted against (that engine's definition, with the range level where that engine applies it). |
| R2 | The saved result records the engine that counted (name and version), the range level and whether that engine applied it, the completion tolerance used (0.85), and the target's source ("engine built-in"). Nothing labels a built-in target as clinician-prescribed. |
| R3 | Movement detected vs target reached: a rep reaching at least the completion tolerance x target is "target reached" (counted). A rep detected below it is "movement detected, target not reached" (partial), never shown or counted as a completed prescribed repetition. The completed count and any progress or adherence figure use target-reached reps only. |
| R4 | The 12 Dec calf case, experimental engine, standard range: a 3.6 cm raise is target reached against 3.5 cm, and the saved goal is 3.5, not 5. On the original engine the same raise is partial (full at 4.25 of 5) and the saved goal is 5. |
| R5 | Range levels: on the experimental engine the saved goal is the scaled target. On the original engine the saved result states that the range level was not applied and keeps the unscaled goal. Nothing implies scaling that did not happen. |
| R6 | No substitution: if the counting engine has no target for the exercise, the saved goal is null with a stated reason, never a value from the other engine or a hardcoded default. |
| R7 | Every one of the 25 exercises x both engines x the three range levels (where applicable): saved goal = the tracker's effective target (table-driven test). |
| R8 | Backward compatibility: sessions saved before the change stay readable and are not rewritten. A report of an old session says the target's source is unknown (recorded before the fix). |
| R9 | lib/motion (the original engine) is unchanged. No built-in target, rep rule or clinician field changes value. No new clinical value is introduced. Every new number has a written rationale. |
| R10 | The experimental engine stays restricted to test accounts as it is now. Production behaviour on the original engine is unchanged, except that saved results record the facts in R2. |
| R11 | Reports, the clinician view and the patient view show the recorded target with its source and engine. Where a session used a reduced or advanced range, that is visible. |

### R3 clarification — owner-approved 12 Dec 2026 (after independent QA finding D2)
Original R3 (kept above, unchanged) equated "reached at least tolerance x target" with "counted". Both engines also require
the exercise's hold (and, in the original engine, no form fault) before a rep counts, and R9 forbids changing that. The
owner approved this clarification; it replaces R3 for acceptance, with old-to-new traceability:
| Old R3 wording | Clarified R3 |
|---|---|
| "reaching at least tolerance x target is target reached (counted)" | R3.1 Counted = the engine's own full flag (all its counting requirements met). Unchanged counting. |
| (not distinguished) | R3.2 Target reached but not counted = reached tolerance x target (the engine's own unrounded comparison, saved per rep) but another requirement failed. Reason given only from recorded facts: hold time below the engine's holdMs; a form fault where that engine lets faults stop a count (original only); otherwise "reason not recorded". |
| "below it is movement detected, target not reached (partial)" | R3.3 Target not reached = below tolerance x target. |
| (not covered) | R3.4 Unverified = the engine could not confirm the movement (uncertain attempts), or the record predates the saved comparison. Never assigned another outcome. |
| "completed count and progress use target-reached reps only" | R3.5 Completed counts, progress and adherence use counted reps only. |
R9 holds in full: no engine, target, hold, form rule or tolerance changes.
 SIMULATED (unit and API tests), PHYSICAL (phone run on a test account). Independent QA before
any integration.

## Implementation (12 Dec 2026, feat/prescription-integrity) — criteria above unchanged
| Row | Where | Evidence |
|---|---|---|
| R1 | api-server care/counted-target.ts; routes/sessions.ts saves its rest/goal | counted-target.test.ts R7 (SIMULATED) |
| R2 | (QA D1 fixed 69a6ded: tap-counted / engine-less results save no engine or target) target.engine, engineVersion (from the existing capture record), rangeLevel, rangeApplied, tolerance, source | R2 test; report line |
| R3 (clarified) | per-rep reached flag saved from the engine's own comparison (ExerciseRun); target records holdMs and formBlocksCount; lib/rep-outcome.ts classifies; SessionReport shows the groups and per-rep notes | rep-outcome.test.ts; counted-target R7 incl. holdMs |
| R4 | calf: experimental 3.5, original 5; 3.6 cm reached vs not | R4 test (SIMULATED) |
| R5 | rangeApplied false on the original engine, goal unscaled; scaled on the experimental engine | R5 test |
| R6 | goal null with goalReason; no fallback to the other engine | R6 test |
| R7 | 25 exercises x 2 engines x 3 ranges = tracker repRule target/rest/full | R7 test |
| R8 | new target fields optional; old rows untouched; report says "Target source unknown (recorded before 12 Dec 2026)" | target-source.test.ts |
| R9 | lib/motion and lib/motion-experimental unchanged; no new clinical value | git diff |
| R10 | experimental claim from a non-test account is refused (400) | code review |
| R11 | SessionReport shows target, source, engine, range applied or not (clinician and patient report); the clinician progress chart uses the target saved with the latest session, labelled with source, engine, range and whether it varied | target-source.test.ts |
PHYSICAL evidence: pending (retest on a test account). Independent QA: pending.
