# Recovery Intelligence: patient safety, privacy and validation (proposal, 30 Dec 2026, for approval)

## 1. Patient safety requirements
| # | Requirement | How it is checked |
|---|---|---|
| S1 | No measurement is fabricated: a value exists only if the camera measured it; gaps stay gaps; nothing is interpolated across missing frames | series flag "interpolated" must always be 0 (unit test); episodes under identity doubt carry no values |
| S2 | Unreliable measurements are never shown as accurate: every number carries status, uncertainty and method status ("engineering estimate" until validated) | schema validation; report tests |
| S3 | Missing is never shown as zero | report tests on sessions with gaps, hidden sides, side views |
| S4 | The patient is never encouraged to exceed comfortable or prescribed limits; baseline and reassessment have no rep target and no "go further" line | coaching test: no "further / more / deeper" cue in baseline or reassessment mode; live-screen test |
| S5 | Prescribed limits are set only by the physiotherapist; never raised automatically; observed capability stored separately | add-only table, role check, test that no code path writes a limit except the physiotherapist route |
| S6 | Camera measurements never establish medical safety: no "safe", "correct", "normal" wording; a limit warning says the movement went beyond the prescribed range, not that it was unsafe or safe | wording test over all report and coach strings |
| S7 | No clinically meaningful improvement is claimed without validated uncertainty; until study C2, verdicts are labelled "engineering estimate" | report tests |
| S8 | Adherence is never presented as recovery | report sections separate; recovery verdicts use assessment records only (test) |
| S9 | Force, muscle activation, joint load and clinical outcome are never computed or displayed | no such fields in the schema; the existing `muscle` timing field is displayed as "lifting / lowering time" |
| S10 | Live screen: demonstration, skeleton, counter, timer, positioning guidance and immediate safety warnings only | live-screen test (no degree values, charts or dashboards) |
| S11 | Pain increase or red flags follow the existing check-in and stop rules; new pain prompts never replace them | existing tests kept; new tests for per-exercise pain |
| S12 | All experimental features stay off for regular patients until the owner approves each after physical validation | switch tests; frozen regressions |

## 2. Privacy requirements
- **Video:** stays on the patient's phone (existing design). Kept only with `replay-on-phone` consent; deleted on
  withdrawal and after the retention period. Never uploaded. Product-improvement use is a separate, optional consent and
  is not part of this architecture.
- **Landmarks:** body joints only, no face points, no pictures (existing track). Higher-rate tracks only with consent.
- **No biometric identity:** no face recognition, no persistent body signature, no cloud identity processing (owner's
  standing rule). The identity checks stay on-device and keep nothing after the session.
- **Minimum data:** the server stores what the report needs (numbers, events, versions); nothing else.
- **Access:** patient sees their own; the physiotherapist of their care team and admins see the clinic's; family members
  see no measurement detail; every read is logged in `activity`.
- **Consent wording:** each scope has versioned wording (needs Legal and the project head's approval before release).
- **Exports:** the PDF holds numbers, graphs and the figure drawing; no video frames unless the patient chose to include
  stills.
- **Development data:** private recordings and landmarks stay outside the Git repository (existing rule).

## 3. Validation strategy
| Tier | What it can show | Used for | Status |
|---|---|---|---|
| SIMULATED | algorithm behaviour against known truth; repeatability of measurement noise | every engineering rule; regression | in use |
| RECORDED VIDEO | real people on development clips, hand counts; angle marks where available | counting, side, episodes, no-change regression | in use (65 clips; 8 locked clips exposed, need replacing) |
| PHYSICAL | live phone behaviour with the owner | each feature before patients (P1-P11 in the Sprint 2 final assessment) | none done |
| CLINICAL | agreement with a goniometer; real minimum detectable change; physiotherapist review of wording and limits | angles shown as more than "indicative"; recovery verdicts; limits | none done |

Studies needed (owner and physiotherapist):
- **C1 goniometer agreement:** knee flexion (squat), shoulder abduction and flexion, hip flexion; front and side view;
  3 trials; mean absolute difference and 95 % limits of agreement per joint.
- **C2 test-retest:** same person, two days, same set-up; per-exercise minimum detectable change.
- **C3 wording review** of every report and coach line.
- **C4 limits:** the physiotherapist defines working ranges and safety limits per prescribed exercise; engineering sets none.
- **Fresh validation recordings** replacing the exposed locked set; **two-person recordings** for identity.

Rules for every engineering item: criteria frozen before code, at most two attempts, failures recorded and kept, the
Sprint 1 regression (12) and the Sprint 2 suites (25) identical while new switches are off, `pnpm check` and CI green.
