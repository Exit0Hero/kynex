# Kynex Sprint 1 · Foundations (Mon 7 to Sat 12 Dec 2026)

*Plan for approval · 2 Dec 2026 · Follows the approved final draft. No code until this is approved.*

## Goal

By **Demo 1 on Sat 12 Dec**, a tester can install the Android test app (or open the web link on PC or iPhone) and:

1. sign up with a mobile number and code,
2. tick consent, fill the profile, pick a language,
3. land on the dashboard,
4. answer the questionnaire (direct customer) or skip it (centre patient),
5. go through the four permission pop-ups,
6. set a PIN and fingerprint, take the tour.

A physio can also see the new patient, the answers and any safety flag in the clinic patient list.

## Decided for this sprint (2 Dec)

| Topic | Decision |
|---|---|
| Hosting | Stay on Replit for Sprint 1. AWS Mumbai move in Sprint 2, once the account is open. **No real patient data until then.** |
| Sign-in codes | Test mobile numbers with a fixed code for Demo 1. Real SMS starts the day DLT is approved; nothing else changes. |
| Platforms | Android test app (installed from a link) for real phone behaviour, plus the web link for PC and iPhone. iPhone app in Sprint 2. |

## What we keep from the current build

The monorepo, the database layer and the API contract, the exercise library and camera engine, and the clinic screens all stay.

Two things change:
- **Patient sign-in:** the email and password sign-in is replaced by mobile number and code.
- **Staff sign-in:** stays as email and password this sprint. The second step comes in Sprint 3.

## The work, one pull request each

| # | Day | Pull request | Done when |
|---|---|---|---|
| 1 | Mon 7 | **Mobile sign-in.** Country code picker (+91 default), mobile number, WhatsApp tick, 6-digit code. Codes stored only as hashes, 5 min expiry, 5 tries, resend after 30 s. A list of test numbers (kept in a secret). An SMS sender that can be switched on later without other changes. | A tester signs in with a test number; a wrong code 5 times locks for 15 min |
| 2 | Mon 7 to Tue 8 | **Consent, profile, language.** The three required ticks, saved with the consent version and time. Profile: name, date of birth, gender, city (typed now; Google location suggestions when the key arrives). Language: English and Hindi complete; the other launch languages appear as "coming soon". | A 60+ tester gets from code to dashboard without help |
| 3 | Tue 8 | **Dashboard landing.** Signup ends on Today with no sparkle. The "Let's build your plan" card for direct customers (Start / Remind me later). Centre patients skip it. | Both kinds of patient land on the right screen |
| 4 | Tue 8 to Thu 10 | **Questions from the sheet.** A questions table with the sheet's columns and a version number. An "Import from sheet" button for admins. The automatic 15-minute sync comes when the Google service account exists. Every row is checked before it is published; Active = No hides a question. | Changing a question in the sheet and pressing Import changes it in the app |
| 5 | Tue 8 to Thu 10 | **Questionnaire, format F3.** All answer types from the sheet, 2 to 5 per screen, chapter bar with "Question n of 64 · about m min left". Save and finish later. Safety rows: any Yes stops the questionnaire and raises an urgent flag for the clinic. "Get a call" creates a call request for the clinic. "Talk to Kynex" is Sprint 3. | All 64 questions answerable on phone and PC; a safety Yes shows in the clinic within 1 min |
| 6 | Wed 9 | **Android test app.** The same web app wrapped for Android. Code autofill (SMS Retriever). The four permission pop-ups, each before the phone's own prompt, with Not now. Blocked screens with Open Settings. Account > App permissions. The web link uses the browser's prompts after the same pop-ups. | The app installs from a link; a refused camera blocks sessions with the right screen |
| 7 | Thu 10 to Fri 11 | **PIN, fingerprint, tour.** "Set up a PIN?" after permissions. The 4-digit PIN never leaves the phone: it unlocks a key in secure storage. Then the fingerprint or face offer, then the guided tour. On the web link: PIN only (Windows Hello in Sprint 2). | Reopening the app asks for PIN or fingerprint, not a new code |
| 8 | Fri 11 | **Clinic patient list.** New patients with their status (signed up / questionnaire done / permissions), the answers, safety flags on top, call requests. A physio can add a centre patient by mobile number; that patient skips the questionnaire. | A physio adds a patient, who signs up and appears in the list |

**Testing:**
- **Wed 9 Dec:** PRs 1 to 3 on phones.
- **Sat 12 Dec (Demo 1):** everything above, on two Android phones, one iPhone (web link) and a PC.

## What I need from you (and when)

| By | What | Why |
|---|---|---|
| Fri 4 Dec | **Share the Questions sheet** with a Google service account once Google Cloud is open, or confirm the manual Import button is enough for Demo 1 | Automatic sync |
| Mon 7 Dec | **3 to 5 test mobile numbers** (yours and the testers') | Test sign-in |
| Wed 9 Dec | **An Android phone** for the Wed test (the app installs from a link; no Play Store needed) | Test day |
| When ready | **DLT sender and template** (SMS provider of QI Spine's choice), the **Google Places key**, the **AWS account** | Real SMS, city suggestions, Sprint 2 move |

## Not in Sprint 1

These come later, as the final-draft timeline says:
- AWS move, iPhone app, exercise sessions and plans (Sprint 2);
- chat, video visits, Kin, rewards, Talk to Kynex, staff second sign-in step (Sprint 3).

## How we work

- Each pull request gets a short preview and your OK before it merges.
- After each change, the tracker sheet and Drive are updated.
- Building happens on Claude Haiku 5.5. Switch the model in the app before we start on Mon 7 Dec.
