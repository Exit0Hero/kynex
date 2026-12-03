from wide_base import *  # noqa: F401,F403
from screens_onb import CH, NAMES, goals, kyn, sparkles, FC
from onb_parts import phone_field, wa_tick, country_list, consent_b, btn, pin_dots, keypad, lock_tile, PIN_PROMPT_TITLE, PIN_PROMPT_TEXT, BIO_TITLE, BIO_TEXT, bio_tiles, bio_button, body_fields, ACTIVITY  # noqa: F401

G = "Onboarding"
STEPS = ["Mobile number", "Privacy", "About you", "Language"]


def art(step, img="front", text=None):
    """Left panel for the light sign-up steps: warm glow, 3D body, step list."""
    lst = "".join(
        f'<div class="row" style="gap:12px;opacity:{1 if k <= step else .45}"><div style="width:30px;height:30px;border-radius:50%;display:grid;place-items:center;font-size:13px;font-weight:700;'
        f'{"background:#FF7800;color:#0B2233" if k < step else ("background:#0B2233;color:#fff" if k == step else "border:1.5px solid #C9C3B5")}">'
        f'{ic("check", 15, 3) if k < step else k + 1}</div><span style="font-weight:{700 if k == step else 500}">{t}</span></div>' for k, t in enumerate(STEPS))
    text = text or "Your physio, with you at every exercise."
    return (f'<div class="art" style="background:radial-gradient(70% 60% at 70% 45%,rgba(255,177,92,.45),transparent 70%),linear-gradient(160deg,#FFF6EC,#F6E7D6)">'
            f'<div style="position:absolute;left:44px;top:36px">{logo()}</div>'
            f'<div class="hide-port" style="position:absolute;right:30px;bottom:-30px">{body(img, 760, "opacity:.95")}</div>'
            f'<div class="hide-port" style="position:absolute;left:44px;bottom:48px;width:250px"><div class="stack s20">{lst}</div>'
            f'<div style="font-size:22px;font-weight:700;letter-spacing:-.02em;line-height:1.25;margin-top:34px">{text}</div></div></div>')


def form(inner):
    return f'<div class="form"><div class="inner">{inner}</div></div>'


def split(step, inner, img="front", text=None):
    return wfull(f'<div class="split">{art(step, img, text)}{form(inner)}</div>')


# a. Welcome
wadd("WO1", G, "a · Welcome", "Dark, premium first impression across the whole window. The 3D anatomy model glows on the right; promise and buttons on the left. Language chip top right, in the computer's language if we support it.",
     wfull(f'''<div style="position:absolute;right:6%;top:-40px">{body("hero34", 1000, "filter:drop-shadow(0 0 60px rgba(255,138,31,.35))")}</div>
<div style="position:absolute;inset:0;background:linear-gradient(90deg,#081620 30%,rgba(8,22,32,.6) 55%,rgba(8,22,32,0) 75%)"></div>
<div style="position:absolute;top:30px;left:56px">{logo(True)}</div><div class="chip" style="position:absolute;top:28px;right:40px">{ic("globe", 18)} English</div>
<div style="position:absolute;left:56px;top:50%;transform:translateY(-50%);width:520px" class="stack s20">
<div class="eyebrow" style="color:#FFB15C">Physiotherapy at home</div>
<div class="h1" style="font-size:54px;line-height:1.05">Your physio,<br>with you at every<br>exercise.</div>
<div class="muted" style="font-size:18px;max-width:440px">Guided by your camera. Checked by QI Spine experts. Built around the life you want back.</div>
<div class="row" style="gap:14px;margin-top:8px"><div class="btn" style="width:220px">Get started</div><div class="btn sec" style="width:150px">Sign in</div></div>
<div class="row tiny muted" style="gap:18px;margin-top:10px"><span class="row" style="gap:6px">{ic("shield", 15)} Data stays in India</span><span class="row" style="gap:6px">{ic("users", 15)} 15 years of QI Spine care</span></div></div>''', "dark"))

wadd("WO2", G, "b · Mobile number", "Country code with flag (+91 by default) beside the number; under it the optional 'Allow updates on WhatsApp' tick, unticked until chosen.",
     split(0, f"""<div class="tb-back" style="margin-bottom:26px">{ic("back", 22)}</div><div class="eyebrow">Step 1 of 4</div><div class="h1" style="margin:8px 0 10px">What's your mobile number?</div>
<div class="muted">We'll send you a 6-digit code to sign in. No password to remember.</div>
<div style="margin-top:26px">{phone_field()}{wa_tick(False)}</div>
<div class="btn" style="margin-top:26px">Send code</div><div class="tiny muted" style="text-align:center;margin-top:14px">{ic("lock", 14, style="display:inline;vertical-align:-2px")} Your number is only used to sign in and reach you.</div>"""))

wadd("WO2b", G, "b · Choose country code", "On PC and tablet the code opens as a dropdown under the field, with search. India first, then the Gulf countries.",
     split(0, f"""<div class="tb-back" style="margin-bottom:26px">{ic("back", 22)}</div><div class="eyebrow">Step 1 of 4</div><div class="h1" style="margin:8px 0 10px">What's your mobile number?</div>
<div class="muted">We'll send you a 6-digit code to sign in. No password to remember.</div>
<div style="margin-top:26px;position:relative">{phone_field(open_=True, num='<span class="ph2">Mobile number</span>')}
<div class="card" style="position:absolute;left:0;width:340px;top:72px;padding:8px 16px;z-index:5;box-shadow:0 20px 40px -10px rgba(11,34,51,.3)"><div class="field" style="padding:9px 14px"><div class="v" style="font-size:14.5px">{ic("search", 16)} <span class="ph2">Search country or code</span></div></div>{country_list(5)}</div></div>
<div class="btn" style="margin-top:26px;opacity:.45">Send code</div>"""))

wadd("WO3", G, "b · Enter code", "Six boxes, typed or pasted. On a computer the code is typed; on Android tablets it is read from the SMS automatically.",
     split(0, f'''<div class="tb-back" style="margin-bottom:26px">{ic("back", 22)}</div><div class="eyebrow">Step 1 of 4</div><div class="h1" style="margin:8px 0 10px">Enter the code</div>
<div class="muted">Sent to +91 98200 41173 · <b style="color:#B84A00">Change</b></div>
<div class="row" style="gap:10px;margin-top:26px">{"".join(f'<div class="field {"focus" if k == 4 else ""}" style="width:62px;height:70px;padding:0;display:grid;place-items:center;font-size:28px;font-weight:600">{d}</div>' for k, d in enumerate(["4", "8", "1", "9", "", ""]))}</div>
<div class="row small muted" style="gap:8px;margin-top:16px">{ic("clock", 16)} Resend in 0:24</div><div class="btn" style="margin-top:26px;opacity:.45">Verify</div>'''))

wadd("WO4", G, "e · Consent", "Option A: one card, three short required tick boxes (Terms, accurate details, AI consent) and a one-line disclaimer. Continue stays grey until all three are ticked.",
     split(1, f"""<div class="eyebrow">Step 2 of 4</div><div class="h1" style="margin:8px 0 18px">Before we begin</div>
{consent_b()}<div style="margin-top:22px">{btn(True)}</div>""", "back"))

wadd("WO5", G, "c · Profile, with location search", "Name, date of birth (age worked out), gender, optional email. Typing in the location field opens Google suggestions underneath; 'Use my current location' is the first choice.",
     split(2, f'''<div class="eyebrow">Step 3 of 4</div><div class="h1" style="margin:8px 0 18px">Tell us about you</div>
<div class="stack s10"><div class="field"><label>Full name</label><div class="v">Rahul Mehta</div></div>
<div class="g2"><div class="field"><label>Date of birth</label><div class="v">14 Mar 1985 <span class="pill" style="margin-left:auto">41</span></div></div><div><div class="seg" style="height:62px;align-items:center"><span class="on">Male</span><span>Female</span></div></div></div>
<div class="field"><label>Email <span style="font-weight:500">(optional)</span></label><div class="v ph2">For reports and receipts</div></div>
<div style="position:relative"><div class="field focus"><label>Where do you live?</label><div class="v">{ic("search", 18)} Banar<span style="border-right:2px solid #FF7800;height:22px"></span></div></div>
<div class="card" style="position:absolute;left:0;right:0;top:74px;padding:4px 16px;z-index:5;box-shadow:0 20px 40px -10px rgba(11,34,51,.3)">
<div class="li" style="padding:10px 0">{ic("locate", 20, style="color:#B84A00")}<div class="h3" style="font-size:15px">Use my current location</div></div>
<div class="li" style="padding:10px 0">{ic("pin", 20)}<div><div class="h3" style="font-size:15px"><b>Banar</b>as (Varanasi)</div><div class="tiny muted">Uttar Pradesh, India</div></div></div>
<div class="li" style="padding:10px 0">{ic("pin", 20)}<div><div class="h3" style="font-size:15px"><b>Banar</b>as Hindu University</div><div class="tiny muted">Varanasi, Uttar Pradesh</div></div></div>
<div class="tiny muted" style="text-align:right;padding:6px 0">Powered by Google</div></div></div></div>
<div class="btn" style="margin-top:22px;opacity:.5">Continue</div>'''))

wadd("WO6", G, "d · Language", "A centred window instead of a bottom sheet: English, Hindi and the local language for the city (Hyderabad: Telugu).",
     wfull(f'''<div class="split">{art(3)}{form('<div class="h1">Tell us about you</div><div class="field" style="margin-top:20px"><label>Where do you live?</label><div class="v">Hyderabad, Telangana</div></div>')}</div>
<div class="wscrim" style="background:linear-gradient(180deg,rgba(255,217,181,.25),rgba(11,34,51,.5))"></div>
<div class="wmodal" style="width:520px;background:radial-gradient(120% 60% at 100% 0%,#FFE9D2,transparent 60%),#fff"><div class="eyebrow">Step 4 of 4</div><div class="h2" style="margin:6px 0 4px">Which language suits you best?</div>
<div class="small muted" style="margin-bottom:18px">Based on Hyderabad, Telangana</div><div class="stack s10">
<div class="card row" style="padding:16px;border:2px solid #FF7800;background:#FFF6EC"><div style="flex:1"><div class="h3">తెలుగు</div><div class="tiny muted">Telugu</div></div><div class="tick on" style="border-radius:50%">{ic("check", 16, 3)}</div></div>
<div class="card row" style="padding:16px"><div style="flex:1"><div class="h3">हिन्दी</div><div class="tiny muted">Hindi</div></div><div class="tick" style="border-radius:50%"></div></div>
<div class="card row" style="padding:16px"><div style="flex:1"><div class="h3">English</div><div class="tiny muted">English</div></div><div class="tick" style="border-radius:50%"></div></div></div>
<div class="btn" style="margin-top:20px">Continue in Telugu</div><div class="tiny muted" style="text-align:center;margin-top:10px">You can change this any time in Settings</div></div>'''))

wadd("WO7", G, "c · Profile, pre-filled by the centre", "Centre patients only confirm what the clinic already entered; each field can be corrected.",
     split(2, f'''{card(f'<div class="row">{person(46, 1)}<div><div class="tiny" style="color:#FFB15C;font-weight:700">Invited by QI Spine Andheri</div><div class="h3" style="font-size:15px">Dr. Anita Rao, your physio</div></div></div>', "padding:14px 16px", "navy")}
<div class="h1" style="font-size:30px;margin:22px 0 14px">Please confirm your details</div><div class="stack s10">
<div class="field"><label>Full name</label><div class="v">Priya Sharma {ic("check", 18, 2.4, cls="ok")}</div></div>
<div class="g2"><div class="field"><label>Date of birth</label><div class="v">2 Jul 1968 {ic("check", 18, 2.4, cls="ok")}</div></div><div class="field"><label>Gender</label><div class="v">Female {ic("check", 18, 2.4, cls="ok")}</div></div></div>
<div class="field"><label>Where do you live?</label><div class="v">Andheri East, Mumbai {ic("check", 18, 2.4, cls="ok")}</div></div>
<div class="field"><label>Email <span style="font-weight:500">(optional)</span></label><div class="v ph2">Add email</div></div></div>
<div class="row" style="gap:12px;margin-top:22px"><div class="btn" style="flex:1">Confirm details</div><div class="btn sec" style="width:130px">Edit</div></div>'''))

wadd("WO8", G, "c · Under 18", "A parent or guardian gives consent and answers the health questions (DPDP rule).",
     split(2, f'''<div class="tile b" style="width:64px;height:64px;border-radius:20px">{ic("family", 30)}</div>
<div class="h1" style="font-size:32px;margin:18px 0 8px">A parent or guardian helps from here</div><div class="muted">Aarav is 15. Indian law asks a parent or guardian to give consent and answer the health questions.</div>
<div class="stack s10" style="margin-top:20px"><div class="field"><label>Guardian's full name</label><div class="v">Neha Kulkarni</div></div>
<div class="g2"><div class="field"><label>Relationship</label><div class="v">Mother {ic("down", 16, style="margin-left:auto")}</div></div><div class="field focus"><label>Guardian's mobile</label><div class="v">+91 98676 2</div></div></div></div>
<div class="btn" style="margin-top:22px">Send code to guardian</div>''', "front", "Families heal together."))


# f. Questionnaire: full-window night to sunrise, chat in a centred column
def qhead(i, dark):
    pr = "".join(f'<i class="{"on" if k <= i else ""}"></i>' for k in range(6))
    chips = "".join(f'<span style="font-size:13px;font-weight:{700 if k == i else 500};opacity:{1 if k <= i else .5}">{n}</span>' for k, n in enumerate(NAMES))
    return (f'<div style="position:absolute;left:0;right:0;top:0;padding:24px 48px 0"><div class="row between"><div class="row" style="gap:16px"><div class="tb-back">{ic("back", 22)}</div>{logo(dark, True)}</div>'
            f'<div class="row hide-tab" style="gap:26px">{chips}</div><div class="small muted" style="font-weight:600">Save and finish later</div></div>'
            f'<div class="prog" style="margin-top:18px">{pr}</div></div>')


def qwide(i, inner, wide=False):
    th, bg = CH[i]
    w = 1000 if wide else 720
    return wfull(f'{qhead(i, th == "dark")}<div style="position:absolute;left:50%;transform:translateX(-50%);top:120px;bottom:36px;width:min({w}px,92%);display:flex;flex-direction:column">{inner}</div>', th, bg)


def micbar(dark=True):
    st = "background:rgba(255,255,255,.06);border-color:rgba(255,255,255,.14)" if dark else ""
    return (f'<div class="row"><div class="field" style="flex:1;{st}"><div class="v" style="color:#9FB0BE;font-weight:400">Type your answer, or press the mic and speak</div></div>'
            f'<div style="width:58px;height:58px;border-radius:50%;background:#FF8A1F;display:grid;place-items:center;color:#0B2233">{ic("mic", 24)}</div></div>')



def sparkle_wide():
    out = ""
    for k in range(3):
        out += f'<div style="position:absolute;left:{k * 390}px;top:0;width:390px;height:900px">{sparkles(40, seed=3 + k)}</div>'
    return out


# Patient dashboard (wide) is defined in wide_app; imported lazily for the sparkle and the tour.
