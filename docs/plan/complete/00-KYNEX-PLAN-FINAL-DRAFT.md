# Kynex by QI Spine: the plan, final draft

*2 Dec 2026 · Project Head: owner and single point of contact · Go-live **Mon 4 Jan 2027** · Replaces plan v1 (1 Dec) and the v2 changes (2 Dec). For approval before any building starts.*

**The documents in this plan (everything else is in the "Earlier Drafts" folder):**

| # | Document | What's in it |
|---|---|---|
| 1 | **This plan** | Scope, journeys, every feature with its "done when", operations, timeline, risks, decisions |
| 2 | Mobile screens, final draft (PDF) | Design system and every phone screen: onboarding to tour, patient app, clinic |
| 3 | PC and tablet screens, final draft (PDF) | The same screens laid out for PC (1440 × 900) and tablet |
| 4 | Questionnaire F3, final draft (PDF) | Every screen of the direct-customer questionnaire, 2 to 5 questions per screen, chapter bar |
| 5 | Questions Google Sheet (live) | The 64 questions, answer types, options, rules. The app reads it. |
| 6 | Progress video P5 (chapter bar) | The chosen progress animation |
| 7 | Life Goal video (b) Mist clearing | The chosen Life Goal unlocking |
| 8 | Architecture and security (PDF) | Apps, AWS Mumbai, data, security, DPDP, scale (still current, with the additions in section 11) |
| 9 | Content pipeline (PDF) | How Claude Code makes videos, voices and translations |
| 10 | Exercise sheet, Video and voice prompts, Launch plan report v3 | Unchanged |

---

## 1. What we're building

**Kynex is QI Spine's digital rehab programme.** It does what Hinge Health does, in QI Spine's way: non-surgical, physio-led spine and joint care. It adds a camera coach that watches every rep, and family support. It looks calm and premium, in QI Spine's colours.

**At launch (Mon 4 Jan 2027):**

| Surface | Platforms | Layouts |
|---|---|---|
| **Patient app** | Android, iPhone, iPad/tablet, web | Mobile first, then PC and tablet; light (default) and dark |
| **Clinic platform** (physio, centre manager) | Web (PC/tablet) and the same app on phones | PC/tablet and phone |

**After launch (Phase 2):** admin dashboard, payments and pricing, QI Spine software integration (patient history, Doctor QI, Digital Spine Analysis), QI Spine's own questionnaire and 15 years of data for the AI plans, questions moved from the Google Sheet into the database with an admin screen.

**Every surface has a mobile layout and a PC/tablet layout.**

## 2. People and roles

| Role | Uses | Can |
|---|---|---|
| Patient (centre) | Patient app | Plan from their physio, sessions, chat, video visits, rewards, add Kin. **No questionnaire**: the physio enters it at the centre. |
| Patient (direct) | Patient app | Questionnaire, starter plan, trial, review call, then a plan |
| Kin (family) | Patient app, viewer mode | See what the patient allowed, cheer, send video messages |
| Centre physio | Clinic platform | Invite, assess, assign plans, review sessions, chat, video, answer alerts |
| Central Kynex physio team | Clinic platform | Direct patients' plans and reviews; take alerts and chats after 60 s; cover 8 am to 8 pm |
| Centre manager | Clinic platform | Their centre's patients, staff and schedule |
| Kynex admin | (Phase 2) | All centres, content, pricing, reports |

## 3. Signup and first run (final order)

| Step | Screen | What happens |
|---|---|---|
| a | **Welcome** | Dark, premium. The 3D anatomy model, one line of promise, Get started. In the phone's language if supported. |
| b | **Mobile number and OTP** | Country code picker with flags (+91 default, Gulf next), mobile number, and an "Allow updates on WhatsApp" tick (unticked). The OTP fills in automatically (Android SMS Retriever, iPhone code autofill), with **no SMS permission**. |
| c | **Consent** | One card, three **required** tick boxes, then a one-line disclaimer. Continue is grey until all three are ticked. See section 4. |
| d | **Profile** | Full name, date of birth (age worked out), gender (Male / Female), optional email, city with Google suggestions and "Use my current location". Centre patients only confirm pre-filled details. Under 18: a parent or guardian completes consent. |
| e | **Language** | English, Hindi and the local language for the city. |
| f | **Dashboard** | Signup lands **straight on the dashboard. No sparkle.** |
| g | **Questionnaire** | **Direct customers only.** "Let's build your plan" opens over the dashboard; 64 questions, format F3, chapter bar. See section 5. Centre patients skip this step. |
| h | **Permissions** | Camera, microphone, contacts, notifications, one small pop-up at a time saying why, then the phone's own prompt. See section 6. |
| i | **PIN, then fingerprint or face** | "Set up a PIN?" (any 4 digits, Not now allowed), then fingerprint / face (Windows Hello or Touch ID on PC). Sign-in itself is always mobile + OTP. |
| j | **Guided tour** | Each item in the bottom bar (side menu on PC) lights up in turn; ends with "Start my first session". |

The tutorial video is no longer part of first run; it lives in Account ("Watch the tutorial again").

**Opening the app later:** fingerprint or face if switched on, otherwise the PIN. "Forgot PIN? Sign in with OTP". After 5 wrong PIN tries, OTP is required.

## 4. Consent (final, option C)

1. "I agree to the Terms, Privacy Policy and Communications Notice." (each a link)
2. "My health details are accurate and may be used to personalise my care."
3. "Allow QI Spine to use my exercise videos and progress data to improve Kynex."

Disclaimer under the card: "Kynex gives guidance, not a diagnosis. In an emergency, call 108. Read more".

All three are required. Each is stored with time and wording version, and shown in Account > Privacy and consent. **Risk to clear with Legal:** under India's DPDP Act, consent to use data for AI improvement may need to be optional and withdrawable. If Legal says so, box 3 becomes optional with no other change to the screen.

## 5. Questionnaire (direct customers only)

- **Who:** only customers who join directly in the app. Centre patients skip it; their physio records the same details at the centre.
- **What:** 64 questions in 7 chapters: Hello, Where it hurts, Safety check, Daily life, Your body, Health story, Your goal. About 9 minutes. Name, age, gender and language come from the profile and are not asked again.
- **Format F3, small groups:** 2 to 5 related questions per screen (32 screens). Safety questions are Yes / No rows; the five daily-life activities share one screen.
- **Progress, P5 chapter bar only:** seven segments that fill as questions are answered, with "Question 18 of 64 · about 6 min left". Light background throughout; no sunrise, no chapter celebrations.
- **Voice and call:** the first screen asks how to answer (tap, talk to Kynex, or get a call from our team). A "Talk instead" button stays on every screen; answers so far are kept.
- **Safety:** a Yes to bladder/bowel control, saddle numbness or worsening leg weakness stops the questionnaire and a physio calls urgently. Chest pain: "call 112 now". Others flag the physio to review before exercise.
- **Save and finish later** on every screen.
- **The questions are not hard-coded.** They live in the **"Kynex Questionnaire - Questions (live source)" Google Sheet**: ID, order, chapter, screen number (which questions share a screen), question text, answer type, options, min/max/unit, required, show-only-if rule, safety action, re-ask interval, physio note, active. Adding, removing or rewording a row changes the app at the next sync, with no app update. Removing means Active = No, never deleting, so old answers keep their meaning. The clinical lead approves any change to the Safety check rows.
- **How it reaches the app:** a small sync job copies the sheet into the Kynex database (on demand and every 15 minutes) after checking every row is valid; the app reads the questions from our own server, never from Google directly. In Phase 2 the sheet is replaced by an admin screen on the same table.

Answer types the app supports: single choice, single choice as cards, 5-point scale, multiple choice, Yes / No toggle, slider 0 to 10, height, weight, steps (link Google Fit / Apple Health or type), body map, goal picker, three activities each rated 0 to 10, time of day, short text.

## 6. Permissions

| Permission | What it switches on | If refused |
|---|---|---|
| Camera | Tracking movement, counting reps, form checks | Exercise sessions can't start |
| Microphone | Talk to Kynex, voice answers, video visits | Voice features and video visits don't work |
| Contacts | Picking family from the contact list to add to Kin | Adding from contacts doesn't work |
| Notifications | Session reminders, messages from the physio | No reminders or message alerts |

- Asked after the questionnaire (centre patients: after the dashboard), **one at a time**. Before the phone asks, Kynex shows a small pop-up: the icon, why it is needed, what won't work without it, and Continue / Not now.
- **Continue** opens the phone's own prompt. **Not now** skips the phone's prompt, so it is not used up (iPhone lets an app ask only once); that feature stays off, and the same pop-up shows again when the person tries that feature or turns it on in Account.
- If the phone's prompt was refused, the app can no longer ask; the feature shows the blocked screen with Open Settings.
- **No bypass.** A refused permission means that feature does not work. The app shows what is off and an "Open Settings" button; nothing pretends to work.
- Account > App permissions shows all four at any time.
- **No SMS / messages permission.** OTPs fill in automatically without it, and Google Play rejects apps that ask for SMS access for OTPs (Apple does not offer it at all).
- PC: the browser asks for camera, microphone and notifications; computers have no contact list, so that row shows on phones and tablets only.

## 7. The other journeys

### 7.1 Centre patient
1. The physio sends an invite by WhatsApp (QI Spine's number) or SMS.
2. Signup as in section 3, with details pre-filled from the clinic; no questionnaire.
3. The physio assigns the plan; the patient sets up the camera space and does sessions with the camera coach.
4. After every session: a check-in (how it felt, pain now), the summary and rewards. The physio sees it and reviews the video when needed.
5. Every 2 to 4 weeks: outcome check-ins (pain, function, surgery intent, mood, personal activities). Review video visits are included in the plan.
6. At the end: the recovery certificate and the Life Goal reached.

### 7.2 Direct customer
1. Downloads the app and signs up (section 3), answers the questionnaire.
2. A starter plan from the temporary rules, **checked by the central physio team** the same day.
3. Free trial (we suggest 7 days) with the camera coach.
4. Before the trial ends, a review call or video visit; then a paid plan or a centre visit (payments in Phase 2; handled manually until then).

### 7.3 Pain during a session
1. The camera notices pain signs (hand held on the sore area, sudden stop, big drop in range, shaking), or the patient taps "It hurts" or says "pain".
2. The session pauses: "Looks like that hurt. Do you want me to alert your clinic?"
3. If yes, the centre physio gets a full-screen alert with a 60-second countdown; after 60 s it goes to the central team.
4. Contact by in-app video call, falling back to a normal phone call.
5. Outside 8 am to 8 pm: stop and rest; for severe pain call 112, an ambulance on 108, or go to the nearest hospital. The team calls at 8 am.
6. Every step is timed and logged: alert reaches a physio in under 10 s, answered within 60 s.

### 7.4 Kynex Kin
1. The patient adds a family member: picked from contacts (needs the contacts permission) with name and relation.
2. The kin gets a code by SMS or WhatsApp; **the patient gives the final approval** before anything is shared.
3. The patient chooses what Kin can see: progress and streaks, session summaries, live watching (asked each session), pain scores (off by default).
4. Kin sees a simple viewer: done today, streak, goal, "Send a cheer", record a video message. No clinical detail, no emojis.
5. The patient can remove a kin member instantly.

## 8. Features and when each one is "done"

### Patient app
| Feature | Done when |
|---|---|
| Signup (section 3): country code, OTP autofill, consent, profile, language | A 60+ tester signs up without help |
| Consent (3 required boxes, versioned) | All three stored with time and version; visible in Account |
| PIN and fingerprint / face | App opens in under 2 s with fingerprint; OTP fallback works; 5-try lockout works |
| Questionnaire from the Google Sheet (F3, chapter bar) | A sheet change appears in the app without a release; finished in about 9 min; safety rules stop the flow and alert the team |
| Permission pop-ups and blocked states | Each pop-up shows before its system prompt; Not now re-asks on first use; each refused permission shows the right blocked screen with Open Settings |
| Today (dashboard) | One tap from opening the app to starting the session |
| Camera setup: tilt check, placement per exercise, volume check | 9 out of 10 testers get the green tick in under 1 min |
| Live session: voice first, giant rep number, 3D mannequin outline, praise and corrections | A full session runs on a low-end Android phone and can be followed from 2 m |
| Pain detection and alert flow (7.3) | Scripted test: alert reaches a physio in under 10 s; escalates at 60 s |
| Check-in and summary | Pain before and after, difficulty, Form Mastery, personal best |
| Progress, Recovery Body on the 3D model | Matches the stored scores |
| Life Goal, (b) Mist clearing | Scene from the patient's goal; mist lifts at each of 5 milestones |
| Achievements, streaks, badges, Form Mastery, certificate | Each triggers correctly in a scripted test |
| Care: chat, video visits, booking | Messages arrive in under 2 s; a 15-min call holds on 4G |
| Kynex Kin (7.4) | Approve and revoke work; Kin sees only what's allowed |
| Learn library, exercise info | Content in 8 languages |
| Account: profile, language, appearance, reminders, PIN, app permissions, privacy and consent, tutorial, plan, delete account, download data | Required by Apple and DPDP; all work |
| Reminders: push and WhatsApp (only if ticked) | Arrive on time in the patient's language |

### Clinic platform
| Feature | Done when |
|---|---|
| Staff sign-in (email + second step), roles | Each role sees only what it should; every access is logged |
| Needs-attention home | A physio finds who needs them in under 10 s |
| Invite patient (WhatsApp / SMS) | The patient receives the link in under 1 min |
| Centre assessment entry (replaces the questionnaire for centre patients) | Same fields as the questionnaire, entered in under 5 min |
| Direct-customer evaluation summary and suggested plan | A plan approved in under 2 min |
| Plan builder (60-exercise library, templates) | Sets, reps, holds and notes; sent instantly |
| Session review: video replay, skeleton, rep timeline, notes | Jump to any rep; notes reach the patient's chat |
| Pain alerts, chats, schedule, on-duty switch | Alerts and chats go only to on-duty staff; 60-s escalation works |
| Patient progress and outcomes | Every chart also has a table view |

## 9. Clinical content

- **Questionnaire:** 64 questions in the Google Sheet (section 5). Clinical team approves the safety rows by 9 Dec.
- **Outcome measures:** pain 0 to 10, Kynex Function Check, personal activities, **surgery intent**, PHQ-2 / GAD-2 mood, work impact, confidence, "would you recommend".
- **Exercise library:** 60 exercises; 24 already work in our camera engine, 36 need their rules. Physio sign-off: 20 by 9 Dec, 40 by 16 Dec, 60 by 18 Dec.
- **Videos and voices:** AI-made (Google Veo + Nano Banana; Sarvam AI voices in 7 languages, Google TTS for Arabic), each checked by a physio. See the content pipeline document.
- **Life Goals:** a Life Goals tab in the Google Sheet by age group; the questionnaire shows 6 for the patient's age group plus "Write my own".

## 10. Design

- **Colours:** QI orange #FF7800 (main buttons, dark text), QI navy #003F63 (premium cards, rings), cream #F7F5EF background, peach #FFE6CC selected, ink #0B2233 text, alert red only for pain and urgent.
- **Type:** Inter (Noto Sans for Indian scripts and Arabic). **No emojis anywhere.**
- **Body:** realistic 3D male muscle model (Z-Anatomy, credited), no genitalia; 3D mannequin with a glowing outline in sessions.
- **Rules:** mobile first; one main action per screen; tap, don't type; voice first in sessions; account photo top right; back arrow on every inner screen; light theme default, dark mode offered in Account.

## 11. Architecture additions (on top of the architecture document)

- **Questions service:** `questions` table (same columns as the sheet) plus a version number; a sync job (Google Sheets API, service account with read-only access to that one sheet) validates and publishes a new version; the app caches the latest version and records which version each answer set used.
- **Permissions:** requested through the platform APIs only after our pop-up for that permission; state stored on the device and shown in Account; features check permission before starting and show the blocked screen.
- **OTP:** Android SMS Retriever API (app hash in the SMS) and iOS one-time-code autofill; no SMS permission in the app manifest.
- **PIN and biometrics:** the PIN is never sent to the server; it unlocks a key in the phone's secure storage (Android Keystore / iOS Keychain); biometrics use the platform prompt; WebAuthn (Windows Hello / Touch ID) on PC.
- **No patient data is sent to outside AI services.**

## 12. Timeline

| When | Sprint | What |
|---|---|---|
| 1 to 5 Dec | 0 · Set-up and design | This plan approved; accounts started; mockups; questionnaire sheet; first exercises. **Test day: Sat 5 Dec** |
| 7 to 12 Dec | 1 · Foundations | AWS Mumbai, signup, consent, PIN, permissions, questions sync + questionnaire, clinic patient list, languages. **Demo 1: Sat 12 Dec** |
| 14 to 19 Dec | 2 · Exercise loop | Plans, camera sessions, check-in, progress, video upload, store builds start. **Demo 2: Sat 19 Dec** |
| 21 to 27 Dec | 3 · Care, safety, family, rewards | Chat, video, pain alerts, Kin, rewards, languages reviewed. **Demo 3: Sat 26 Dec, every feature complete** |
| **Mon 28 Dec** | **Feature freeze + store submission** | |
| 28 Dec to 2 Jan | 4 · Review and pilot | Store review, penetration test, fixes only, pilot at 1 to 2 centres. **Go / no-go: Sat 2 Jan** |
| **Mon 4 Jan** | **Go-live** | All QI Spine centres + direct sign-up |
| 4 to 29 Jan | Hypercare | Fast fixes, daily report to management |

Testing every Wednesday and Saturday. A WhatsApp update to management after every significant change.

## 13. Risks

| Risk | Plan |
|---|---|
| Five weeks for everything | Fixed scope, one-week sprints, strict freeze on 28 Dec |
| Store review over Christmas | Internal builds from 14 Dec; submit 28 Dec; the web app works on 4 Jan regardless |
| Store rules on permissions | Our pop-up before every system prompt; no SMS permission; purpose text for each permission in the store listing |
| Mandatory AI consent (DPDP) | Legal confirms by 9 Dec; switching box 3 to optional needs no redesign |
| Questions edited in the sheet by mistake | Validation before publishing, version history, Active = No instead of deleting, clinical sign-off for safety rows |
| Accounts slow to open (D-U-N-S, stores, WhatsApp templates, SMS DLT) | All requested this week; push covers reminders until WhatsApp is approved |
| Pain-detection false alarms | The patient always confirms before the clinic is alerted; tuned in the pilot |

## 14. Decisions needed from management

1. Approve this final draft and the screens.
2. Legal: confirm the three consent texts and whether AI consent may be required (by 9 Dec).
3. Clinical lead: own the Safety check rows in the Questions sheet.
4. Open the accounts: AWS (Mumbai), D-U-N-S, Google Play and Apple, video service, SMS DLT, WhatsApp templates, Google Cloud (Places, Sheets, Gemini, TTS), Sarvam AI.
5. Book the penetration test for 28 to 31 Dec.
6. Name the physios for clinical sign-off and the 8 am to 8 pm rota.
7. Choose 1 to 2 pilot centres; name a native-speaker reviewer for each language.
8. Agree the video retention period (at least 90 days) and the trial length for direct customers (we suggest 7 days).
