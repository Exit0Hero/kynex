# Kynex plan v2: changes after review

*Kynex by QI Spine · 2 Dec 2026 · Builds on plan v1 (1 Dec). Everything not listed here stays as in v1. For approval before any mockups or code.*

## 1. Decisions in this round

| # | Topic | Decision |
|---|---|---|
| 1 | Font | **Inter** for all app text; Noto Sans for Indian scripts and Arabic. |
| 2 | Emojis | **None anywhere.** Clean line icons and plain words instead. |
| 3 | AI consent | Exactly: **"Allow QI Spine to use my exercise videos and progress data to improve Kynex."** (optional tick box). Terms tick box stays separate and required. |
| 4 | Layouts | **Mobile-first.** Phone screens are designed on their own, not squeezed from PC. PC/tablet designed separately after. |
| 5 | Navigation | Account button (profile photo) top-right on every main mobile screen. Every inner screen (Approve kin, Exercise info, Certificate and others) gets a back arrow. Android back gesture works everywhere. |
| 6 | Body map | **One realistic 3D male muscle model for everyone.** No genitalia visible anywhere. See section 4. |
| 7 | Gender field | Male or Female only. |
| 8 | Life Goals | Separate **Life Goals tab** in the Google Sheet, by age group, added to every month. See section 5. |
| 9 | Life Goal unlocking | **Chosen (2 Dec): (b) Mist clearing.** The full scene waits behind mist that lifts at each of the 5 milestones. (a) Painting dropped. |
| 10 | Stick figures | Removed from camera setup and live session. Replaced with the real Kynex Coach (AI video) and a clean outline on the patient. |
| 11 | Kin viewer | Much simpler: patient's name, today's session done or not, streak, a "Send a cheer" button and a video message button. No clinical detail. |
| 12 | Light theme | Refined; it is the default. Dark mode is offered only after onboarding. |
| 13 | Team photos | Placeholder photos for doctors and physios. |
| 14 | Voices | **Sarvam AI** (7 languages). Arabic via Google Text-to-Speech. All lines recorded in advance. |
| 15 | Videos | Made with AI (Google Veo + Nano Banana), driven by Claude Code. No filming. Physio checks every clip. See the content pipeline plan. |

## 2. New onboarding (order confirmed)

| Step | Screen | Theme | What happens |
|---|---|---|---|
| a | **Welcome** | Dark, premium | Kynex by QI Spine, one line of promise, "Get started". Shown in the phone's language if we support it, otherwise English. |
| b | **Mobile and OTP** | Light | Mobile number, 6-digit OTP (auto-read on Android). |
| e | **Consent** | Light | Two separate tick boxes: Terms and Privacy (required), AI consent (optional, wording above). Shown before any personal details are collected. |
| c | **Profile** | Light | Full name, date of birth (age worked out automatically), gender (Male/Female), email (optional), and one location field: "Enter your city, state or PIN code" with Google Places suggestions **plus a "Use my current location" button**. Centre patients see these **pre-filled** from the clinic's invite and only confirm. Under 18: a parent or guardian completes the rest. |
| d | **Language** | Light | Slides up with a soft gradient: English, Hindi and the local language if we support it (Hyderabad gives Telugu, Tamil Nadu gives Tamil, Kerala Malayalam, Karnataka Kannada, Maharashtra Marathi, Gulf countries Arabic). Otherwise English and Hindi only. Changeable later in Settings. |
| f | **Questionnaire** | Starts dark, gets lighter chapter by chapter | The 6-chapter chat questionnaire from v1, now with the 3D body map and age-based Life Goals. |
| g | **Finish** | Dark to light | "All your answers are in." A sparkle burst sweeps across the screen and opens the dashboard in the light theme. |
| h | **Tutorial video** | Light | About 60 to 90 seconds: what Form Mastery is, how to set up your camera space, what Kin means, chats, video visits and badges. Skippable; replayable from Settings. |
| i | **Guided tour** | Light | On the first dashboard visit, **each button in the bottom navigation bar lights up in turn** with a one-line explanation and "Next". Ends with "Start your first session". |

## 3. Mockups to be made next (after this plan is approved)

1. **All patient mobile screens, redone mobile-first** (about 36 screens: the 34 from v1, minus the removed ones, plus the new onboarding screens).
2. **Every onboarding screen** (steps a to i above, including the sparkle finish and each tour step) and a **walkthrough video** of the whole onboarding, recorded from a clickable prototype.
3. **Life Goal unlocking, options (a) and (b):** still images of each of the 5 stages plus a short animated video of each.
4. **Clinic platform mobile screens** (10), then PC/tablet layouts for everything, once the mobile set is approved.

## 4. 3D body map

**Model:** the Z-Anatomy male muscle model, as adapted in the anatomy-atlas repo (126 muscles, 18 groups, realistic muscle texture). A lighter fallback is the OrganUI model (177 muscles, 5.6 MB). Both come from the BodyParts3D anatomy project.

- **No genitalia:** neither model contains genital structures (checked against their part lists). The pelvic area will also be checked visually on every view before release.
- **Made phone-friendly:** the source is 20 MB and 2.2 million triangles, which is too heavy for mid-range Android phones. Target: **4 MB or less and about 300,000 triangles**, loaded once and cached.
- **How patients use it:** rotate with a finger, front/back/side buttons, tap a region. The region glows and its muscles highlight. Regions: neck, upper back, lower back, left/right shoulder, left/right hip, left/right knee, plus "somewhere else". Several can be picked.
- **Weak phones:** an automatic fallback to front/back 2D muscle drawings (the `body-muscles` set, free licence).
- **Where it appears:** the questionnaire ("Where does it hurt?"), Progress, Recovery Body, Exercise info (which muscles this works), and the clinic platform.
- **Licence:** the model is free to use commercially with credit (CC BY-SA). We credit it in Settings > About, and our edited model stays under the same licence. QI Spine Legal to confirm.
- **Approach:** build first, fine-tune later.

## 5. Life Goals sheet

A new tab in the Google Sheet. Columns: ID, age group, goal (English), category (movement, sport, family, work, travel, faith, sleep, independence), image prompt for the 5-stage scene, active (yes/no), date added, added by.

**Age groups:** under 18 · 18 to 30 · 31 to 45 · 46 to 60 · over 60.

The questionnaire shows 6 goals for the patient's age group plus "Write my own". A starter list of about 15 per age group will be drafted for you to edit; you add more every month and the app picks them up without a new release.

## 6. Video and voice production

Follows the method from the YouTube video you shared:

- a style rule book;
- still-frame storyboards you comment on;
- nothing is built until approved;
- self-checks;
- price shown before spending;
- saved as a Claude skill.

The full plan is in **Kynex content pipeline (Claude Code)**.

**Accounts to create (tell me when done):**
1. Sarvam AI account + API key.
2. Google Cloud project with billing, with these switched on:
   - Gemini API (Veo, Nano Banana);
   - Places API;
   - Text-to-Speech (Arabic);
   - Sheets API.

## 7. Effect on the timeline

The v1 Gantt holds (go-live Mon 4 Jan, stores 28 Dec), with these changes:

- **This week:**
  - approve this plan;
  - mobile mockups and onboarding video;
  - the 3-exercise video pilot.
- **Sprint 1 (7 to 12 Dec):**
  - onboarding;
  - 3D body map;
  - questionnaire;
  - the content pipeline running in batches.
- **All 60 exercise videos and 7-language voices:** finished and physio-checked by **Sat 26 Dec** (Demo 3).

**Risk:** if the AI demos fail the physio check in the pilot, we decide on 9 Dec whether to film those exercises instead.
