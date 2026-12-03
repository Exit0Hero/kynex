# Kynex complete plan v1 (1 Dec 2026), for approval before building

| # | File | What it is |
|---|---|---|
| 1 | `Kynex-1-Complete-Plan-v1.pdf` (source `01-COMPLETE-PLAN.md`) | Scope, journeys, features with "done when", operations, timeline, risks, decisions |
| 2 | `Kynex-2-Questionnaire-v1.pdf` (source `02-QUESTIONNAIRE.md`) | Interactive evaluation questionnaire, red flags, scores |
| 3 | `Kynex-3-Architecture-and-Security-v1.pdf` (source `03-ARCHITECTURE-AND-SECURITY.md`) | Apps, AWS Mumbai, data, security, DPDP, scale |
| 4 | `Kynex-Screens-and-Design-v1.pdf` (+ `.html`) | Colour scheme, design system, layout rules, 44 screens (phone + desktop/tablet) |
| 5 | `Kynex-Exercise-Sheet-v1.xlsx` | 60 exercises, form faults, patient questions, voice lines, app labels, translations |
| 6 | `Kynex-Video-and-Voice-Prompts-v1.docx` | Prompts for videos, wrong-form clips, voice, Life Goal scenes, Recovery Body |
| 7 | `../Kynex-Launch-Plan-Report-v3-January.pdf` | Gantt v3.1, go-live Mon 4 Jan 2027 |
| 8 | `Kynex-4-Plan-v2-Changes.pdf` (source `04-PLAN-V2-CHANGES.md`) | v2 changes after review: onboarding, body map, Life Goals, mobile-first |
| 9 | `Kynex-5-Content-Pipeline.pdf` (source `05-CONTENT-PIPELINE-CLAUDE-CODE.md`) | How Claude Code makes videos, voices and translations |

**Rebuild everything** (from `build/`; needs Microsoft Edge and a Python with openpyxl, python-docx and markdown):
- `python build_content.py`: the exercise sheet and the prompts document, both from `exercises_data.py`
- `python build_mockups.py`: the screens PDF
- `python build_docs.py`: the three document PDFs
- `../build/build_report_v3.py`: the Gantt report
