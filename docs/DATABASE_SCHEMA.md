# Database schema

Kept up to date with every schema change. Table definitions live in `lib/db/src/schema/`.

Every table: random `uuid` id (or, for a pure link between two rows, those two ids together as the key), `clinic_id` where the row belongs to a clinic, `created_at` / `updated_at`.
Status-like columns are plain text checked by the API (no Postgres enums), so adding a value needs no migration.

## Tables

### clinics (M1)
| Column | Type | Notes |
|---|---|---|
| id | uuid | primary key |
| name | text | unique. Phase 1 has one: "QI Spine" |
| created_at, updated_at | timestamptz | |

### users (M1)
Everyone who can sign in.
| Column | Type | Notes |
|---|---|---|
| id | uuid | primary key |
| clinic_id | uuid | → clinics.id |
| email | text | staff only; unique, stored lower-case. Empty for patients |
| mobile | text | patients only; unique; E.164 (+919876543210). Empty for staff |
| display_name | text | |
| role | text | `patient`, `clinician`, `admin` or `family` (checked by the API) |
| password_hash | text | staff only: `scrypt$salt$hash`; the password itself is never stored. Empty for patients |
| failed_sign_ins | integer | wrong passwords in a row; 5 locks the account |
| locked_until | timestamptz | set for 15 minutes after 5 wrong passwords |
| last_sign_in_at | timestamptz | |
| fresh_since | timestamptz | when created or last "reset to fresh" by an admin |
| created_at, updated_at | timestamptz | |

### invite_codes (clinic invites, 3 Dec 2026)

The 8-digit code a clinic sends a patient on WhatsApp or email. Signing in with it opens the account the physio set up.
Only a SHA-256 of the code is kept. One use, 7 days; a new code for the same patient sets `used_at` on the old one.
Columns: `id`, `clinic_id`, `patient_id` (users, cascade), `code_hash` (unique), `expires_at`, `used_at`, `created_by` (users), `created_at`.
`users.contact_email` holds the patient's optional email for invites (not a sign-in).

### family_links and family_cheers (Kin, migration 0013)

Patients add real people to Kin; no placeholder identities are created. `family_links`: `id`, `clinic_id`, `patient_id` (users, cascade), `name`,
`relation` (`spouse`, `son`, `daughter`, `mother`, `father`, `friend`, `other`; mother and father added in the 29 Dec 2026 upstream sync), `mobile` (E.164), `member_user_id` (the family member's own `users` account, linked on sign-in),
`access`, `requested`, `requested_at`, `perm_progress`, `perm_reports`, `perm_messages`, `allowed_at`, `joined_at`, `created_at`, `updated_at`.
Access and each sharing permission default off. A patient may add multiple people, but a mobile number can appear only once for that patient.
`family_cheers`: `id`, `clinic_id`, `link_id` (cascade), `patient_id` (cascade), `text` (one of three fixed cheers), `thanked_at`, `created_at`.
Family members sign in with their mobile number and one-time code. The server sends only data covered by the patient's current permissions.

### signup_said (sign-up conversation, 23 Dec 2026)

What the patient told Kynex in their own words while signing up. One row per thing known, unique on (`user_id`, `key`):
`id`, `clinic_id`, `user_id` (users, cascade), `key`, `kind`, `text`, `words`, `about`, `created_at`, `updated_at`.
- `kind = said`: goes with a question (`key` is the question id, such as `2.3`). The answer itself stays in
  `questionnaire_answers`; this row keeps how it reads in the patient's words (`text`, "6 years") and the words it came
  from (`words`). It is removed when the patient picks that answer by touch.
- `kind = extra`: something worth keeping that no question asks (`key` is one of `x.exercise`, `x.helped`, `x.test`,
  `x.side`, `x.eases`).
- `kind = unsure`: a word Kynex could not place, waiting for the patient's yes or no (`about` is the key a yes confirms).
Wiped with the rest of the journey when a test patient starts again (or an admin resets the patient).

> **The 12 sign-up questions (23 Dec 2026).** Their answers are rows of `questionnaire_answers` too, with `question_id` "s1" to "s12". For these rows `set_version` is the version of the 12 (`TWELVE_VERSION` in `artifacts/api-server/src/questionnaire/twelve.ts`), not of the question sheet, so each answer says which wording it was given against; `answered_at` is the date. Question 1 is a list of `{ place, spot, level }`; "tick all" questions are lists of the choices; the rest are one choice. A warning answer to question 2 or 3 adds a row to `safety_flags` (`urgent_call` with `stopped = 1` for the two that stop the sign-up, `alert` for the others). What the patient said aloud is in `signup_said`, as before; its `kind` "later" with key `later.notnow` records the day a Home question was put off.

### sign_in_codes (M1b)
One row per one-time code sent to a mobile number. Not tied to a clinic.
| Column | Type | Notes |
|---|---|---|
| id | uuid | primary key |
| mobile | text | E.164 number the code went to |
| code_hash | text | SHA-256 of the row id and the code; the code itself is never stored |
| wrong_tries | integer | wrong entries against this code; 5 locks the number for 15 minutes |
| expires_at | timestamptz | 5 minutes after it was sent |
| used_at | timestamptz | set once used, so it works only once |
| locked_until | timestamptz | set by the fifth wrong entry |
| created_at | timestamptz | used for the 30-second wait and the 5-an-hour limit |

### login_sessions (M1)
One row per signed-in device. Deleting a row signs that device out.
| Column | Type | Notes |
|---|---|---|
| id | uuid | primary key |
| clinic_id | uuid | → clinics.id |
| user_id | uuid | → users.id (deleted with the user) |
| token_hash | text | unique. SHA-256 of the cookie token, so a database leak can't be used to sign in |
| expires_at | timestamptz | 14 days after sign-in |
| last_seen_at | timestamptz | updated at most every 10 minutes |
| created_at | timestamptz | |

### exercises (M2)
The exercise library, shared by all clinics. Copied from the camera engine (`lib/motion`) every time the server starts:
new exercises are added and existing rows get the engine's latest wording; rows are never deleted.
| Column | Type | Notes |
|---|---|---|
| id | uuid | primary key |
| slug | text | unique. The camera engine's exercise id, e.g. `glute-bridge`; links the row to its camera rules |
| region | text | body area: neck, shoulder, elbow, spine, core, hip, knee, ankle, balance |
| position | text | standing, seated, supine, prone, quadruped |
| view | text | `front` or `side`: how the person faces the camera |
| kind | text | `reps`, `hold` or `timed-balance` |
| laterality | text | `bilateral`, `unilateral` or `alternating` |
| content | jsonb | name, summary, setup, steps, precautions (each in English and Hindi), tags, usual dose |
| calibration | text | `draft`, `lab-tested` or `clinician-reviewed` (camera thresholds) |
| video_status | text | `none`, `draft` or `approved` (videos arrive in M7) |
| created_at, updated_at | timestamptz | updated_at changes only when the wording or calibration changes |

### clinic_exercise_settings (M2)
A clinic's own choices about a library exercise. Key: (clinic_id, exercise_id).
| Column | Type | Notes |
|---|---|---|
| clinic_id | uuid | → clinics.id |
| exercise_id | uuid | → exercises.id (deleted with the exercise) |
| hidden | boolean | hidden exercises can't be added to new plans in this clinic |
| updated_by | uuid | → users.id, the admin who last changed it |
| created_at, updated_at | timestamptz | |

### care_teams (M3)
Which doctor looks after which patient (phase 1: one doctor per patient; set automatically for the demo accounts).
| Column | Type | Notes |
|---|---|---|
| patient_id | uuid | primary key, → users.id |
| clinician_id | uuid | → users.id |
| clinic_id | uuid | → clinics.id |
| created_at | timestamptz | |

### prescriptions (M3)
A patient's exercise plan; one per patient (unique patient_id). Every change is written to `activity`.
| Column | Type | Notes |
|---|---|---|
| id | uuid | primary key |
| clinic_id, patient_id | uuid | |
| updated_by | uuid | → users.id, who last changed it |
| start_date, end_date | date | clinic days (India time); end optional |
| note | text | shown to the patient |
| created_at, updated_at | timestamptz | |

### prescription_items (M3)
| Column | Type | Notes |
|---|---|---|
| id | uuid | primary key |
| prescription_id | uuid | → prescriptions.id (deleted with the plan) |
| exercise_id | uuid | → exercises.id |
| sort | integer | order in the session |
| sets, rest_seconds | integer | |
| reps / hold_seconds | integer | one of the two, by exercise kind |
| weekdays | integer[] | 0 = Sunday … 6 = Saturday |
| times_per_day | integer | 1-3 |
| side | text | `both`, `left`, `right` (one-side exercises only) |
| note | text | |

### sessions (M4)
One exercise session. `status`: in-progress, completed, stopped, red-flag (stopped at the check-in).
| Column | Type | Notes |
|---|---|---|
| id | uuid | primary key |
| clinic_id, patient_id | uuid | |
| day | text | clinic day it counts for |
| status | text | |
| check_in | jsonb | pain 0-10 and red-flag answers |
| pain_after | integer | |
| started_at, ended_at | timestamptz | |
| reviewed_by, reviewed_at, review_note | | the doctor's review (M5) |
| comment | text | the patient's overall comment on the session and the app (M5c) |

### session_exercises (M4)
The result of one exercise in a session: the dose asked for (copied from the plan), sets, full/partial reps, holds,
best range, form score, how it felt, every rep (`reps` jsonb: set, side, times, range, faults, score), holds, fault counts,
how much of the time the camera saw the patient, and whether a video was kept **on the patient's phone** (the video itself is never sent).
M5c adds the patient's feedback: `feedback_tags` (text[]: unclear, not-counted, not-seen, hurt, too-easy, too-hard) and `feedback_note` (text).
Only complete reps count toward `reps_full`; `reps_partial` are reps that weren't complete (announced to the patient as "do it again").
Phase 1.8 adds `capture` (jsonb, nullable): which motion engine counted (`original` / `experimental`, null in manual mode), the
engine version, the web app build, tracking losses (out of view over 1.5 s) and their seconds, and any camera error that made the
patient switch to tapping. Null for results saved before 6 Dec 2026; never filled in afterwards.

### motion_tracks (M4)
The movement of one exercise as joint positions only (19 joints, 10 per second, millimetres; no picture), used to replay it
as an animated figure for the doctor. Key: session_exercise_id.

### symptom_reports (M4)
From the check-in (with red flags), during a session, or from the home page. `acknowledged_by/at` when the doctor reads it.

### patient_notes (M5)
Doctor's notes about a patient (clinic only).

### activity (M3-M5b)
Every patient interaction and change, newest first: plan changes, sessions, check-ins, symptoms, reviews, notes, bookings,
waiting-list offers. Only ever added to. It is the audit trail and the admin's activity feed. `kind` e.g. `plan.changed`, `booking.cancelled`.

### visit_types (M5b)
Per clinic: code, name (English and Hindi), minutes, mode (`clinic`, `video`, `home`). Seeded: first assessment 45 min,
follow-up 30, video consult 20, home visit 60 (drafts).

### availability (M5b)
A doctor's weekly hours, minutes from midnight India time. Several rows on a day leave breaks. Seeded Mon-Sat 9-13 and 14-18.

### time_off (M5b)
Leave (with a doctor) or clinic holiday (no doctor), from/to dates and a reason.

### appointments (M5b)
| Column | Type | Notes |
|---|---|---|
| id | uuid | primary key |
| clinic_id, clinician_id, patient_id, visit_type_id | uuid | |
| centre_id | text | a visit booked at a QI Spine centre (id from centres/list.ts); clinician_id is then empty. Two active visits can never share a centre and a time: a unique index refuses the second |
| test | boolean | booked while the centre's times were made up; delete these rows before launch |
| starts_at, ends_at | timestamptz | |
| status | text | booked, confirmed, arrived, completed, no-show, cancelled |
| series_id | uuid | shared by a repeating series |
| meeting_link | text | video consults |
| note, cancel_reason | text | |
| created_by, cancelled_by | uuid | → users.id |
| created_at, updated_at | timestamptz | |

### waitlist (M5b)
A patient waiting for a slot between two dates (any time, morning or afternoon). When a visit is cancelled or moved, the
first matching entry is `offered` that time (held up to 12 hours); declined or expired offers move on to the next person.

### scan_reports, scan_report_files (24 Dec 2026)
A scan or test report the patient added (`type`: xray, mri, ct, blood or other) and its files in order: a photo of each
page, or a PDF (`mime` is worked out from the file itself; `content` holds the file). Only the patient can open or remove
it; the care team's view is not built yet. Removing a report, or starting again, deletes its files. The patient's
agreement is a row in `consents` (`purpose` = `scan_reports`). Limits: 10 MB a file, 20 pages a report, 20 reports, 60 MB in all.
The files sit in the database for the test build; a separate private file store is better before launch.

### Notifications (26 Dec 2026)

`push_devices`: one phone or browser allowed to receive notifications, tied to that device's sign-in (signing out deletes it).
`notification_settings`: a patient's choices; no row means care on, offers off, quiet 9 pm to 8 am, no reminder time. Also what Home needs to ask at the right time: `said_yes`, `not_now_count`, `asked_at`; and `hidden_offers`.
`notification_choices`: every on/off of care or offers with its date and wording; rows are only added.
`notifications`: the send queue and the list inside the app. The words are not stored, only what fills them in. See `docs/NOTIFICATIONS.md`.

## Migrations

Files are in `lib/db/migrations/`, made with `pnpm --filter @kynex/db generate --name <name>` after changing the
schema, and reviewed in the pull request. **The server applies any new migration when it starts** (each runs once,
in order, recorded in the `drizzle.__drizzle_migrations` table), so nothing is typed into the database by hand.

| # | Date | Module | File | What it does |
|---|---|---|---|---|
| 0000 | 21 Nov 2026 | M1 | `0000_m1_sign_in.sql` | Creates `clinics`, `users`, `login_sessions` |
| 0001 | 21 Nov 2026 | M2 | `0001_m2_exercise_library.sql` | Creates `exercises`, `clinic_exercise_settings`. Safe to re-run: skips anything already there |
| 0002 | 23 Nov 2026 | M3-M5b | `0002_m3_m5b_care_sessions_bookings.sql` | Creates plans, sessions and results, movement tracks, symptoms, notes, activity, visit types, hours, time off, appointments, waiting list. Safe to re-run |
| 0003 | 23 Nov 2026 | M5c | `0003_m5c_feedback.sql` | Adds patient feedback: `session_exercises.feedback_tags`, `feedback_note`, `sessions.comment`. Safe to re-run (`ADD COLUMN IF NOT EXISTS`) |
| 0004 | 2 Dec 2026 | Sprint 1 PR 1 | `0004_m1b_mobile_sign_in.sql` | Patients sign in by mobile code: `users.mobile` (unique), `users.email` and `users.password_hash` may be empty, creates `sign_in_codes`. Safe to re-run |
| 0009 | 3 Dec 2026 | Clinic invites | `0009_m3a_invite_codes.sql` | Creates `invite_codes` (8-digit clinic codes, hash only, one use, 7 days) and adds `users.contact_email`. Safe to re-run |
| 0010 | 6 Dec 2026 | Camera Phase 1.8 | `0010_session_exercise_capture.sql` | Adds `session_exercises.capture` (nullable jsonb; old rows stay null). Safe to re-run (`ADD COLUMN IF NOT EXISTS`) |
| 0011 | 8 Dec 2026 | Camera range level | `0011_camera_range_level.sql` | Adds the camera range-level field; retained from the integrated fork history |
| 0012 | 12 Dec 2026 | Cognitive care AI | `0012_ai_cognitive_care.sql` | Creates the AI conversations, memories, escalations and knowledge tables; safe to re-run |
| 0013 | 18 Dec 2026 | Kin (family access) | `0013_family_links.sql` | Creates dynamic family links and cheers. Role `family` uses the existing text column. Safe to re-run |
| 0014 | 24 Dec 2026 | Camera form events | `0014_form_events.sql` | Adds `session_exercises.form_events` (nullable jsonb). Safe to re-run |
| 0015 | 23 Dec 2026 | Sign-up conversation | `0015_m7a_signup_said.sql` | Creates `signup_said`. Safe to re-run. Upstream's `0012_m7a_signup_said.sql`, renumbered in the 29 Dec 2026 sync |
| 0016 | 24 Dec 2026 | Scan reports | `0016_m8a_scan_reports.sql` | Creates `scan_reports` and `scan_report_files`. Safe to re-run. Upstream's `0013` |
| 0017 | 26 Dec 2026 | M9a | `0017_m9a_centres.sql` | users: home_pin, journey (centre or app), centre_id. appointments: centre_id, test, clinician_id may be empty for a centre visit, no two visits at one centre and time. Safe to re-run. Upstream's `0015` |
| 0018 | 26 Dec 2026 | Shop and subscription | `0018_m9a_shop.sql` | Creates `shop_products`, `product_suggestions`, `basket_items`, `orders`, `order_items`, `subscription_plans`, `subscriptions`, `payments` (see `docs/SHOP.md`). Safe to re-run. Upstream's `0016` |
| 0019 | 26 Dec 2026 | Notifications | `0019_m9a_notifications.sql` | Creates `push_devices`, `notification_settings`, `notification_choices`, `notifications`. Safe to re-run. Upstream's `0017` |
| 0020 | 28 Dec 2026 | App updates | `0020_m9b_app_updates.sql` | Creates `app_updates` (when a version was first seen running, when announced) and `app_update_seen` (the newest one each patient read); adds `notification_settings.updates`. Safe to re-run. Upstream's `0018` |
| 0022 | 31 Dec 2026 | Mobility test | `0022_mobility_tests.sql` | Creates `mobility_tests` (camera mobility results, trial accounts only) and `mobility_permissions` (the physio's yes for the forward bend; no row = off). Safe to re-run. 0021 is on `feat/sprint-3-measurement` |
| 0023 | 31 Dec 2026 | Neck measurement (research) | `0023_cervical_rom.sql` | Adds nullable `mobility_tests.cervical` (jsonb; null = not measured). Written only from test accounts with the `cervicalRom` switch on. Safe to re-run |

Not imported from upstream (29 Dec 2026 sync): `0011_m6a_family.sql` (fixed-slot family; superseded by our `0013`) and
`0014_m9a_family_six.sql` (`family_links.decided_by`, used only by open testing, which this fork does not have).
Upstream's migrations were renumbered after ours and given journal times later than `0014_form_events`, because the
migrator only applies a file whose journal time is newer than the last one applied.

**Rule from M2 on:** write every migration so it can run on a database that already has its tables
(`CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, constraints added inside `DO $$ … EXCEPTION WHEN duplicate_object`).
Replit's Publish can copy the development schema to the production database before Kynex starts, which leaves the
tables there but not in Kynex's migration record; a plain `CREATE TABLE` then fails and stops the start-up steps.
Start-up steps (migrations, exercise library, test accounts) now run independently and each logs whether it worked;
the status page shows the library count.

## Cognitive care AI tables (migration 0012, consolidation 12 Dec 2026)

`0012_ai_cognitive_care.sql` (from `feat/cognitive-care-ai`, where it was numbered 0010; renumbered during the
consolidation into `dev/kynex-integrated` because `0010_session_exercise_capture` and `0011_camera_range_level` already
existed). Adds `ai_conversations`, `ai_messages`, `ai_memories`, `ai_escalations`, `knowledge_documents` and
`knowledge_chunks`, all `IF NOT EXISTS`. Used only when the server runs with `AI_CARE_ENABLED=1`; the feature is off by
default. Schema: `lib/db/src/schema/ai.ts`; design: `docs/AI_ARCHITECTURE.md`.

## Start-up data

Every start copies the camera engine's 25 exercises into `exercises` (see above).

When `DEMO_PASSWORD` (10+ characters) is set, the server makes sure the clinic "QI Spine" and 4 test accounts exist
(`admin@kynex.test`, `clinician1@kynex.test` = "Doctor One", `patient1@kynex.test`, `patient2@kynex.test`), all with that
password. From M3 the earlier extra test accounts (clinician2, patient3-5) are removed with all their data. Both patients
are assigned to Doctor One, the doctor gets default hours once, and the clinic gets its visit types once.
Changing the secret and restarting moves all test accounts to the new password.
"Reset to fresh" on a patient also deletes their plan, sessions, results, symptoms, notes, visits, waiting list and activity.
