"""Kynex by QI Spine: launch plan v3 (sprint plan to a first-week-of-January go-live).

v3 (1 Dec 2026): management moved go-live up from 31 Mar 2027 to the first week of January 2027.
- Five one-week sprints, testing every Wednesday and Saturday, starting Sat 5 Dec.
- Two surfaces ship at launch: the patient app and the clinic platform. Each has a desktop and an app layout.
- The admin dashboard, payments and the QI Spine software integration come after launch.
Tasks use real dates (day precision) because the build window is only five weeks.
"""
import datetime as dt

D = dt.date
START = D(2026, 11, 30)  # Monday of W1
WEEKS = 10  # W1..W10: 30 Nov .. 5 Feb
KICKOFF = D(2026, 12, 1)
GO_LIVE = D(2027, 1, 4)
FREEZE = D(2026, 12, 28)
HYPERCARE_END = D(2027, 1, 29)
VERSION = "v3.1 · 1 Dec 2026"


def week_start(w: int) -> dt.date:
    return START + dt.timedelta(weeks=w - 1)


def wpos(d: dt.date) -> float:
    """Position in week units (0..WEEKS) of the start of a day."""
    return (d - START).days / 7


TEAMS = {
    "lead": {"name": "Project Head", "color": "#2a78d6"},
    "dev": {"name": "Build (Project Head + AI)", "color": "#eb6834"},
    "physio": {"name": "Clinical team", "color": "#1baf7a"},
    "it": {"name": "QI Spine IT / Legal", "color": "#eda100"},
    "qa": {"name": "Testers", "color": "#e87ba4"},
    "centres": {"name": "Centres & Management", "color": "#008300"},
    "ux": {"name": "Language reviewers", "color": "#6250d6"},
}

HOLIDAYS = [
    (D(2026, 12, 25), "Christmas"),
    (D(2027, 1, 1), "New Year's Day"),
    (D(2027, 1, 14), "Makar Sankranti / Pongal (14-15 Jan)"),
    (D(2027, 1, 26), "Republic Day"),
]
LIGHT_WEEKS = {4: "Christmas week", 5: "New Year week"}

TEST_DAYS = [D(2026, 12, 5), D(2026, 12, 9), D(2026, 12, 12), D(2026, 12, 16), D(2026, 12, 19), D(2026, 12, 23),
             D(2026, 12, 26), D(2026, 12, 30), D(2027, 1, 2), D(2027, 1, 6), D(2027, 1, 9), D(2027, 1, 13),
             D(2027, 1, 16), D(2027, 1, 20), D(2027, 1, 23), D(2027, 1, 27)]

# Task: (name, team, start_date, end_date, detail). Milestone: ("◆", name, date, detail). Repeating marks: ("⋯", name, [dates], detail, team).
WORKSTREAMS = [
    ("1. Leadership & reporting", [
        ("◆", "Kickoff: full sprint mode", KICKOFF, "Go-live moved up from 31 Mar to the first week of January."),
        ("Plan v3 approved; accounts and people requested", "lead", D(2026, 12, 1), D(2026, 12, 4), "This plan, the account list and the named people (see Decisions)."),
        ("◆", "Plan v3 approved by management", D(2026, 12, 4), ""),
        ("⋯", "Test days: every Wednesday & Saturday", TEST_DAYS, "Testers follow a checklist; results go into the backlog the same day.", "qa"),
        ("WhatsApp update to management for every significant change", "lead", D(2026, 12, 5), D(2027, 1, 29), "Sent after each new screen or feature: what changed, a screenshot, what's next."),
        ("◆", "Demo 1: look, onboarding & questionnaire", D(2026, 12, 12), "Both layouts (desktop and app), light and dark."),
        ("◆", "Demo 2: full exercise loop + clinic plan builder", D(2026, 12, 19), ""),
        ("◆", "Demo 3: every launch feature complete", D(2026, 12, 26), "Care, alerts, Kynex Kin, all rewards, 8 languages."),
        ("◆", "Feature freeze: fixes only from here", D(2026, 12, 28), ""),
        ("◆", "Go / no-go decision", D(2027, 1, 2), "Uses the pilot results, the security test and the store status."),
        ("◆", "Launch report + Phase 2 plan", D(2027, 1, 29), "Results against the targets; admin dashboard, payments and QI Spine integration next."),
    ]),
    ("2. Accounts & cloud (QI Spine IT)", [
        ("D-U-N-S number for the company", "it", D(2026, 12, 2), D(2026, 12, 11), "Needed for organisation developer accounts on Google Play and Apple."),
        ("Google Play & Apple developer accounts (organisation)", "it", D(2026, 12, 7), D(2026, 12, 14), "Organisation accounts avoid Google's 14-day, 12-tester rule for new personal accounts."),
        ("AWS account, Mumbai region", "it", D(2026, 12, 2), D(2026, 12, 4), "Company-owned. The Project Head is admin."),
        ("Video call service account (in-app video)", "it", D(2026, 12, 2), D(2026, 12, 7), "For example 100ms, with data kept in India."),
        ("WhatsApp: access to QI Spine's existing number for templates", "it", D(2026, 12, 2), D(2026, 12, 11), "Message templates for reminders, alerts and Kin invites need Meta approval."),
        ("SMS gateway for sign-in codes and invite links", "it", D(2026, 12, 2), D(2026, 12, 9), "DLT registration for the sender ID and templates (India)."),
        ("Penetration test vendor booked", "it", D(2026, 12, 2), D(2026, 12, 11), "Testing window 28-31 Dec."),
    ]),
    ("3. Design: Oura premium + Hinge simplicity", [
        ("Design system: QI Spine colours, light + dark, desktop + app", "dev", D(2026, 12, 1), D(2026, 12, 5), "Orange #FF7800, navy #003F63, cream #ECEADF; Plus Jakarta Sans; pill buttons. Right-to-left layout ready for Arabic."),
        ("Clickable mockups of every launch screen", "dev", D(2026, 12, 2), D(2026, 12, 8), "Patient app and clinic platform, both layouts. Approved by the Project Head."),
        ("◆", "Look & mockups signed off", D(2026, 12, 8), ""),
        ("Recovery Body & Life Goal visual concepts (renders)", "dev", D(2026, 12, 7), D(2026, 12, 16), "The red-to-radiant body and the door-opening goal scenes."),
        ("Polish: motion, empty and error states, large text", "dev", D(2026, 12, 21), D(2026, 12, 31), ""),
    ]),
    ("4. Build: patient app (desktop + app layouts)", [
        ("Sprint 1 · Sign-up, consent (2 tick boxes), interactive questionnaire", "dev", D(2026, 12, 7), D(2026, 12, 12), "Invite link → OTP → terms + AI-training consent → questionnaire as a conversation, one tap per answer."),
        ("Sprint 2 · Home, plan, camera session, check-in, progress", "dev", D(2026, 12, 14), D(2026, 12, 19), "New placement box per exercise, voice first, giant cues, phone-stand tilt check. Session video compressed and uploaded."),
        ("Sprint 3 · Chat, video visits, pain alert, Kynex Kin", "dev", D(2026, 12, 21), D(2026, 12, 27), "Pain detection → 'Alert my clinic?'. Kin: add → OTP → approve; cheers, video messages, live watch."),
        ("Sprint 3 · Rewards: Recovery Body, Life Goals, chapters, certificate", "dev", D(2026, 12, 21), D(2026, 12, 27), "Built in parallel with care features; everything is in the store build."),
        ("Final checks: fixes only, no new features", "dev", D(2026, 12, 28), D(2027, 1, 2), ""),
        ("Self-assessment path (patients outside centres) + trial", "dev", D(2026, 12, 16), D(2026, 12, 24), "Uses the temporary plan rules until QI Spine data arrives."),
    ]),
    ("5. Build: clinic platform (desktop + app layouts)", [
        ("Sprint 1 · Staff sign-in, roles, patient list, invite by SMS/WhatsApp", "dev", D(2026, 12, 7), D(2026, 12, 12), "Roles: physio and centre manager (Kynex admin comes later)."),
        ("Sprint 2 · Questionnaire review + doctor assigns the exercise plan", "dev", D(2026, 12, 14), D(2026, 12, 19), "Plan builder from the 60-exercise library; session review with video replay."),
        ("Sprint 3 · Chat, video visits, alert queue with 60-second escalation", "dev", D(2026, 12, 21), D(2026, 12, 27), "Centre physio first → central team after 60 s → in-app video call → phone call if no answer."),
        ("Sprint 3 · Outcome score trends, notes, physio phone alerts", "dev", D(2026, 12, 21), D(2026, 12, 27), ""),
    ]),
    ("6. Platform, security & apps", [
        ("Architecture & security design (post-quantum-ready)", "dev", D(2026, 12, 1), D(2026, 12, 5), "Hybrid TLS key exchange (X25519 + ML-KEM) where supported, AES-256 at rest, keys in AWS KMS, least-privilege access."),
        ("AWS Mumbai set-up: servers, database, storage, firewall, backups", "dev", D(2026, 12, 7), D(2026, 12, 12), "Built to grow to 1M+ users. Replit stays as a test area only."),
        ("Automatic security checks on every change", "dev", D(2026, 12, 7), D(2027, 1, 2), "Code and dependency scanning, secrets scanning, OWASP checks."),
        ("Store apps: Android, iPhone, tablet (one code base)", "dev", D(2026, 12, 14), D(2026, 12, 27), "The web app wrapped as native store apps, with camera, microphone and notification permissions."),
        ("◆", "Submitted to both app stores, every feature in", D(2026, 12, 28), "Ask Apple for an expedited review if needed."),
        ("Store review, fixes & resubmission (buffer)", "dev", D(2026, 12, 28), D(2027, 1, 2), ""),
        ("External penetration test", "it", D(2026, 12, 28), D(2026, 12, 31), "By the booked vendor."),
        ("Fix every high-severity security finding", "dev", D(2026, 12, 30), D(2027, 1, 2), ""),
        ("◆", "Live on Play Store & App Store", D(2027, 1, 2), ""),
    ]),
    ("7. Clinical content", [
        ("Interactive evaluation questionnaire (our own)", "dev", D(2026, 12, 1), D(2026, 12, 4), "Drafted by the Project Head + AI; QI Spine's version replaces it later."),
        ("Red-flag list & pain-alert rules approved", "physio", D(2026, 12, 3), D(2026, 12, 9), ""),
        ("Outcome measures chosen (pain, function, surgery intent)", "physio", D(2026, 12, 3), D(2026, 12, 9), "Informed by what Hinge Health tracks."),
        ("Exercise sheet: 60 exercises drafted (spine, hip, knee, shoulder)", "dev", D(2026, 12, 2), D(2026, 12, 18), "20 by 9 Dec, 40 by 16 Dec, 60 by 18 Dec. Every row has prompts, wrong-form scenarios, patient questions and video prompts."),
        ("Physio review & sign-off of each batch", "physio", D(2026, 12, 9), D(2026, 12, 22), ""),
        ("Temporary self-assessment plan rules", "physio", D(2026, 12, 9), D(2026, 12, 16), ""),
        ("AI exercise videos for all 60 (Project Head's pipeline)", "lead", D(2026, 12, 9), D(2026, 12, 24), ""),
        ("Education articles for the main conditions", "dev", D(2026, 12, 14), D(2026, 12, 24), "AI-drafted, physio-checked."),
    ]),
    ("8. Languages (8)", [
        ("Language system + right-to-left (Arabic) built in", "dev", D(2026, 12, 7), D(2026, 12, 12), ""),
        ("AI translation of all text + voice lines", "dev", D(2026, 12, 14), D(2026, 12, 24), "English, Hindi, Marathi, Kannada, Telugu, Tamil, Malayalam, Arabic."),
        ("Native-speaker review of every language", "ux", D(2026, 12, 21), D(2026, 12, 27), "Medical wording first; done before the store build."),
    ]),
    ("9. Legal & compliance", [
        ("Placeholder terms, privacy policy, AI-training consent (DPDP)", "dev", D(2026, 12, 2), D(2026, 12, 8), "Drafted as placeholders for QI Spine Legal."),
        ("QI Spine Legal review & final wording", "it", D(2026, 12, 9), D(2026, 12, 23), ""),
        ("◆", "Legal & security sign-off", D(2027, 1, 2), ""),
    ]),
    ("10. Launch & rollout", [
        ("On-duty physio rota 8am–8pm + alert drill", "centres", D(2026, 12, 21), D(2026, 12, 30), ""),
        ("Centre staff training (invites, portal, alerts)", "centres", D(2026, 12, 28), D(2026, 12, 31), ""),
        ("Pilot at 1-2 centres with real patients", "centres", D(2026, 12, 28), D(2027, 1, 2), ""),
        ("◆", "GO-LIVE: all QI Spine centres + direct sign-up", GO_LIVE, "Mon 4 Jan 2027."),
        ("Hypercare: fast fixes, daily report to management", "lead", D(2027, 1, 4), D(2027, 1, 29), ""),
        ("First update: fixes from the pilot and hypercare", "dev", D(2027, 1, 4), D(2027, 1, 15), ""),
        ("Phase 2 planning: admin dashboard, payments, QI Spine software", "lead", D(2027, 1, 18), D(2027, 1, 29), ""),
    ]),
]

# Sprint detail pages (same layout as the old module pages).
MODULES = [
    ("S0", "Set-up & design", "Project Head + AI · all surfaces", D(2026, 12, 1), D(2026, 12, 5), [
        ("Architecture & security", "AWS Mumbai design, encryption plan (hybrid post-quantum key exchange, AES-256), roles and access rules, audit log design.", "Written down and approved by the Project Head."),
        ("Design system", "QI Spine colours and fonts, light and dark themes, desktop and app layouts, right-to-left support.", "One sample screen looks right in all 4 combinations."),
        ("Mockups", "Every launch screen for the patient app and clinic platform.", "Approved on 8 Dec."),
        ("Questionnaire & exercise sheet", "Our own interactive questionnaire; sheet template and the first exercises.", "Tested by the testers on 5 Dec."),
    ]),
    ("S1", "Foundations & first-time experience", "Both surfaces", D(2026, 12, 7), D(2026, 12, 12), [
        ("Cloud & pipeline", "AWS Mumbai live: servers, database, encrypted storage, firewall, backups. Every change is tested and scanned automatically.", "A backup restore has been tested."),
        ("Sign-in & roles", "Patients: mobile number + OTP. Staff: email + second step. Roles: patient, kin, physio, centre manager.", "Each role sees only what it should."),
        ("Invite & consent", "The physio sends an invite by SMS or WhatsApp. Sign-up has two separate tick boxes: Terms and conditions, AI training consent.", "Consent is recorded with time and version."),
        ("Interactive questionnaire", "A conversation, one question per screen, tap answers, body map, progress feel. Results go to the clinic.", "A 60+ tester finishes it without help in under 5 minutes."),
    ]),
    ("S2", "The exercise loop", "Both surfaces", D(2026, 12, 14), D(2026, 12, 19), [
        ("Plan assignment", "The doctor reviews the questionnaire and assigns exercises from the 60-exercise library.", "A plan is assigned in under 2 minutes."),
        ("Camera session", "Per-exercise placement box, phone-stand tilt check, voice-first coaching, giant rep and colour cues, praise for good form.", "A full session runs on a low-end Android phone."),
        ("Check-in & progress", "One-tap 'how did that feel', pain score, weekly goal and streak, personal bests, Form Mastery levels.", "The progress screen shows this week and last week."),
        ("Session video", "Each session is compressed on the phone and uploaded; the physio can replay it.", "A 10-minute session uploads on 4G."),
    ]),
    ("S3", "Care, safety, family & rewards", "Both surfaces", D(2026, 12, 21), D(2026, 12, 27), [
        ("Chat & video visits", "Instant chat with the care team; in-app video visits with a waiting room.", "A message arrives in under 2 seconds."),
        ("Pain alert", "Signs of pain (a hand to the sore area, sudden stop, smaller reps, shaking, 'It hurts' button or voice). The app asks 'Alert my clinic?'. The centre physio gets it first, then the central team after 60 s, by video call or phone call. Outside 8am–8pm it shows the emergency message.", "An alert reaches a physio in under 10 seconds."),
        ("Kynex Kin", "The patient adds kin → the kin enters an OTP → the patient approves. Kin can view, cheer, send video messages, join kin challenges and watch live when allowed.", "The patient can remove kin access instantly."),
        ("Rewards", "Streaks, badges, Form Mastery, personal bests, pain-free days, recovery chapters, Recovery Body, AI Life Goal scenes, recovery certificate.", "Every reward is triggered correctly in a scripted test."),
        ("Languages & store build", "8 languages reviewed; store listings, screenshots and the store build with every feature.", "The store build passes our own checklist on 27 Dec."),
    ]),
    ("S4", "Freeze, store review, security & pilot", "Both surfaces", D(2026, 12, 28), D(2027, 1, 2), [
        ("Store submission", "Submitted on 28 Dec with every launch feature. Fixes and resubmission if a store asks.", "Approved on both stores by 2 Jan."),
        ("Security", "External penetration test; all high-severity issues fixed (fix builds go to the stores as updates).", "No high-severity issues open on 2 Jan."),
        ("Pilot", "1-2 centres with real patients and the on-duty physio rota.", "The go / no-go decision on 2 Jan."),
        ("Fixes only", "No new features after 28 Dec; only fixes from tests, the store review, the pilot and the security test.", "Every fix is retested on a test day."),
    ]),
]

ROLES = [
    ("Project Head: product owner and builder", "lead",
     ["Only point of contact with management; sends a WhatsApp update for every significant change",
      "Builds the patient app and clinic platform with AI coding assistants",
      "Owns the camera engine, the architecture and security",
      "Runs the Wednesday and Saturday test days and sets priorities",
      "Approves every design, content item and release",
      "Runs the AI video pipeline for the exercise videos"]),
    ("Management (sponsor)", "centres",
     ["Approves this plan in the first week",
      "Gets accounts, people and the security test moving (see Decisions)",
      "Takes the go / no-go decision on 2 Jan with the Project Head"]),
    ("Testers (1-2)", "qa",
     ["Follow the checklist on every test day (Wednesday and Saturday)",
      "Test on a low-end Android phone, an iPhone and a laptop",
      "Report problems the same day, with a screenshot"]),
    ("Clinical team", "physio",
     ["Approve the red-flag list, pain-alert rules and outcome measures",
      "Review and sign off the exercise sheet in batches (about 1-2 hours a day)",
      "Staff the on-duty rota 8am–8pm and answer alerts and chats"]),
    ("QI Spine IT & Legal", "it",
     ["Open the D-U-N-S, store, AWS, video, SMS and WhatsApp accounts in the company's name",
      "Book the penetration test",
      "Legal: turn the placeholder terms, privacy policy and AI-training consent into final wording"]),
    ("Language reviewers", "ux",
     ["One native speaker per language checks the text and voice lines",
      "Medical wording first"]),
    ("Centres", "centres",
     ["Run the pilot at 1-2 centres",
      "Invite patients and give first-line help"]),
]

RACI_ROLES = ["Project Head", "Management", "Build (PH + AI)", "Testers", "Clinical", "IT / Legal", "Lang. reviewers", "Centres"]
RACI = [
    ("Scope, priorities & reporting", "A/R", "C", "-", "I", "C", "I", "-", "I"),
    ("Design & mockups", "A/R", "I", "R", "C", "C", "-", "-", "C"),
    ("Patient app & clinic platform", "A", "I", "R", "C", "C", "-", "-", "-"),
    ("Camera engine & pain detection", "A/R", "I", "R", "C", "C", "-", "-", "-"),
    ("Architecture & security", "A/R", "I", "R", "C", "-", "C", "-", "-"),
    ("Accounts & integrations", "A", "C", "C", "-", "-", "R", "-", "-"),
    ("Clinical content & exercise sheet", "A", "I", "R", "-", "R", "-", "-", "-"),
    ("Languages & voice", "A", "I", "R", "C", "C", "-", "R", "C"),
    ("Testing", "A", "I", "C", "R", "C", "-", "-", "-"),
    ("Legal & consent", "A", "I", "C", "-", "-", "R", "-", "-"),
    ("Pilot, training & rollout", "A/R", "C", "C", "C", "R", "-", "-", "R"),
    ("Go / no-go & release", "A/R", "C", "C", "C", "C", "C", "-", "I"),
]

RISKS = [
    ("Five weeks for two full platforms", "High",
     "One-week sprints, tests twice a week, every feature finished by 27 Dec and a strict freeze on 28 Dec. Scope is fixed; any new idea goes to the first update."),
    ("One builder (single point of failure)", "High",
     "AI coding assistants do most of the build; every change is in GitHub with automatic tests. Testers join from 5 Dec."),
    ("Store approval over Christmas", "High",
     "Submit on 28 Dec with every feature, ask Apple for an expedited review, and test the store builds internally from 14 Dec so review issues are found early. If a store is late, patients use the web app link on 4 Jan."),
    ("D-U-N-S / store / WhatsApp / SMS accounts slow to open", "High",
     "Applications this week. WhatsApp templates and SMS DLT can take days; push notifications cover reminders until then."),
    ("Clinical sign-off capacity", "High",
     "Named physios give about 1-2 hours a day from 9 Dec; batches of 20 exercises."),
    ("Pain detection false alarms", "Medium",
     "The patient always confirms before the clinic is alerted; rules tuned in the pilot."),
    ("Penetration test vendor availability in Christmas week", "Medium",
     "Book this week; automatic security scans run on every change in the meantime."),
    ("Quality of 8 languages, including Arabic", "Medium",
     "AI translation plus a native reviewer per language. English and Hindi are the must-haves on 4 Jan."),
    ("Rota for 8am–8pm instant replies", "Medium",
     "Named team and an alert drill before the pilot."),
    ("Camera speed on low-end Android phones", "Medium",
     "Tested on every test day on a low-end phone."),
]

DECISIONS = [
    "Approve plan v3: go-live Mon 4 Jan 2027 with the patient app and clinic platform; admin dashboard, payments and QI Spine integration after launch",
    "Start the D-U-N-S, Google Play, Apple, AWS (Mumbai), video, SMS (DLT) and WhatsApp template requests this week",
    "Book a penetration test for 28-31 Dec",
    "Name 1-2 physios for clinical sign-off (about 1-2 hours a day) and the 8am–8pm on-duty team",
    "Name a QI Spine Legal contact to finalise the terms, privacy policy and AI-training consent by 23 Dec",
    "Choose the 1-2 pilot centres for 28 Dec – 2 Jan",
    "Name one native-speaker reviewer for each of the 8 languages",
]

TARGETS = [
    ("Go-live", "Patient app and clinic platform live on Mon 4 Jan 2027, on Android, iPhone, tablet and web"),
    ("Ease of use", "A 60+ patient finishes sign-up and the questionnaire without help in under 5 minutes"),
    ("Speed", "A doctor assigns a plan in under 2 minutes"),
    ("Safety", "Every pain alert reaches a physio in under 10 seconds; answered within 60 seconds (8am–8pm)"),
    ("Chat", "Messages are delivered in under 2 seconds; replied to within minutes during on-duty hours"),
    ("Quality", "99.5%+ crash-free sessions in the pilot; no high-severity security issues open"),
    ("Adherence", "60%+ of patients exercise at least 3 times a week in January"),
]

ASSUMPTIONS = [
    "Kickoff Tue 1 Dec 2026; go-live Mon 4 Jan 2027 (first working day after New Year); hypercare to 29 Jan",
    "Build: the Project Head with AI coding assistants; 1-2 testers from 5 Dec",
    "One-week sprints; testing every Wednesday and Saturday from Sat 5 Dec",
    "Every surface ships with both a desktop layout and an app layout, in light and dark themes",
    "The store apps wrap the Kynex web app (one code base for Android, iPhone, tablet and web)",
    "Hosting on AWS Mumbai; Replit is used only as a test area; a separate VPS runs automations and holds no patient data",
    "Video calls, SMS and WhatsApp use ready-made services; WhatsApp uses QI Spine's existing number",
    "Our own questionnaire and temporary plan rules are used until QI Spine's questionnaire and data arrive",
    "Exercise videos are made by the Project Head's AI video pipeline",
    "Terms and consent are placeholders until QI Spine Legal finalises them",
    "Not in this launch: admin dashboard, payments, QI Spine software integration",
]


def build() -> dict:
    weeks = []
    for w in range(1, WEEKS + 1):
        s = week_start(w)
        hol = [n for d, n in HOLIDAYS if s <= d < s + dt.timedelta(days=7)]
        weeks.append({"w": w - 1, "start": s.isoformat(), "label": f"W{w}", "date": s.strftime("%d %b"),
                      "month": s.strftime("%b %Y"), "holidays": hol, "light": LIGHT_WEEKS.get(w, "")})
    ws_out = []
    for name, items in WORKSTREAMS:
        tasks = []
        for it in items:
            if it[0] == "◆":
                _, n, d, detail = it
                tasks.append({"kind": "ms", "name": n, "date": d.isoformat(), "dateLabel": d.strftime("%a %d %b %Y"),
                              "start": wpos(d), "end": wpos(d), "wk": (d - START).days // 7 + 1, "team": "lead", "detail": detail})
            elif it[0] == "⋯":
                _, n, dates, detail, team = it
                tasks.append({"kind": "multi", "name": n, "dates": [d.isoformat() for d in dates], "team": team,
                              "start": wpos(dates[0]), "end": wpos(dates[-1]) + 1 / 7, "detail": detail})
            else:
                n, team, s, e, detail = it
                tasks.append({"kind": "task", "name": n, "team": team, "start": wpos(s), "end": wpos(e) + 1 / 7, "detail": detail,
                              "contingency": n.startswith("Contingency"), "from": s.strftime("%d %b"), "to": e.strftime("%d %b")})
        ws_out.append({"name": name, "tasks": tasks})
    modules = [{"id": i, "name": n, "track": tr, "from": s.strftime("%a %d %b"), "to": e.strftime("%a %d %b"),
                "components": [{"name": c, "what": w, "done": dn} for c, w, dn in comps]}
               for i, n, tr, s, e, comps in MODULES]
    return {
        "version": VERSION, "start": START.isoformat(),
        "kickoffLabel": KICKOFF.strftime("%a %d %b %Y"), "goLiveLabel": GO_LIVE.strftime("%a %d %b %Y"),
        "freezeLabel": FREEZE.strftime("%a %d %b %Y"), "hyperLabel": HYPERCARE_END.strftime("%a %d %b %Y"),
        "teams": TEAMS, "weeks": weeks, "workstreams": ws_out, "modules": modules,
        "holidays": [{"date": d.isoformat(), "label": d.strftime("%a %d %b %Y"), "name": n} for d, n in HOLIDAYS],
        "roles": [{"title": t, "team": k, "duties": dd} for t, k, dd in ROLES],
        "raciRoles": RACI_ROLES, "raci": [list(r) for r in RACI],
        "risks": [{"risk": r, "level": l, "mitigation": m} for r, l, m in RISKS],
        "decisions": DECISIONS, "targets": [{"area": a, "target": t} for a, t in TARGETS],
        "assumptions": ASSUMPTIONS,
    }
