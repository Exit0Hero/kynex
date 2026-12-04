# What Kynex needs from QI Spine

Prepared 3 Dec 2026. Every account is in the company's name, with Joel as admin.

## 1. Accounts and access

| # | What | Why | Needed by |
|---|---|---|---|
| 1 | A company email ID for Kynex (for example kynex@qispine.com) | All the sign-ups below, starting with data.gov.in | Now |
| 2 | ~~data.gov.in sign-up, "All India Pincode Directory"~~ Received 3 Dec and added | Area search in "Where do you live?" | Done |
| 3 | Google Play developer account (organisation) | Android app | Before store submission |
| 4 | Apple Developer Program (organisation) and the company's D-U-N-S number | iPhone app | Before store submission |
| 5 | Cloud hosting in India (AWS Mumbai or Google Cloud), with billing | Real patient data must not sit on Replit | Sprint 2 |
| 6 | A web address, for example kynex.qispine.com, and access to its DNS | The app link patients and staff use | Sprint 2 |
| 7 | Video visit service account (100ms, Daily or Twilio) | Video consults | Video visits sprint |
| 8 | Google AI Studio billing turned on (Veo) | AI exercise demo videos | Content sprint |
| 9 | Sarvam AI account | Indian-language voice prompts | Content sprint |

## 2. SMS and WhatsApp

| # | What | Why |
|---|---|---|
| 10 | SMS DLT registration: entity ID, sender ID (header) and an approved OTP template, plus the SMS provider's account | Real sign-in codes. Until then only the test numbers work |
| 11 | WhatsApp Business API access on QI Spine's existing number (through Meta or a provider), and approved message templates | Reminders, invite links, visit updates |
| 11b | An email sending service (for example the company's Google Workspace or Microsoft 365 mail, or SendGrid/Amazon SES) and a sender address such as kynex@qispine.com | Invite codes and reminders by email. Until then the physio's own email app sends them |

## 3. Legal (consent wording by 9 Dec)

| # | What |
|---|---|
| 12 | Final Terms and Conditions, Privacy Policy and Electronic Communications Notice |
| 13 | Sign-off of the three sign-up ticks, especially the required AI/video consent (DPDP) |
| 14 | Medical disclaimer and emergency wording (the app now says "call 112" everywhere; confirm) |
| 15 | Data retention rules (session videos kept at least 90 days) and confirmation that data stays in India |
| 16 | Grievance officer / data protection contact: name, email, phone (DPDP) |
| 17 | Decision on patients uploading health records (MRI, X-ray, reports): where files are stored and the consent text |

## 4. Clinic details

| # | What |
|---|---|
| 18 | Every centre: name, address, city, phone, opening hours, holidays |
| 19 | Every physio: name, photo, qualifications, languages, centre, work email (staff sign-in) |
| 20 | Centre managers and Kynex admins: names and work emails |
| 21 | Visit types: names, length, mode (clinic, video, home) and any charges |
| 22 | Pain-alert cover: the 8am to 8pm roster, the central team's contact, and the after-hours message |
| 23 | Patient support helpline number and email |

## 5. Clinical sign-off (physios)

| # | What |
|---|---|
| 24 | Red-flag list and the safety action for each (questionnaire and in-session) |
| 25 | Questionnaire wording (62 active questions) |
| 26 | First 60 exercises: dose, steps, precautions, and the Hindi text |
| 27 | Life Goals by age group (to be added to monthly) |
| 28 | Outcome measures to track (pain, function scores, and so on) |
| 29 | QI Spine's own intake questionnaire, history and diagnosis format (for the later link-up) |
| 30 | Short articles for Learn |
| 31 | Reviewers for Marathi, Kannada, Telugu, Tamil, Malayalam and Arabic |

## 6. Brand

| # | What |
|---|---|
| 32 | Final logo (SVG) and app icon, and approval of "Kynex by QI Spine" |
| 33 | Staff photos for care team cards (or approval to use placeholders) |

## 7. Systems link-up (later)

| # | What |
|---|---|
| 34 | QI Spine's patient software / CRM: API documents and a technical contact, so clinic patients arrive automatically |
| 35 | Existing payment gateway details (payments are deferred) |

## 8. Testing

| # | What |
|---|---|
| 36 | The list of management testers, their phone types (Android or iPhone), and one channel for feedback |
