# Recovery Intelligence: data schemas and API (proposal, 30 Dec 2026, for approval)

Extends the existing schema (`docs/DATABASE_SCHEMA.md`, `lib/db/src/schema/`) and API (`lib/api-spec` OpenAPI, Zod in
`lib/api-zod`, routes in `artifacts/api-server/src/routes/`). **Nothing is created until approved.** Every change is an
added column or table; no existing column changes meaning; sessions saved before the change stay readable and are never
rewritten (as in prescription integrity R8).

## 1. Principles
- **Measured on the phone; no video leaves the phone.** The server receives numbers (and the existing joint-position
  track). Video stays in the phone's own storage unless a future, separately approved consent says otherwise.
- **Missing is not zero.** Every measured number is stored as a `Measured` value (below). A report never prints 0 for
  something that was not measured.
- **Versioned facts.** Every value records the algorithm version that produced it; every limit records its version and
  who set it; every assessment records its protocol hash.
- **Add-only history.** Baselines, assessments, limits and consents are never edited or deleted through the app; a
  correction is a new version that points to the one it replaces.
- **One clock per exercise:** milliseconds from the exercise's measurement start (existing convention for reps and the
  joint track).

## 2. Common types
```ts
type Status = "measured" | "low-confidence" | "not-measured" | "not-applicable";
interface Measured {            // used for every measured number
  value: number | null;         // null whenever status is not "measured" or "low-confidence"
  unit: "deg" | "cm" | "s" | "deg/s" | "ratio";
  status: Status;
  reason?: string;              // why not measured / why low confidence (plain words)
  uncertainty?: number | null;  // half-width of the band, same unit; null = not known
  uncertaintySource?: "simulated" | "recorded-video" | "physical" | "clinical" | "within-session-spread";
}
interface Provenance {
  engine: string; engineVersion: string;     // e.g. "experimental", package version + git hash
  algorithm: string; algorithmVersion: number;  // e.g. "measurement-stream" v1, "episodes" v1, "assessment" v1
  appBuild: string; clockSource: "inference" | "capture";
  methodStatus: "engineering-estimate" | "validated-physical" | "validated-clinical";
}
```

## 3. Stored per exercise result (extends `session_exercises`)
| Field (new) | Type | Content |
|---|---|---|
| `provenance` | jsonb `Provenance` | as above |
| `episodes` | jsonb `MovementEpisode[]` | every movement (system A), counted or not |
| `timeline` | jsonb `TimelineEvent[]` | exact times of everything (below) |
| `safety_events` | jsonb `SafetyEvent[]` | system D output |
| `quality` | jsonb `QualityLabel[]` | system C output (labels, not verdicts) |
| `limit_version_id` | uuid null | the movement limits in force (null = none set) |
| `pain` | jsonb `{ before: number \| null; after: number \| null; during: { t: number; level: number }[] }` | per-exercise pain (0-10) where asked; the session check-in stays where it is |
| `assessment_id` | uuid null | set when this exercise was run as a baseline or weekly reassessment |

```ts
interface MovementEpisode {
  id: string;                    // stable within the result
  side: "left" | "right" | null;
  startMs: number; peakMs: number; endMs: number;
  start: Measured; peak: Measured; min: Measured; max: Measured; activeRange: Measured;
  durationMs: number;
  reachedCountingTarget: boolean;  // "no" is a fact, not a judgement
  repIndex: number | null;         // the counted or partial rep it became, if any
  phases: { outMs: number; peakMs: number; returnMs: number } | null;
  velocity: { out: Measured; return: Measured };
  identity: "confirmed" | "doubt" | "lost";   // doubt or lost => no measured values (status not-measured)
  visibility: "full" | "partial" | "hidden";  // of the measuring joints
  exclusion?: string;              // why it is excluded from summaries (e.g. identity doubt)
}
type TimelineKind = "exercise-start" | "setup" | "placement" | "calibration" | "ready" | "rep-start" | "phase-out"
  | "phase-peak" | "phase-return" | "rep-end" | "rest" | "transition" | "interruption-start" | "interruption-end"
  | "identity-doubt" | "reacquired" | "safety-event" | "pain-report" | "exercise-end";
interface TimelineEvent { t: number; kind: TimelineKind; ref?: string; detail?: string }
interface SafetyEvent {
  t: number; kind: "beyond-prescribed-limit" | "pain-increase" | "red-flag" | "stopped-by-patient" | "camera-lost-during-movement";
  side: "left" | "right" | null; value: Measured | null;
  limitVersionId: string | null; limit: number | null;
  beyondWithUncertainty: boolean | null;  // true only if value minus its uncertainty is still beyond the limit
  shownLive: boolean;                     // whether an immediate warning was shown
}
interface QualityLabel { repIndex: number | null; kind: "trunk-lean" | "knees-in" | "feet-moved" | "compensation" | "unsteady" | "inconsistent";
  measure: Measured | null; checked: "fault" | "ok" | "not-assessed" }
```

## 4. Measurement series (new table `measurement_series`, one row per exercise result)
Per-frame values of the exercise metric (system A), for graphs and frame-by-frame review.
| Column | Type | Notes |
|---|---|---|
| session_exercise_id | uuid PK | → session_exercises.id |
| channels | jsonb | `[{ name: "knee-flexion", side: "left", unit: "deg" }, ...]` |
| frames | integer | |
| data | bytea | per frame: uint32 t (ms), then per channel int16 value x10 (0.1 unit; -32768 = not measured), uint8 confidence (0-255), uint8 flags (bit 0 identity doubt, 1 occluded, 2 interpolated-never-set, 3 low visibility) |
| provenance | jsonb | algorithm version |
Size: 30 frames/s x 60 s x (4 + 2 channels x 4 bytes) = about 22 KB per minute per exercise. Bit 2 must always be 0:
nothing is interpolated.

## 5. Landmark track (existing `motion_tracks`)
Kept as is (19 joints, int16 mm, 10 per second, no picture). For consented sessions only, the rate may rise to the
measured rate for frame-by-frame skeleton review (about 3x the size). No face landmarks are stored (existing rule).

## 6. Movement limits (new table `movement_limits`, add-only)
The physiotherapist's working range and safety limit per prescribed exercise. Observed capability is never written here.
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| prescription_item_id | uuid | → prescription_items.id |
| version | integer | 1, 2, ... per item |
| supersedes | uuid null | previous version |
| metric, unit, side | text | the exercise metric it applies to; side `both`/`left`/`right` |
| working_min, working_max | numeric null | prescribed working range (null = not set) |
| safety_max | numeric null | do-not-exceed limit for live warnings (null = none) |
| set_by | uuid | → users.id (physiotherapist role required) |
| set_at | timestamptz | |
| rationale | text | the physiotherapist's note |
Database rule: no UPDATE or DELETE (trigger); the app never raises a limit by itself.

## 7. Assessments (new table `assessment_records`, add-only, hash-chained)
Stores the `assessment/record.ts` record (schema `kynex.assessment/1`).
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| patient_id, exercise_id | uuid | |
| kind | text | `baseline` / `weekly` |
| week | integer | 0 for the baseline |
| protocol_id, protocol_hash | text | |
| engine_version, algorithm_version | text, integer | |
| limit_version_id | uuid null | limits in force at the time |
| content | jsonb | calibration summary, per-side summaries (Measured values), pain before/after |
| previous_hash, hash | text | chain; server re-verifies on write and on read |
| created_at | timestamptz | |
Database rule: no UPDATE or DELETE. A baseline taken in error is superseded by a new baseline record with a reason; the
first one stays in the history.

## 8. Consents (new table `consents`, add-only)
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| patient_id | uuid | |
| scope | text | `replay-on-phone` (keep exercise video on this phone for my own replay), `physio-review-on-phone` (show my physiotherapist during a visit), `product-improvement` (existing "improveKynex" meaning; separate and optional) |
| wording_version | text | the exact text shown |
| granted | boolean | true = given, false = withdrawn |
| at | timestamptz | |
The latest row per scope wins. Withdrawing `replay-on-phone` deletes the phone's stored videos for that patient.

## 9. Report model (assembled, not stored)
`GET .../report` returns one document built from the stored rows: exercise, provenance, timeline, reps and episodes,
series reference, quality labels, safety events, pain, limits in force, baseline and the latest assessments, comparison
verdicts and trends (computed by the shared `lib/motion-experimental` code, so phone, server and PDF agree), adherence in
its own section. The PDF is rendered from the same document.

## 10. API (additions; OpenAPI first, Zod-validated, existing auth)
| Method and path | Who | Purpose |
|---|---|---|
| `POST /sessions/{id}/exercises` (existing) | patient | also accepts `provenance`, `episodes`, `timeline`, `safety_events`, `quality`, `pain`, `series` (size-limited, validated: lengths must match, as the track check does today) |
| `GET /session-exercises/{id}/report` | patient (own), physiotherapist (care team), admin | report document |
| `GET /session-exercises/{id}/series` | same | binary series |
| `GET /session-exercises/{id}/report.pdf` | same | PDF |
| `GET /session-exercises/{id}/track` (existing) | same | joint track |
| `POST /assessments` | patient (from the app) | add a baseline or weekly record; server verifies hash and chain, refuses edits |
| `GET /patients/{id}/assessments?exercise=` | patient (own), physiotherapist | history with verification result |
| `GET /patients/{id}/exercises/{exerciseId}/progress` | same | comparisons with original, previous, history; trend verdicts |
| `GET/POST /prescription-items/{id}/limits` | physiotherapist (POST), patient read-only | versioned limits |
| `GET/POST /consents` | patient | current consents; add a grant or withdrawal |
Access: `requireRole` and `visibleSession` as today. Family (Kin) members see no measurement detail. Every read of a
report or series is written to `activity`.

## 11. Retention (proposal; legal review needed)
| Data | Where | Kept |
|---|---|---|
| Exercise video | patient's phone only | until the patient deletes it, withdraws consent, or 30 days (proposed default), whichever first |
| Measurement series, episodes, timeline | server | as long as the clinical record (clinic policy) |
| Landmark track | server | same; higher-rate track only with consent |
| Assessments, limits, consents | server, add-only | permanently with the clinical record |
| Research exports | not created | only with `product-improvement` consent and a separate approval |
