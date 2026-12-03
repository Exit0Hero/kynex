from screens_common import *
from onb_parts import phone_field, wa_tick, country_list, consent_b, btn, pin_dots, keypad, lock_tile, PIN_PROMPT_TITLE, PIN_PROMPT_TEXT, BIO_TITLE, BIO_TEXT, bio_tiles, bio_button, body_fields, ACTIVITY

G = "Onboarding"

# Night-to-sunrise backgrounds for the 6 questionnaire chapters (dark -> light)
CH = [
    ("dark", "radial-gradient(90% 35% at 50% 112%, rgba(255,120,0,.14), transparent 70%), linear-gradient(180deg,#071520,#0B1D2B)"),
    ("dark", "radial-gradient(95% 40% at 50% 110%, rgba(255,120,0,.24), transparent 70%), linear-gradient(180deg,#0B1D2B,#15304A)"),
    ("dark", "radial-gradient(100% 45% at 50% 108%, rgba(255,140,60,.38), transparent 70%), linear-gradient(180deg,#16304A,#36506A)"),
    ("light", "radial-gradient(110% 50% at 50% 105%, rgba(255,170,100,.55), transparent 70%), linear-gradient(180deg,#DCD3CB,#F2E2D0)"),
    ("light", "radial-gradient(120% 50% at 50% 100%, rgba(255,190,130,.45), transparent 70%), linear-gradient(180deg,#F1E6DA,#F8EEE2)"),
    ("light", None),
]
NAMES = ["Hello", "Where it hurts", "Safety check", "Daily life", "Health story", "Your goal"]


def chap(i):
    pr = "".join(f'<i class="{"on" if k <= i else ""}"></i>' for k in range(6))
    return (f'<div class="row between" style="height:52px"><div class="tb-back" style="width:40px;height:40px">{ic("back", 20)}</div>'
            f'<div style="text-align:center"><div class="eyebrow" style="font-size:11px">Chapter {i+1} of 6</div><div class="h3" style="font-size:15px">{NAMES[i]}</div></div>'
            f'<div class="tiny muted" style="width:40px;text-align:right;font-weight:600">Save</div></div><div class="prog" style="margin:6px 0 18px">{pr}</div>')


def qscreen(i, inner):
    th, bg = CH[i]
    return screen(f'<div class="body full">{chap(i)}{inner}</div>', th, bg=bg)


def kyn(text):
    return f'<div class="row top" style="gap:10px"><div class="orb" style="width:34px;height:34px"></div><div class="bubble">{text}</div></div>'


# a. Welcome (dark)
add("O1", G, "a · Welcome", "Dark, premium first impression. The realistic 3D anatomy model glows behind the promise. Shown in the phone's language if we support it, otherwise English (language chip top right).",
    screen(f'''<div class="body full" style="padding:0">
<div style="position:absolute;right:-60px;top:40px;opacity:.9">{body("hero34", 640, "filter:drop-shadow(0 0 40px rgba(255,138,31,.35))")}</div>
<div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(8,22,32,0) 30%,rgba(8,22,32,.85) 62%,#081620 78%)"></div>
<div style="position:absolute;top:14px;right:20px" class="chip">{ic("globe", 18)} English</div>
<div style="position:absolute;left:24px;right:24px;bottom:34px" class="stack s20">
  <div class="row" style="gap:10px"><div style="width:40px;height:40px;border-radius:12px;background:linear-gradient(135deg,#FFB15C,#FF7800);display:grid;place-items:center;font-weight:800;color:#0B2233;font-size:20px">K</div>
  <div><div style="font-weight:800;font-size:22px;letter-spacing:-.03em">Kynex</div><div class="tiny muted" style="font-weight:600;margin-top:-2px">by QI Spine</div></div></div>
  <div class="h1" style="font-size:36px">Your physio,<br>with you at every<br>exercise.</div>
  <div class="muted" style="font-size:16px">Guided by your camera. Checked by QI Spine experts. Built around the life you want back.</div>
  <div class="btn">Get started</div>
  <div class="tiny muted" style="text-align:center">Already have an account? <b style="color:#FFB15C">Sign in</b></div>
</div></div>''', "dark"))

# b. Mobile (2 Dec: country code with flag + WhatsApp tick)
add("O2", G, "b · Mobile number", "Country code (flag and code, +91 by default) beside the number. Under it, an optional 'Allow updates on WhatsApp' tick, unticked until the person chooses.",
    screen(f"""<div class="body full">{topbar(back=True, right=None)}
<div class="stack s20" style="margin-top:8px"><div class="eyebrow">Step 1 of 4</div><div class="h1">What's your<br>mobile number?</div>
<div class="muted">We'll send you a 6-digit code to sign in. No password to remember.</div>
<div>{phone_field()}{wa_tick(False)}</div></div>
<div style="flex:1"></div><div class="btn">Send code</div>
<div class="tiny muted" style="text-align:center;margin-top:12px">{ic("lock", 14, style="display:inline;vertical-align:-2px")} Your number is only used to sign in and reach you.</div></div>""", "light"))

add("O2b", G, "b · Choose country code", "Tapping the flag opens the list: India first, then the Gulf countries, then everyone else. Search by name or code.",
    screen(f"""<div class="body full" style="opacity:.45">{topbar(back=True, right=None)}<div class="h1" style="margin-top:8px">What's your<br>mobile number?</div></div>
<div class="scrim"></div><div class="sheet" style="top:110px"><div class="grab"></div><div class="h2" style="margin-bottom:12px">Country code</div>
<div class="field focus" style="padding:11px 16px"><div class="v" style="font-size:15px">{ic("search", 18)} <span class="ph2">Search country or code</span></div></div>
<div style="margin-top:6px">{country_list(8)}</div></div>""", "light"))

# b. OTP
add("O3", G, "b · Enter code", "The code is read automatically from the SMS on Android. Resend timer, change-number link.",
    screen(f'''<div class="body full">{topbar(back=True, right=None)}
<div class="stack s20" style="margin-top:8px"><div class="eyebrow">Step 1 of 4</div><div class="h1">Enter the code</div>
<div class="muted">Sent to +91 98200 41173 · <b style="color:#B84A00">Change</b></div>
<div class="row" style="gap:9px">{"".join(f'<div class="field {"focus" if k==4 else ""}" style="width:50px;height:62px;padding:0;display:grid;place-items:center;font-size:26px;font-weight:600">{d}</div>' for k, d in enumerate(["4","8","1","9","",""]))}</div>
<div class="row small muted" style="gap:8px">{ic("clock", 16)} Reading your SMS automatically… Resend in 0:24</div></div>
<div style="flex:1"></div><div class="btn" style="opacity:.45">Verify</div></div>''', "light"))

# e. Consent (2 Dec: option B chosen, one card, Continue only when both ticked)
add("O4", G, "e · Consent", "Option A: one card, three short tick boxes (Terms, accurate details, AI consent, all required) and a one-line disclaimer with Read more. Continue stays grey until all three are ticked.",
    screen(f"""<div class="body full">{topbar(back=True, right=None)}
<div style="margin-top:6px"><div class="eyebrow">Step 2 of 4</div><div class="h1" style="margin:8px 0 16px">Before we begin</div>{consent_b()}</div>
<div style="flex:1"></div>{btn(True)}</div>""", "light"))

# c. Profile (self sign-up)
add("O5", G, "c · Profile", "Full name, date of birth (age worked out), gender (Male / Female), optional email, and one location field with Google suggestions plus 'Use my current location'.",
    screen(f'''<div class="body full">{topbar(back=True, right=None)}
<div class="stack s10" style="margin-top:4px"><div class="eyebrow">Step 3 of 4</div><div class="h1" style="font-size:28px">Tell us about you</div>
<div class="field"><label>Full name</label><div class="v">Rahul Mehta</div></div>
<div class="field"><label>Date of birth</label><div class="v">14 March 1985 <span class="pill" style="margin-left:auto">41 years</span></div></div>
<div><div class="tiny muted" style="font-weight:600;margin:0 0 6px 4px">Gender</div><div class="seg"><span class="on">Male</span><span>Female</span></div></div>
<div class="field"><label>Email <span style="font-weight:500">(optional)</span></label><div class="v ph2">For reports and receipts</div></div>
<div class="field focus"><label>Where do you live?</label><div class="v ph2">{ic("pin", 18, style="color:#B84A00")} Enter your city, state or PIN code</div></div>
<div class="row small" style="gap:8px;font-weight:600;color:#B84A00;padding-left:4px">{ic("locate", 18)} Use my current location</div></div>
<div style="flex:1"></div><div class="btn">Continue</div></div>''', "light"))

# c. Location search
add("O6", G, "c · Location search", "Typing 'Banar' finds Varanasi (Banaras). City, state or PIN all work. We store city and state only, not the full address.",
    screen(f'''<div class="body full">{topbar("Where do you live?", back=True, right=None)}
<div class="field focus"><div class="v">{ic("search", 18)} Banar<span style="border-right:2px solid #FF7800;height:22px"></span><span style="margin-left:auto">{ic("x", 18)}</span></div></div>
<div class="card" style="margin-top:12px;padding:6px 16px">
<div class="li">{ic("locate", 20, style="color:#B84A00")}<div><div class="h3" style="font-size:15px">Use my current location</div><div class="tiny muted">Only your city is saved</div></div></div>
<div class="li">{ic("pin", 20)}<div><div class="h3" style="font-size:15px"><b>Banar</b>as (Varanasi)</div><div class="tiny muted">Uttar Pradesh, India</div></div></div>
<div class="li">{ic("pin", 20)}<div><div class="h3" style="font-size:15px"><b>Banar</b>as Hindu University</div><div class="tiny muted">Varanasi, Uttar Pradesh</div></div></div>
<div class="li">{ic("pin", 20)}<div><div class="h3" style="font-size:15px"><b>Banar</b>ipara</div><div class="tiny muted">Kerala, India</div></div></div></div>
<div class="tiny muted" style="margin-top:12px;text-align:center">Powered by Google</div></div>''', "light"))

# d. Language sheet (Hyderabad example)
add("O7", G, "d · Language", "Slides up with a soft gradient. English, Hindi, plus the local language when we support it (Hyderabad: Telugu). Changeable later in Settings.",
    screen(f'''<div class="body full" style="opacity:.5">{topbar(back=True, right=None)}<div class="h1" style="font-size:28px">Tell us about you</div>
<div class="field" style="margin-top:14px"><label>Where do you live?</label><div class="v">{ic("pin", 18)} Hyderabad, Telangana</div></div></div>
<div class="scrim" style="background:linear-gradient(180deg,rgba(255,217,181,.2),rgba(11,34,51,.45))"></div>
<div class="sheet" style="background:radial-gradient(120% 60% at 100% 0%,#FFE9D2,transparent 60%),#fff"><div class="grab"></div>
<div class="eyebrow">Step 4 of 4</div><div class="h2" style="margin:6px 0 4px">Which language suits you best?</div>
<div class="small muted" style="margin-bottom:16px">Based on Hyderabad, Telangana</div>
<div class="stack s10">
<div class="card row" style="padding:16px;border:2px solid #FF7800;background:#FFF6EC"><div style="flex:1"><div class="h3">తెలుగు</div><div class="tiny muted">Telugu</div></div><div class="tick on" style="border-radius:50%">{ic("check", 16, 3)}</div></div>
<div class="card row" style="padding:16px"><div style="flex:1"><div class="h3">हिन्दी</div><div class="tiny muted">Hindi</div></div><div class="tick" style="border-radius:50%"></div></div>
<div class="card row" style="padding:16px"><div style="flex:1"><div class="h3">English</div><div class="tiny muted">English</div></div><div class="tick" style="border-radius:50%"></div></div></div>
<div class="btn" style="margin-top:18px">Continue in Telugu</div><div class="tiny muted" style="text-align:center;margin-top:10px">You can change this any time in Settings</div></div>''', "light"))

# Centre invite pre-filled
add("O8", G, "c · Profile, pre-filled", "Patients invited by a centre: name, date of birth and gender arrive from the clinic. They only confirm (and can correct).",
    screen(f'''<div class="body full">{topbar(back=True, right=None)}
<div class="card navy row" style="padding:14px 16px;margin-top:4px">{person(44, 1)}<div><div class="tiny" style="color:#FFB15C;font-weight:700">Invited by QI Spine Andheri</div><div class="h3" style="font-size:15px">Dr. Anita Rao, your physio</div></div></div>
<div class="h1" style="font-size:26px;margin:18px 0 12px">Please confirm your details</div>
<div class="stack s10">
<div class="field"><label>Full name</label><div class="v">Priya Sharma {ic("check", 18, 2.4, cls="ok")}</div></div>
<div class="field"><label>Date of birth</label><div class="v">2 July 1968 <span class="pill">58 years</span>{ic("check", 18, 2.4, cls="ok")}</div></div>
<div class="field"><label>Gender</label><div class="v">Female {ic("check", 18, 2.4, cls="ok")}</div></div>
<div class="field"><label>Where do you live?</label><div class="v">Andheri East, Mumbai {ic("check", 18, 2.4, cls="ok")}</div></div>
<div class="field"><label>Email <span style="font-weight:500">(optional)</span></label><div class="v ph2">Add email</div></div></div>
<div style="flex:1"></div><div class="btn">Confirm details</div><div class="btn ghost">Something's wrong? Edit</div></div>''', "light"))

# Guardian
add("O9", G, "c · Under 18", "Date of birth under 18: a parent or guardian completes consent and the questionnaire (DPDP rule).",
    screen(f'''<div class="body full">{topbar(back=True, right=None)}
<div class="tile b" style="width:64px;height:64px;border-radius:20px;margin-top:6px">{ic("family", 30)}</div>
<div class="h1" style="font-size:27px;margin:16px 0 8px">A parent or guardian<br>helps from here</div>
<div class="muted">Aarav is 15. Indian law asks a parent or guardian to give consent and answer the health questions.</div>
<div class="stack s10" style="margin-top:18px">
<div class="field"><label>Guardian's full name</label><div class="v">Neha Kulkarni</div></div>
<div class="field"><label>Relationship</label><div class="v">Mother {ic("down", 16, style="margin-left:auto")}</div></div>
<div class="field focus"><label>Guardian's mobile</label><div class="v">+91 98676 2</div></div></div>
<div style="flex:1"></div><div class="btn">Send code to guardian</div></div>''', "light"))

# f. Questionnaire chapters (night -> sunrise)

def _dots(k):
    return "".join('<i style="width:7px;height:7px;border-radius:50%%;background:#FF7800;opacity:%.2f"></i>' % (.25 + .19 * j) for j in range(k + 1))


FC = "".join('<div class="chip %s" style="justify-content:space-between;height:50px">%s<span class="row" style="gap:3px">%s</span></div>' % ("on" if k == 2 else "", t, _dots(k))
             for k, t in enumerate(["No difficulty", "A little hard", "Quite hard", "Very hard", "I can't do it"]))

goals = [("temple", "Walk to the temple", "Every morning, without stopping"), ("plane", "Travel without pain", "Long flights and train journeys"),
         ("ball", "Play cricket with my son", "A full Sunday match"), ("briefcase", "Work a full day", "Sit through meetings, drive home"),
         ("mountain", "Trek again", "Sinhagad by spring"), ("bed", "Sleep through the night", "Wake up without stiffness")]
# g. Finish + sparkle
def sparkles(n=46, seed=3):
    import random
    rnd = random.Random(seed)
    out = ""
    for _ in range(n):
        x, y, s = rnd.uniform(0, 390), rnd.uniform(60, 800), rnd.uniform(6, 22)
        c = rnd.choice(["#FF7800", "#FFB15C", "#FFD9A8", "#ffffff"])
        out += f'<svg style="position:absolute;left:{x:.0f}px;top:{y:.0f}px;opacity:{rnd.uniform(.5,1):.2f}" width="{s:.0f}" height="{s:.0f}" viewBox="0 0 24 24"><path d="M12 0l2.6 9.4L24 12l-9.4 2.6L12 24l-2.6-9.4L0 12l9.4-2.6z" fill="{c}"/></svg>'
    return out


import onb_flow  # noqa: E402,F401  (dashboard, questionnaire, permissions)

# i. PIN: offered after permissions, before the tour
add("O11a", G, "i · Set up a PIN?", "On the dashboard, right after permissions. A 4-digit PIN opens the app quickly; sign-in itself is always mobile number and OTP. 'Not now' skips it (it stays in Account).",
    today().replace("</nav>", "</nav>" + f"""<div class="scrim"></div><div class="sheet"><div class="grab"></div>{lock_tile()}
<div class="h2" style="margin:14px 0 6px">{PIN_PROMPT_TITLE}</div><div class="small muted">{PIN_PROMPT_TEXT}</div>
<div class="btn" style="margin-top:20px">Set up PIN</div><div class="btn ghost" style="margin-top:4px">Not now</div></div>"""))


def pin_screen(title, sub, filled, extra=""):
    return screen(f"""<div class="body full">{topbar(back=True, right=None)}
<div style="text-align:center;margin-top:10px"><div style="display:flex;justify-content:center">{lock_tile(56)}</div><div class="h2" style="margin:16px 0 6px">{title}</div><div class="small muted">{sub}</div>
<div style="margin:30px 0 10px">{pin_dots(filled)}</div>{extra}</div><div style="flex:1"></div>{keypad()}</div>""", "light")


add("O11b", G, "i · Create PIN", "Any four digits the person likes, typed on a large keypad.", pin_screen("Create a 4-digit PIN", "You'll use it to open Kynex", 2))
add("O11c", G, "i · Confirm PIN", "Enter it again; if it matches, a short tick and fingerprint or face is offered.", pin_screen("Enter it again", "To make sure it's right", 4, '<div class="small" style="color:#0F7A4F;font-weight:600">PIN set</div>'))
add("O11c2", G, "i · Fingerprint or face", "Straight after the PIN is set: switch on fingerprint or face unlock, or skip. The PIN always works as the backup.",
    screen(f"""<div class="body full">{topbar(back=True, right=None)}<div style="text-align:center;margin-top:30px">{bio_tiles()}
<div class="h2" style="margin:22px 0 8px">{BIO_TITLE}</div><div class="small muted">{BIO_TEXT}</div></div>
<div style="flex:1"></div><div class="btn">Turn on</div><div class="btn ghost" style="margin-top:4px">Not now, use my PIN</div></div>""", "light"))
add("O11d", G, "Next time · Unlock", "Every time the app is opened afterwards: fingerprint or face first if switched on, the PIN otherwise. Forgot PIN signs in again with mobile number and OTP; after 5 wrong tries OTP is required.",
    screen(f"""<div class="body full"><div style="text-align:center;margin-top:30px">{person(72, 0, "#FF7800")}<div class="h2" style="margin:14px 0 4px">Welcome back, Rahul</div><div class="small muted">Enter your PIN</div>
<div style="margin:24px 0 10px">{pin_dots(1)}</div></div><div style="flex:1"></div>{keypad()}<div style="margin-top:12px">{bio_button()}</div>
<div class="small" style="text-align:center;margin-top:16px;font-weight:600;color:#B84A00">Forgot PIN? Sign in with OTP</div></div>""", "light"))

# h. Tutorial video
chs = [("star", "Form Mastery", "0:00"), ("cam", "Set up your camera space", "0:18"), ("kin", "Kynex Kin, your family", "0:36"), ("chat", "Chat and video visits", "0:52"), ("award", "Badges and your Life Goal", "1:08")]
# i. Guided tour: each bottom tab in turn
TOUR = [("Today", "Your plan for today", "Start your session here. Your streak, Form Mastery and Life Goal live on this screen too."),
        ("Progress", "See yourself improve", "Pain, movement and strength over time, on your 3D body."),
        ("Care", "Your care team", "Chat with your physio, book video visits, or get help fast."),
        ("Kin", "Bring your family in", "Invite family to cheer you on. You decide what they can see."),
        ("Learn", "Know your body", "Short reads and every exercise explained, in your language.")]
for k, (t, h, d) in enumerate(TOUR):
    x = 8 + k * 75
    tip_left = max(18, min(x - 80, 390 - 18 - 300))
    html = today(spot=t).replace("</nav>", "</nav>" + f'''<div class="spotring" style="left:{x+2}px;bottom:30px;width:70px;height:56px"></div>
<div class="tip" style="bottom:112px;--ax:{x+37-18}px"><div class="row between"><span class="eyebrow" style="color:#B84A00">{k+1} of 5</span><span class="small muted" style="font-weight:600">Skip tour</span></div>
<div class="h2" style="margin:8px 0 6px">{h}</div><div class="small muted">{d}</div>
<div class="row between" style="margin-top:14px"><div class="dots">{"".join(f'<i class="{"on" if j==k else ""}"></i>' for j in range(5))}</div><div class="btn sm">{"Next" if k < 4 else "Got it"}</div></div></div>''')
    add(f"O{13+k}", G, f"j · Tour {k+1} of 5, {t}", f"First visit to the dashboard: the {t} button lights up with a one-line explanation. Next moves to the next button.", html)

add("O18", G, "j · Tour done", "The account button (top right) is shown last, then the first session is one tap away.",
    today().replace("</nav>", "</nav>" + '''<div class="spotring" style="right:18px;top:62px;width:50px;height:50px;border-radius:50%"></div>
<div class="tip up" style="top:126px;--ax:330px"><div class="h2" style="margin-bottom:6px">Your account</div><div class="small muted">Profile, language, dark mode, privacy and the tutorial again. Tap your photo any time.</div>
<div class="btn" style="margin-top:14px">Start my first session</div></div>''').replace('.tip:after', '.tip:after'))
