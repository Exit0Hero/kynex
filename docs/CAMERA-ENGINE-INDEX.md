# Kynex movement intelligence engine: document index (28 Dec 2026)

The 28 Dec 2026 directive ("Kynex Movement Intelligence Engine") asks for twelve documents. Most already exist under
other names; this index points to them instead of duplicating them. Update the pointer, not a copy.

| Directive document | Where it lives |
|---|---|
| CAMERA_ARCHITECTURE | Pipeline map in `.claude/skills/kynex-camera-architecture/SKILL.md`; plan `docs/CAMERA-ARCHITECTURE-PLAN-2026-12-24.md`; audit `docs/CAMERA-OPTIMISATION-REGISTER-2026-12-25.md` section 2-3 |
| CAMERA_BASELINE | `bench/results/history.jsonl` (one row per run of `node bench/camera/baseline.ts`) and `bench/results/2026-12-28-day1/README.md` |
| CAMERA_BENCHMARKS | `bench/results/<date>-<topic>/` (each with CRITERIA and RESULT files); `bench/README.md` |
| CAMERA_EXPERIMENT_REGISTER | `docs/CAMERA-OPTIMISATION-REGISTER-2026-12-25.md` (register + "not to repeat"), `docs/CAMERA-PROGRESS-LEDGER.md`, `CAMERA_ROADMAP.md` |
| CAMERA_REFERENCE_REGISTER | `docs/CAMERA_REFERENCE_REGISTER.md` |
| EXERCISE_CAPABILITY_MATRIX | `docs/EXERCISE_CAPABILITY_MATRIX.md` (generated from the code; a bench test keeps it current) |
| (measurement view limits) | `docs/CAMERA_VIEW_SENSITIVITY.md` (generated, synthetic) |
| CAMERA_SAFETY_REGISTER | `docs/CAMERA_SAFETY_REGISTER.md` |
| CAMERA_DEVICE_MATRIX | Phone results in `bench/results/2026-12-22-heavy-phone/`, `2026-12-25-phone-session/`, `docs/camera-evidence/`. One test phone so far (owner's, Adreno 740). Not yet a matrix: needs more devices. |
| CAMERA_DEPLOYMENT_GUIDE | `docs/STAGING.md`, `render.yaml` |
| CAMERA_DECISION_LOG | Guide sheet "Kynex camera sprint log (PR #60)" on the owner's Drive (Decisions register tab), plus `CAMERA_ROADMAP.md` |
| CAMERA_SEVEN_DAY_ROADMAP | `bench/results/2026-12-28-day1/README.md` section "Plan for days 2-7" |
| CAMERA_FINAL_VALIDATION | To be written on day 7 |

Engineering skills for this work: `.claude/skills/` (12 skills; shared safety rules at the end of each).
