# Kynex Advanced Biomechanical and Recovery Intelligence: system architecture (proposal, 30 Dec 2026)

**Status: for the owner's approval. Nothing here is built yet, and no Sprint 3 code starts before approval.** Companion
documents: `DATA-SCHEMAS-AND-API.md` (schemas, API), `SAFETY-PRIVACY-VALIDATION.md` (safety, privacy, retention,
validation), `../sprint-3/SPRINT-3-PLAN.md` (revised Sprint 3), `../roadmap/SPRINT-4-7-ROADMAP.md`,
`../sprint-3/ACCEPTANCE-CRITERIA.md` (frozen criteria), `../sprint-2/PR-65-MERGE-READINESS.md`.

**About the reference video:** the AIKYNETIX video mentioned in the brief has not reached this workspace (no attachment
in the conversation or the repository). This design therefore follows the written list of report features only; nothing
is copied from or claimed about that video. Once the video is available, the report screens get their own mobile and PC
mockups (D-055) before any layout code.

## 1. Product objective
Kynex measures movement with the phone camera, sets a personal baseline for each exercise, watches the physiotherapist's
movement limits, and tracks progress honestly. Two experiences:
- **Live session:** simple and calm: demonstration, skeleton, rep counter, timer, essential positioning guidance and
  immediate safety warnings only.
- **Post-session report:** everything technical: replay, angles, graphs, reps, phases, asymmetry, compensation,
  baseline, limits, trends, pain, confidence. Interactive, plus a downloadable PDF.

## 2. What already exists (reviewed 30 Dec 2026) and is reused
| Need | Existing, proven piece (reuse) | Gap |
|---|---|---|
| One measurement engine | `lib/motion-experimental/src/tracker.ts` (`ExerciseTracker`), exercise metrics in `exercises/`, peaks, phases, trajectory, speed, symmetry, confidence in `movement.ts` (`RepAnalysis`) | Measurement only exists inside rep counting (see 3.1) |
| View reliability | `reliability.ts` (`reliabilityOf`, plane, view, observability, `clinicallyValidated: false`) | Per-exercise uncertainty bands (Sprint 3) |
| Movements too small to count | `SessionResult.small` (peak and reason, from 35 % of target) | No start value, no confidence; nothing below 35 %; not saved by the server |
| Discarded / uncertain movements | `SessionResult.discarded`, `uncertain` (with reasons; no measurement kept for identity doubt) | Saved times exist; report display partial |
| Weekly baseline engine | `assessment/` (protocol, calibration, measure, record chain, compare) from Sprint 2 Day 6 | Not wired; D6-2 and L-1 failed; reads counted reps only |
| Saved rep data | `session_exercises.reps` (`SavedRep`, `SavedRepAnalysis` with phases, trajectory, speed, confidence, reliability, symmetry, "assessed" states) | No per-frame angle series; no algorithm or limit version per value |
| Skeleton replay without video | `motion_tracks` (19 joints, 10 per second, millimetres, no picture), `track.ts`, `FigurePlayer` in `SessionReport.tsx` | 10 per second is too coarse for frame-by-frame; no angles stored alongside |
| Video replay with overlay | `videos.ts`: video kept **on the phone only** (IndexedDB) with a time-synchronised body outline and camera-restart segments; `recap.ts` moments | Consent is one broad tick today ("improveKynex"); no per-recording consent; no frame stepping |
| Post-session report | `SessionReport.tsx` (710 lines): target source, rep outcomes, rep chart, figure replay, phone video with outline, moments, consistency | No baseline, limits, weekly trends, uncertainty display, PDF |
| Pain | `sessions.check_in` (pain 0-10, red flags), `pain_after`, `symptom_reports`, feedback tag "hurt" | Not linked to an exercise's measurement |
| Clinician limits | `prescription_items` (sets, reps, hold, rest, days, side, range level) | **No movement limit field**: there is no physiotherapist working range or safety limit today |
| Live screen | `ExerciseRun.tsx` shows no angle numbers (source search, 30 Dec) | The partial-rep cue says "Try to go a little further next time" (`tracker.ts:520`): conflicts with the new rule (section 9) |
| Research-only modules | `models/` (orchestrator, compensation, measurement confidence): Movement Lab only | Not on the patient path; compensation may be reused after review |

Rule: **no second measurement engine.** New work extends the tracker's measurement path and the `assessment/` module;
the Movement Lab models stay research-only unless an item with frozen criteria moves a piece across.

## 3. Five independent systems
The brief asks that measurement, repetition validation, movement quality, clinical safety and recovery assessment be
independent. Today they are tangled: a movement is measured only if it becomes a rep, and the coaching cue mixes
encouragement with counting. Target design:

```
camera -> pose model -> person guard -> integrity / left-right restore -> measurement smoother
                                                   |
                         (A) MEASUREMENT STREAM  (one per frame, per side, per exercise metric; never gated by counting)
                                |              |                 |                    |
            (B) REP VALIDATION  |  (C) MOVEMENT QUALITY  |  (D) CLINICAL SAFETY   |  (E) RECOVERY ASSESSMENT
            counts reps from A  |  form, compensation,   |  physio limits, pain,  |  baseline, weekly reassessment,
            (existing tracker   |  velocity, stability   |  red flags, immediate  |  comparisons, trends
            rules, unchanged)   |  from A (labels only)  |  warnings              |  (assessment/ module)
                                \______________ session record (all five outputs, timestamped) ______________/
                                                        |
                                           post-session report and PDF
```

| System | Input | Output | Must never |
|---|---|---|---|
| A Measurement | landmarks after the guards | per-frame metric value per side with validity, confidence, visibility, identity state; movement episodes | depend on whether a rep was counted; fill a missing frame with a guess |
| B Rep validation | A | counted / partial / uncertain reps (existing rules) | delete a movement from A |
| C Movement quality | A + landmarks | form checks, compensation labels, velocity, smoothness, stability, consistency (labels with confidence) | call a movement correct or safe |
| D Clinical safety | A + physio limits + pain | "beyond the prescribed limit" and pain-related events, immediate warnings, review flags | invent a limit; claim a movement is medically safe |
| E Recovery | records of A (+ B, C, D context) | baseline, weekly reassessment, comparison verdicts, trends | treat adherence (sessions done, reps counted) as recovery; raise a limit |

### 3.1 Measurement stream (system A): closing the Sprint 2 limited-range gap
Today a squat under about 37 deg of knee bend or an arm raise under about 72 deg leaves no record anywhere; up to about
47 / 89 deg only a peak is kept in `small`; from there it becomes a rep (SIMULATED, Day 7 probe). Design:
- The tracker already computes the exercise metric on every frame before counting. System A records it as a **series**
  (value per side, validity, confidence) independent of the rep state machine.
- **Movement episodes** are segmented from the series by a noise-aware rule: a departure from the still start larger
  than the measurement's own noise (from the repeatability study, about 4-9 deg) lasting at least the exercise's minimum
  movement time. Not by a fraction of the counting target. Each episode gets start value, peak, active range, duration,
  side, confidence and "reached counting target: yes / no".
- Counting (B) is unchanged and still decides reps; an episode is linked to the rep it became, if any.
- Severely restricted movements are therefore measured even when they never qualify as a rep (brief, section 2).

### 3.2 Personalised exercise baseline (first time an exercise is done)
Sequence, all guided by existing screens and Fola lines (new lines silent with words on screen until recorded):
1. Camera position and tracking quality (existing framing and placement checks).
2. Neutral start position: still capture (`assessment/calibration.ts`: every sample within 8 deg / 3 cm for 1.5 s).
3. Pain and discomfort before (existing check-in scale, linked to this exercise).
4. Comfortable assessment movements, **within the physiotherapist's prescribed limits** (system D); the patient is told
   to move only as far as is comfortable; no rep target, no encouragement to go further.
5. Measurement from system A: start, peak, active range per side, movement quality labels (C), uncertainty.
6. Restricted movements recorded even if no rep counts (3.1).
7. Stored permanently as the original baseline (`assessment/record.ts` chain; server table add-only).
Observed capability (what the camera measured) and clinically approved boundaries (what the physiotherapist set) are
stored separately and never merged.

### 3.3 Weekly reassessment (every 7 days, when clinically appropriate)
- The same protocol (hash-identified) as the baseline, offered when 7 days have passed **and** the physiotherapist has
  the reassessment enabled for that exercise.
- Compared with: the original baseline, the previous week, the full history, and the physiotherapist's objective (shown
  side by side; never used to change a limit).
- Verdicts per side (no clinical wording): **measurable improvement** (change beyond the minimum detectable change in the
  direction of the objective), **stable** (within it), **possible plateau** (stable over at least 3 consecutive
  reassessments while an objective is not reached), **possible deterioration** (change beyond the minimum detectable
  change away from the objective), **insufficient measurement confidence** (any comparability or confidence rule fails).
  Until real-person minimum detectable change exists (study C2), the threshold is the current conservative combined band
  (about 10.6 deg) and every verdict is labelled "engineering estimate, not clinically validated".
- Adherence (sessions completed, reps counted) is shown in its own section and never feeds a recovery verdict.
- Limits are never raised automatically; a deterioration or plateau only creates a physiotherapist review flag.

## 4. Live camera interface (system boundary)
Shows only: exercise demonstration, skeleton, rep counter, timer, essential positioning guidance, immediate safety
warnings. **Never:** angle numbers, range graphs, dashboards, recovery analytics. Today's screen already shows no angle
numbers (source check); Sprint 3 adds a test that fails if a degree value or chart component appears in the live screen.
Coaching changes needed (each needs owner approval, and Fola recordings or silent text):
- The partial-rep line "Good. Try to go a little further next time." is replaced, in baseline and reassessment mode at
  least, by a neutral line such as "Good. Move only as far as is comfortable." Wording for the normal session is the
  owner's and physiotherapist's decision.
- During baseline and reassessment the rep counter shows attempts, not progress towards a target.

## 5. Post-session report
Built on `SessionReport.tsx` (patient and clinician variants), extended section by section; every value carries its
confidence and "not measured" is shown as such, never as zero.

| # | Feature (brief) | Source | Notes |
|---|---|---|---|
| 1 | Replay with consent | phone video (`videos.ts`) | per-recording consent (privacy doc); without consent: figure replay from the joint track |
| 2 | Frame-by-frame playback | phone video frames; joint track at full rate | frame stepping on the phone video; joint track raised from 10 to the measured rate for consented sessions only (size budget in data doc) |
| 3 | Synchronised skeleton overlay | outline in `videos.ts` + joint track | one clock (section 6) |
| 4 | Anatomical joint-angle visualisation | measurement stream A | angle arc drawn on the joint, labelled with confidence |
| 5 | Start, minimum, maximum angle | A | per rep and per episode |
| 6 | Active range | A | episode start to peak |
| 7 | Exercise-specific measures | exercise metric + secondary metrics | only metrics the exercise defines |
| 8 | Rep-by-rep analysis | B + A | counted, partial, uncertain, small, discarded, each with reason |
| 9 | Movement phases | `RepAnalysis.phases` (out, peak, return) + rest, setup, transition | from A |
| 10 | Angle graphs over time | A series | gaps drawn as gaps |
| 11 | Left/right asymmetry | A per side + `symmetry` | with combined uncertainty; "not comparable" when views differ |
| 12 | Posture and compensation | C | labels with confidence; no clinical judgement |
| 13 | Velocity, stability, consistency | C (`speed`, `consistencyOf`) | engineering values; "lifting / lowering time", not "muscle" |
| 14 | Exact timestamps | session timeline (data doc) | exercise, reps, phases, rest, setup, transitions, interruptions, safety events |
| 15 | Original baseline | E | |
| 16 | Prescribed working range and limits | D (new prescription fields) | shown with version and who set them |
| 17-18 | Weekly reassessment, comparisons | E | original, previous, history |
| 19 | Trends, plateau, deterioration | E | section 3.3 wording; physiotherapist review flag |
| 20 | Pain | check-in + per-exercise pain | before / after; linked by session and exercise |
| 21 | Confidence and uncertainty | A, E | on every number |
| 22 | PDF | server-rendered from the same report data | no video in the PDF; optional still images only with consent |
| 23 | Patient and physiotherapist dashboards | report data | layout needs mockups and approval (D-055) |

**Never shown or inferred:** force, muscle activation, joint load, clinical outcome, "safe" or "correct". A field without
a validated method is not computed (data doc: `methodStatus`).

## 6. Replay synchronisation
One session clock: **milliseconds since the exercise's measurement start** (the clock already used by saved reps and the
joint track). Every stored sample, event, rep, phase and safety event uses it. The phone video stores its offset to that
clock (`StoredVideo.trackOffsetMs`, existing) and its camera-restart segments (existing); a moment inside a gap has no
picture and seeks to the next segment (existing `recap.ts` rule). Frame clock: the inference timestamp today; capture
timestamps stay a separate, off switch until validated, and the clock source is recorded per session.

## 7. Feature dependency matrix
Read across: the row needs the columns marked.

| Needs -> | A stream | Episodes | Uncertainty bands | Repeatability / MDC | Physio limits | Consent model | Storage tables | Validation (physical / clinical) |
|---|---|---|---|---|---|---|---|---|
| Limited-range measurement | x | x | x | | | | | physical |
| Personal baseline | x | x | x | | x | | x | physical |
| Weekly reassessment | x | x | x | x | x | | x | clinical (C2) |
| Plateau / deterioration | x | x | x | x | x | | x | clinical (C2) |
| Safety events (limits) | x | | x | | x | | x | clinical (limits set by physio) |
| Report: angles, graphs, phases | x | x | x | | | | x | physical |
| Report: replay with video | | | | | | x | | physical |
| Report: frame-by-frame skeleton | x | | | | | x (higher-rate track) | x | |
| Asymmetry | x | x | x | x | | | x | clinical (C1) |
| Compensation labels | x | | x | | | | x | clinical review |
| PDF | report data | | | | | x (images) | x | |
| Dashboards | report data | | | | x | | x | mockups (D-055) |

## 8. Rules carried over (unchanged)
Frozen Sprint 1 regression (12 checks) and Sprint 2 suites (25) identical while new switches are off; the 7.5 deg error
benchmark kept and not widened; D5-1, D6-2 and L-1 stay failed; H1 and H11 open; every experimental feature off for
patients; no facial recognition or stored identity data; Fola is the only voice; layout changes need mobile and PC
mockups and approval.

## 9. Safety findings from the review (for the owner)
1. **Partial-rep cue encourages going further** (`tracker.ts:520`, and the original engine's copy in `lib/motion`).
   Proposed: neutral wording in baseline and reassessment modes; normal-session wording by the owner and physiotherapist.
   Proposed safety register entry H17.
2. **No physiotherapist movement limit exists.** Safety rules about "prescribed limits" (system D) cannot work until the
   physiotherapist can set them; until then the system shows "no limit set" and raises no limit warnings.
3. **One broad consent tick for videos** ("improveKynex"). Replay with video needs its own per-recording consent; video
   for product improvement must stay a separate, optional choice.
4. **The saved field `muscle` holds lifting and lowering times**: renamed in display ("lifting / lowering time") so it
   cannot be read as muscle activation.
