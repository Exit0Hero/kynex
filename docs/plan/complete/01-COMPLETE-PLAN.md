# Kynex by QI Spine: the complete plan (v1)

*1 Dec 2026 · Project Head: owner and single point of contact · Go-live **Mon 4 Jan 2027** · For approval before any building starts.*

**The documents in this plan:**

| # | Document | What's in it |
|---|---|---|
| 1 | **This plan** | Scope, journeys, every feature with its "done when", operations, timeline, risks, decisions |
| 2 | [Questionnaire](02-QUESTIONNAIRE.md) | The interactive evaluation questionnaire (our own), red-flag rules, scores |
| 3 | [Architecture & security](03-ARCHITECTURE-AND-SECURITY.md) | Apps, cloud, data, security, DPDP, scale |
| 4 | Screens & design (PDF) | Colour scheme, type, texture, finish, layout rules, and 44 screens in phone and desktop/tablet layouts |
| 5 | Exercise sheet (Excel) | 60 exercises plus every label, voice line, wrong-form scenario, patient question and translation column |
| 6 | Video & voice prompts (Word) | The prompts for all 60 demo videos, wrong-form clips, voice lines, Life Goal scenes and the Recovery Body brief |
| 7 | Gantt report v3.1 (PDF) | Day-by-day sprint plan to 4 January |

---

## 1. What we're building

**Kynex is QI Spine's digital rehab programme.** It does what Hinge Health does, in QI Spine's way: non-surgical, physio-led spine and joint care. It adds a camera coach that watches every rep, and family support. It has the premium calm of Oura and the simplicity of Hinge Health, in QI Spine's colours.

**At launch (Mon 4 Jan 2027):**

| Surface | Platforms | Layouts |
|---|---|---|
| **Patient app** | Android, iPhone, iPad/tablet, web | Phone + desktop/tablet; light + dark |
| **Clinic platform** (physio, centre manager) | Web (desktop/tablet) + the same app on phones | Desktop/tablet + phone |

**After launch (Phase 2, planning from 18 Jan):**
- the admin dashboard for management;
- payments and pricing;
- the QI Spine software integration (patient history, Doctor QI, Digital Spine Analysis);
- QI Spine's own questionnaire and 15 years of data for the AI plans.

**Every surface we build has both a desktop and an app layout. This is the default rule.**

## 2. People and roles

| Role | Uses | Can |
|---|---|---|
| Patient (centre) | Patient app | Questionnaire, plan, sessions, chat, video visits, rewards, add Kin |
| Patient (direct) | Patient app | Self-assessment, starter plan, trial, review call, then a plan |
| Kin (family) | Patient app, viewer mode | See what the patient allowed, cheer, send video messages, watch live, set Kin challenges |
| Centre physio | Clinic platform | Invite, review questionnaires, assign plans, review sessions, chat, video, answer alerts |
| Central Kynex physio team | Clinic platform | Direct patients' plans and reviews; take alerts and chats after 60 s; cover 8am–8pm |
| Centre manager | Clinic platform | Their centre's patients, staff and schedule |
| Kynex admin | (Phase 2) | All centres, content, pricing, reports |

## 3. The journeys

### 3.1 Centre patient
1. The physio sends an invite by WhatsApp (QI Spine's number) or SMS.
2. The patient taps the link, which opens the app or store, then picks a language.
3. They sign in with mobile number and OTP.
4. They give consent with **two separate tick boxes**: Terms and conditions (required) and AI training consent (optional).
5. The **interactive questionnaire**, about 5 minutes (see doc 2). Red flags stop it and alert the clinic.
6. The physio sees the **evaluation summary and a suggested plan** and approves or edits it (target: under 2 minutes).
7. The patient gets "Your plan is ready", sets up the camera space, and does sessions with the camera coach.
8. After every session: a check-in (how it felt, pain now), the summary and rewards. The physio sees it, and reviews the video when needed.
9. Every 2–4 weeks: outcome check-ins (pain, function, surgery intent, mood, personal activities). Review video visits are included in the plan.
10. At the end: the recovery certificate and the Life Goal reached.

### 3.2 Direct patient (no centre visit)
1. Downloads the app and signs in.
2. Consent, then the same questionnaire as a self-assessment.
3. A starter plan from the **temporary rules** (QI Spine data later), **checked by the central physio team**.
4. **Trial period:** the patient exercises with the camera coach.
5. Before the trial ends, a **review call or video visit**. The physio explains progress and issues, checks for other mobility or diagnosis needs, and suggests a plan or a centre visit.
6. Moves to a paid plan (payments come in Phase 2; until then the team handles it manually).

### 3.3 Pain during a session
1. The camera notices pain signs: a hand to the sore area and held there, a sudden stop mid-rep, a big drop in range, shaking. Or the patient taps "It hurts" or says "pain".
2. The session pauses. The screen edge glows orange, and Kynex asks: **"Looks like that hurt. Do you want me to alert your clinic?"**
3. If yes, the **centre physio** gets the alert, full-screen on their phone and as a pop-up on desktop, with a 60-second countdown.
4. If nobody answers in **60 s**, it goes to the **central team**.
5. Contact is an **in-app video call**. If that doesn't connect, a **normal phone call**.
6. **Outside 8am–8pm:** "Please stop the exercise and rest. If the pain is severe, call the emergency helpline 112, an ambulance on 108, or go to the nearest hospital." The team calls at 8am.
7. Every step is timed and logged. Target: alert reaches a physio in under 10 s, answered within 60 s.

### 3.4 Kynex Kin
1. The patient adds a family member: name, mobile, relation.
2. The kin gets a code by SMS or WhatsApp and enters it.
3. **The patient gives the final approval** ("Allow Meera to see your progress?"). Nothing is shared before this, even if the invite was sent by mistake.
4. The patient chooses what Kin can see: progress and streaks, session summaries, live watching (asked each session), and pain scores (off by default).
5. Kin can cheer (emojis appear during the session), send video messages, set **Kin challenges** ("3 sessions this week and I'll cook your favourite dinner"), and watch live when allowed.
6. The patient can remove a kin member instantly.

## 4. Features and when each one is "done"

### Patient app
| Feature | Done when |
|---|---|
| Invite link, OTP sign-in, language (8) | A 60+ tester signs in without help |
| Consent (2 tick boxes, versioned) | Both stored with time and version; AI consent can be withdrawn in Settings |
| Interactive questionnaire (doc 2) | Finished in under 5 min without help; red flags alert the clinic |
| Today screen | One tap from opening the app to starting the session |
| Session plan, equipment, camera on/off, Kin live on/off | Shown before every session |
| Camera setup: tilt check, placement box per exercise, volume check | 9 out of 10 testers get the green tick in under 1 min |
| Live session: voice first, giant rep number, green/orange screen edge, praise for good form, corrections, tap to count | A full session runs on a low-end Android phone and can be followed from 2 m without reading |
| Pain detection and alert flow (3.3) | Scripted test: alert reaches a physio in under 10 s; escalates at 60 s |
| Check-in and summary | Pain before/after, difficulty, Form Mastery, personal best |
| Progress: chapters, pain trend, pain-free days, function score | Matches the stored scores |
| Recovery Body (5 stages per area) | Changes stage from pain scores |
| Life Goal: AI scene with 5 stages behind a door | Scene made from the patient's words; opens with progress |
| Achievements, streaks (weekly), badges, Form Mastery, Kin challenges, recovery certificate | Each triggers correctly in a scripted test |
| Care: chat, video visits, booking (included visits) | Messages arrive in under 2 s; a 15-min call holds on 4G |
| Kynex Kin (3.4) | The patient can approve and revoke; Kin sees only what's allowed |
| Learn library, exercise info sheet | Content from the master sheet in 8 languages |
| Settings: language, theme (light/dark/auto), reminders, consent, videos, Kin, delete account, download data | Required by Apple and DPDP; all work |
| Reminders: push + WhatsApp | Arrive on time in the patient's language |
| Direct-patient starter plan, trial and review call | The central team approves before day 1 |

### Clinic platform
| Feature | Done when |
|---|---|
| Staff sign-in (email + second step), roles | Each role sees only what it should; every access is logged |
| Needs-attention home | A physio finds who needs them in under 10 s |
| Invite patient (WhatsApp/SMS) | The patient receives the link in under 1 min |
| Evaluation summary + suggested plan + approve | A plan approved in under 2 min |
| Plan builder (60-exercise library, templates) | Edit sets, reps, holds and notes; sent instantly |
| Session review: video replay, skeleton, rep timeline, notes | Jump to any rep; notes reach the patient's chat |
| Pain alert with 60-s escalation, video call → phone call | Works on phone (full-screen) and desktop |
| Chats inbox, quick replies | Unanswered chats are visible to the central team |
| Schedule, on-duty switch, rota view | Alerts and chats go only to on-duty staff |
| Patient progress and outcomes | Every chart also has a table view |

## 5. Clinical content

- **Questionnaire:** our own, interactive (doc 2), until QI Spine's arrives. The clinical team approves the red-flag list by 9 Dec.
- **Outcome measures:**
  - pain 0–10;
  - Kynex Function Check 0–20;
  - personal activities (PSFS-style);
  - **surgery intent** (QI Spine's key proof);
  - PHQ-2 / GAD-2 mood;
  - work impact;
  - confidence;
  - "would you recommend".

  These are informed by what Hinge Health tracks.
- **Exercise library:** 60 exercises (16 lower back, 6 upper back, 8 neck, 10 hip and pelvis, 10 knee, 8 shoulder, 1 balance, 1 breathing). 24 already work in our camera engine; 36 need their rules added. Physios sign off in batches: 20 by 9 Dec, 40 by 16 Dec, 60 by 18 Dec.
- **Plans:** temporary rules map condition + pain level + function score to a starter set of exercises and a level. The doctor always approves. QI Spine data replaces the rules later.
- **Videos & voice:** made by the Project Head's AI pipeline from doc 6; each checked by a physio.
- **Education:** AI-drafted articles per condition ("Why is my back hurting?", "What happens if I do the wrong form?"), physio-checked.

## 6. Rewards (healthy, not addictive in a bad way)

| Reward | How it works |
|---|---|
| Weekly goal & streak | Sessions per week (3 recommended). Streak counts weeks; planned rest days never break it. |
| Recovery chapters | QI Spine's 8-week journey: Calm the pain → Move freely → Get strong → Stay strong. Each chapter unlocks new exercises and a scene. |
| Pain-free days | A counter that only goes up. |
| Form Mastery | Bronze → silver → gold per exercise, from the camera's form-quality score. |
| Personal bests | "Your forward bend is 12° deeper than week 1", with a before/after skeleton. |
| Recovery Body | The body glows red where it hurts and turns radiant gold as pain improves. |
| Life Goal | The AI scene of the patient's own goal opens like a door in 5 stages (sessions + pain + physio confirmation). |
| Badges | First session, streaks, 100/500/1000 reps, first gold, pain-free days, Kin challenge won. |
| Kin cheers & challenges | Family reactions during sessions; family-set weekly challenges. |
| Recovery certificate | A shareable certificate with real results, which also brings referrals. |

## 7. Care operations

- **Hours:** 8am–8pm, 7 days. The rota is named by QI Spine; the on-duty switch in the clinic platform routes alerts and chats.
- **Response targets:**
  - pain alert answered within 60 s, then escalated;
  - chat replies within minutes during hours;
  - questionnaire "Hold" reviews within 2 hours;
  - direct-patient starter plans approved the same day.
- **Outside hours:** the emergency message (112 / 108 / nearest hospital); the team calls at 8am.
- **Alert drill** before the pilot (21–30 Dec).

## 8. Languages

English, Hindi, Marathi, Kannada, Telugu, Tamil, Malayalam and Arabic (right-to-left).
- AI translation of all app text, exercise lines and voice lines: 14–24 Dec.
- A native-speaker review per language: 21–27 Dec, medical wording first.
- English is the master. Everything comes from the exercise sheet, so text and voice always match.

## 9. Design (doc 4)

- **Colours:** QI Spine orange #FF7800 (buttons with dark text, for readability), navy #003F63 (premium cards, rings, staff buttons), warm cream #ECEADF background with a fine paper grain, soft peach and sky panels.
- **Type:** Plus Jakarta Sans.
- **Shape:** pill buttons and 22 px cards.
- **Finish:** soft glows, thin rings, light big numbers, frosted glass over the camera, and dark mode at night.
- **Rules:** one main action per screen; tap, don't type; voice first in sessions; plain warm words; praise as well as correction.

## 10. Timeline (doc 7, Gantt v3.1)

| When | Sprint | What |
|---|---|---|
| 1–5 Dec | 0 · Set-up & design | This plan approved; accounts started; design system; mockups; questionnaire; first exercises |
| **Sat 5 Dec** | **Test day 1** | Current camera build + design + questionnaire flow |
| 7–12 Dec | 1 · Foundations | AWS Mumbai, sign-in, roles, consent, invite, questionnaire, clinic patient list, 8-language system. **Demo 1: Sat 12 Dec** |
| 14–19 Dec | 2 · Exercise loop | Plan assignment, camera session with new placement, check-in, progress, video upload, store builds start. **Demo 2: Sat 19 Dec** |
| 21–27 Dec | 3 · Care, safety, family, rewards | Chat, video, pain alerts, Kin, every reward, languages reviewed. **Demo 3: Sat 26 Dec: every feature complete** |
| **Mon 28 Dec** | **Feature freeze + store submission** | Every feature in the store build |
| 28 Dec – 2 Jan | 4 · Review & pilot | Store review, penetration test, fixes only, pilot at 1–2 centres. **Go / no-go: Sat 2 Jan** |
| **Mon 4 Jan** | **Go-live** | All QI Spine centres + direct sign-up |
| 4–29 Jan | Hypercare | Fast fixes, daily report to management; first update by 15 Jan |

Testing every **Wednesday and Saturday**. A WhatsApp update to management after every significant change.

## 11. Risks (top 5)

| Risk | Plan |
|---|---|
| Five weeks for everything | Fixed scope, one-week sprints, two test days a week, strict freeze on 28 Dec |
| Store review over Christmas | Internal store builds from 14 Dec; submit 28 Dec; ask Apple for expedited review; the web app link works on 4 Jan regardless |
| Accounts slow to open (D-U-N-S, stores, WhatsApp templates, SMS DLT) | All requested this week; push notifications cover reminders until WhatsApp templates are approved |
| Clinical sign-off capacity | Named physios, 1–2 h/day, batches of 20 exercises |
| Pain-detection false alarms | The patient always confirms before the clinic is alerted; tuned in the pilot |

## 12. Decisions needed from management this week

1. Approve this plan, the screens and the colour scheme.
2. Open the accounts: AWS (Mumbai), D-U-N-S → Google Play and Apple (organisation), video service, SMS DLT, WhatsApp templates on QI Spine's number.
3. Book the penetration test for 28–31 Dec.
4. Name the physios for clinical sign-off and the 8am–8pm on-duty rota.
5. Name a QI Spine Legal contact (final terms, privacy and AI-consent wording by 23 Dec).
6. Choose 1–2 pilot centres (28 Dec – 2 Jan).
7. Name a native-speaker reviewer for each of the 8 languages.
8. Agree the video retention period (at least 90 days) and the trial length for direct patients (we suggest 7 days).
