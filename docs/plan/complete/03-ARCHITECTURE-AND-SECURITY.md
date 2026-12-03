# Kynex architecture & security (v1)

*Kynex by QI Spine · 1 Dec 2026 · For go-live Mon 4 Jan 2027. Built to grow from the first centre to 1M+ users without a rewrite.*

## 1. Summary

| Decision | Choice | Why |
|---|---|---|
| Apps | **One code base** (React + TypeScript web app), wrapped as native Android and iPhone/iPad apps with Capacitor. Responsive layouts: phone and desktop/tablet. | One team, one code base, every platform by January. Our camera engine and screens are reused. |
| Camera AI | **On the phone** (MediaPipe pose model + the Kynex motion engine). | Instant feedback, works on weak internet, private by design. |
| Cloud | **AWS Mumbai (ap-south-1)**, with a second zone for failover. | Indian data residency (DPDP), mature health-grade services, scales to millions. |
| Servers | Stateless API containers (**ECS Fargate**) behind a load balancer, firewall (**AWS WAF**) and CDN (**CloudFront**). | Add capacity automatically when users grow. |
| Database | **Amazon Aurora PostgreSQL** (multi-zone) with row-level security, plus **ElastiCache (Redis)** for real-time and queues. | Proven, relational health data; strong access control. |
| Video files | **S3** (encrypted, private), uploaded directly from the phone with short-lived links; auto-delete after the retention period. | Cheap, unlimited, secure. |
| Video calls | A ready-made video service (**100ms**, India data region) embedded in the app. | Months of work saved; built for 4G India. |
| Chat & live | WebSockets on our API (Redis pub/sub), push via FCM/APNs. | Messages in under 2 s. |
| Messaging | **WhatsApp** via QI Spine's existing number; SMS via a DLT-registered gateway. | Already in place at QI Spine. |
| Automations | QI Spine's VPS runs automations; it talks to Kynex only through a secure API with limited keys and **stores no patient health data**. | Keeps all health data in one protected place. |
| Code & releases | GitHub (master copy) → automatic tests and security scans → staging → production. Replit only as a test area. | Every change is checked and traceable. |

## 2. The big picture

```
 Patient app (Android · iPhone · iPad · web)          Clinic platform (desktop · tablet · phone)
 ── camera + pose AI + voice coach run on the phone ──
             │  HTTPS / WSS (TLS 1.3, hybrid post-quantum key exchange where supported)
             ▼
   CloudFront CDN + AWS WAF (firewall, bot & rate limits) + AWS Shield (DDoS)
             ▼
   Load balancer ──► API containers (ECS Fargate, auto-scaling, 2+ zones)
                        │            │               │               │
                        ▼            ▼               ▼               ▼
                 Aurora Postgres   Redis         S3 (videos,     SQS queues + workers
                 (multi-zone,      (realtime,    reports, AI     (alert escalation timers,
                  encrypted)        presence)     goal images)    reminders, video processing)
                        │
       ───────── external services (server-side only, keys in AWS Secrets Manager) ─────────
       100ms video · WhatsApp (QI Spine number) · SMS gateway (DLT) · FCM/APNs push ·
       AI services (translation, voice, Life Goal images) · later: QI Spine software API
```

## 3. Apps

- **One code base:** React + TypeScript + Vite. The `@kynex/motion` engine (pose → reps, holds, form faults, pain signs) and `@kynex/core` (data schemas) are shared packages. They are the same code in the app, the clinic platform and the server.
- **Native shells:** Capacitor makes the Android (Play Store) and iOS/iPadOS (App Store) apps. Native plugins handle camera, microphone, push notifications, secure storage (Keychain/Keystore), biometrics, tilt sensor, background upload and haptics.
- **Responsive:** every screen has a phone layout (bottom tabs) and a desktop/tablet layout (side nav, multi-column), switched by container width. Arabic flips the layout right-to-left.
- **Offline-tolerant:**
  - a session runs fully on the phone;
  - results and the compressed video queue up and upload when the connection returns;
  - the plan is cached for 7 days.
- **Camera pipeline:**
  1. Camera frames go to the pose model (on device, GPU where available).
  2. One-Euro smoothing.
  3. Exercise state machine: reps, holds and form rules from the exercise sheet.
  4. Coach: voice, giant cues and praise.
  5. Pain-sign detector: hand-to-area dwell, sudden stop, range drop, tremor, "It hurts" button and voice keyword.
  6. The pain alert flow.
- **Session video:** recorded on device, compressed (H.264/HEVC, 720p, about 1–2 MB per minute), encrypted in transit, uploaded to S3 by direct pre-signed upload, and resumable.

## 4. Backend services (inside one API code base, split later if needed)

| Module | Does |
|---|---|
| Auth | Patient: mobile OTP (rate-limited, 5 tries, lock-out). Staff: email + password + TOTP second step. Short-lived access tokens (15 min) + rotating refresh tokens; device binding; sign-out everywhere. |
| Consent | Records each consent (terms, AI training) with version, time, device; withdrawal any time; feeds every data use check. |
| Patients & plans | Evaluation answers, scores, plans, exercises, levels. |
| Sessions | Session results, rep timeline, faults, pain signs, video references. |
| Care | Chat (WebSockets), video visit booking and tokens (100ms), notes. |
| Alerts | Pain and red-flag alerts. Escalation: centre physio first, then the central team after 60 s, then an in-app video call, then a phone call. Every step is timed and logged. |
| Kin | Invites, OTP, patient approval, permissions, live-watch sessions, cheers and video messages. |
| Rewards | Streaks, badges, Form Mastery, personal bests, pain-free days, chapters, Life Goal stages, certificate. |
| Content | Exercise library and text from the master sheet (versioned), 8 languages, voice files, videos. |
| Notifications | Push, WhatsApp, SMS, in the patient's language and quiet hours. |
| Audit | Append-only log of every read/write of patient data by staff; exported to tamper-proof storage (S3 Object Lock). |

## 5. Data model (main tables)

`users` (patient / kin / staff, roles) · `centres` · `staff_centres` · `consents` · `patients` · `evaluations` (answers + scores) · `red_flags` · `plans` · `plan_items` · `exercises` (from the sheet, versioned) · `sessions` · `session_reps` · `form_events` · `pain_events` · `videos` · `alerts` · `alert_steps` · `chats` · `messages` · `visits` · `kin_links` (status: invited → code verified → approved / revoked) · `kin_permissions` · `rewards` · `life_goals` · `outcomes` (scores over time) · `audit_log`.

**Access rules** are enforced in the database with row-level security, not only in the app code:
- a patient sees only their own rows;
- kin see only what the patient allowed;
- a physio sees patients of their centres plus those assigned to the central team;
- every staff read is audited.

## 6. Security

**Standard we build to:** OWASP ASVS Level 2 (web/API) and OWASP MASVS L2 (mobile), with an external penetration test before go-live (28–31 Dec). No system can honestly promise "unhackable". This is how health and banking apps are built and checked.

| Layer | Controls |
|---|---|
| In transit | TLS 1.3 only, with HSTS. Hybrid post-quantum key exchange (X25519 + ML-KEM-768) wherever the platform supports it (iOS 26+ does by default, plus modern browsers and AWS endpoints that offer it). Classic TLS 1.3 otherwise. Certificate pinning in the native apps. |
| At rest | AES-256 everywhere (Aurora, S3, backups, Redis). Keys in AWS KMS with rotation. Extra field-level encryption for the most sensitive fields (phone numbers, free-text medical notes). |
| Post-quantum readiness | "Crypto-agility": algorithms are configuration, not code. Stored data uses AES-256, which stays strong against quantum attacks. Long-lived signatures move to ML-DSA when platforms support it. *(The November 2026 rumours of AI breaking RSA are unverified. The reported research targets lattice schemes in theory and needs an impractical quantum computer. Hybrid key exchange means an attacker would have to break both methods.)* |
| Identity | OTP rate limits, lock-out, device binding, biometrics to reopen the app, short tokens, staff second step (TOTP), least-privilege roles, automatic session timeout. |
| App hardening | Secure storage for tokens, no health data in logs, screenshot blocking on sensitive screens, root/jailbreak detection (warning), code obfuscation for native builds. |
| API | Input validation with shared schemas (zod), parameterised queries only, strict CORS, rate limits per user/IP, WAF rules (OWASP top 10, bots), request size limits, idempotency keys. |
| Files | Videos in private buckets; short-lived signed links (5 min); virus scan on uploads; auto-delete after the retention period (at least 90 days, final number to be agreed). |
| Supply chain | Locked dependencies; automatic dependency, code (SAST) and secret scanning on every change; signed builds; separate AWS accounts for test and production. |
| Monitoring | Central logs (no health data), alarms on errors and suspicious access, AWS GuardDuty, a weekly access review, and an incident plan with a breach-notification process (DPDP). |
| Backups | Point-in-time recovery (35 days), daily snapshots copied to a second region, a restore test every month. |

## 7. Privacy & DPDP (India)

- **Consent:**
  - two separate tick boxes at sign-up: Terms and conditions (required), and AI training consent (optional, can be withdrawn any time);
  - every consent is recorded with its version;
  - recording of sessions for the physio is covered in the terms.
- **Data stays in India** (AWS Mumbai). External services are configured for India regions where offered.
- **Patient rights in the app:** see and download my data, correct it, delete my account, withdraw AI consent, remove Kin.
- **Children:** under 18, a parent or guardian completes the questionnaire and consents, as the DPDP Act requires.
- **AI training:** uses only data from patients who ticked AI training consent, after removing identifying details (faces blurred or skeleton-only).
- **Retention:** session videos are kept at least 90 days (final period to be agreed); clinical records follow QI Spine's medical records policy.
- **Legal text:** placeholders drafted by us; QI Spine Legal finalises them by 23 Dec.

## 8. Scale (1M+ users)

- **Camera AI runs on phones**, so it doesn't load the servers. Each session uploads about 10–15 KB of results plus a compressed video.
- **API:** stateless containers that auto-scale on CPU and request count; about 1 container per 1,500 concurrent users. Read-heavy screens are cached in Redis and CloudFront.
- **Database:**
  - Aurora with read replicas;
  - sessions, messages and audit tables partitioned by month;
  - indexes on `(patient_id, created_at)`;
  - can scale to a sharded setup per region later (e.g. a Middle East region for Arabic markets).
- **Videos:** S3 has no practical size limit. Lifecycle rules move older videos to cheaper storage, then delete them.
- **Queues** absorb spikes: reminders at 7am, alert timers.
- **Load test** before go-live: 10,000 simulated concurrent users and 1,000 sessions per minute.
- **Global later:** the same stack in another AWS region per country, so data stays in-country (EU, US and Gulf rules differ).

## 9. Environments & releases

| Env | Purpose |
|---|---|
| Replit | Quick prototypes and the Project Head's experiments only (no real patient data) |
| Dev / Test (AWS) | Every merged change, with test data |
| Staging (AWS) | A copy of production with fake data; testers use it every Wednesday and Saturday |
| Production (AWS Mumbai) | Real patients; releases approved by the Project Head |

Release pipeline: GitHub → automatic tests (unit, motion engine, API) → security scans → build web + Android + iOS → staging → test day → production. Store builds go to Google Play internal testing and Apple TestFlight first.

## 10. Accounts to create this week (QI Spine IT)

1. **AWS** (company owned) with separate production and test accounts.
2. **D-U-N-S number**, then **Google Play** and **Apple** developer accounts as an organisation.
3. **100ms** (or chosen video service) account.
4. **SMS gateway** with DLT sender ID and templates.
5. **WhatsApp:** access to QI Spine's existing number's API (BSP) for message templates.
6. **Penetration test vendor** for 28–31 Dec.
7. A domain for the app (e.g. app.kynex…) and the invite short links.
