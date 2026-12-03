from wide_base import *  # noqa: F401,F403
from screens_app import exs, pts, feel, badges, team, slots

G0 = "Onboarding"
G1, G2, G3, G4, G5 = "Today and sessions", "Progress and rewards", "Care", "Kynex Kin", "Learn and account"
WEEK = [("Mon", 7, "done"), ("Tue", 8, "today"), ("Wed", 9, ""), ("Thu", 10, ""), ("Fri", 11, ""), ("Sat", 12, ""), ("Sun", 13, "rest")]


def stat(icon, label, value, unit):
    return card(f'<div class="row" style="gap:8px">{ic(icon, 18, style="color:#FF7800")}<span class="tiny muted" style="font-weight:600">{label}</span></div>'
                f'<div style="font-size:34px;font-weight:700;letter-spacing:-.03em;margin-top:8px">{value}<span class="small muted" style="font-weight:500"> {unit}</span></div>', "padding:18px")


def week_strip(dark=False):
    cells = ""
    for d, n, s in WEEK:
        if s == "done":
            st, mark = "background:#E3F3EA;color:#0F6A45", ic("check", 16, 2.6)
        elif s == "today":
            st, mark = "background:#003F63;color:#fff", '<i style="width:7px;height:7px;border-radius:50%;background:#FF8A1F;display:block"></i>'
        else:
            st, mark = ("background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1)" if dark else "background:#fff;border:1px solid #ECE8DE"), '<span class="tiny muted">rest</span>' if s == "rest" else ""
        cells += f'<div style="flex:1;border-radius:16px;padding:10px 0;text-align:center;{st}"><div class="tiny" style="font-weight:600;opacity:.75">{d}</div><div style="font-size:19px;font-weight:700">{n}</div><div style="height:18px;display:grid;place-items:center">{mark}</div></div>'
    return f'<div class="row" style="gap:8px">{cells}</div>'


def today_w(spot=None, dark=False, overlay=""):
    th = "dark" if dark else "light"
    inner = f'''{wtop("Good morning, Rahul", "Tuesday, 8 December", dark=dark)}
<div class="wg cols" style="grid-template-columns:1.55fr 1fr;flex:1;align-content:start">
<div class="stack s20">
  <div class="card navy" style="padding:28px;position:relative;overflow:hidden;min-height:280px">
    <div class="hide-port" style="position:absolute;right:30px;bottom:-60px;opacity:.95">{body("lowback34", 360, "filter:drop-shadow(0 0 30px rgba(255,138,31,.35))")}</div>
    <div style="position:relative;max-width:58%"><div class="eyebrow" style="color:#FFB15C">Today's session</div><div class="h1" style="margin-top:8px">Lower back · Day 9</div>
    <div class="muted" style="margin-top:6px">5 exercises · about 14 minutes · set by Dr. Anita Rao</div>
    <div class="row" style="gap:10px;margin-top:16px;flex-wrap:wrap">{"".join(f'<span class="pill" style="background:rgba(255,255,255,.12);color:#fff">{n}</span>' for n, d, b in exs[:3])}<span class="pill" style="background:rgba(255,255,255,.12);color:#fff">+2 more</span></div>
    <div class="btn" style="margin-top:24px;width:240px">{ic("play", 18)} Start session</div></div></div>
  <div>{card(f'<div class="row between" style="margin-bottom:12px"><div class="h3">This week</div><span class="small muted">1 of 6 sessions done</span></div>{week_strip(dark)}', "padding:18px")}</div>
</div>
<div class="stack s20">
  <div class="g2">{stat("flame", "Streak", 12, "days")}{stat("star", "Form Mastery", 84, "/100")}</div>
  {card(f'{scene(0.6, "mist", u="tw" + str(spot) + th, w=430, h=150)}<div class="row between" style="margin-top:12px"><div><div class="tiny muted" style="font-weight:600">Life Goal · stage 3 of 5</div><div class="h3">Walk to the temple</div></div>{ic("chev", 18)}</div><div class="bar" style="margin-top:8px"><i style="width:60%"></i></div>', "padding:14px", "warm")}
  {card(f'<div class="row">{person(46, 1)}<div style="flex:1"><div class="h3" style="font-size:15.5px">Dr. Anita Rao</div><div class="tiny muted">"Do the cat and camel slowly first." · 10 min ago</div></div><div class="iconbtn">{ic("chat", 18)}</div></div>', "padding:16px")}
</div></div>'''
    return wapp("Today", inner, dark=dark, spot=spot, overlay=overlay)


wadd("WP01", G1, "Today", "Side menu replaces the bottom bar. Two columns: today's session large on the left with this week underneath; streak, Form Mastery, Life Goal (Mist) and the physio on the right. Tablet: the menu becomes an icon rail.", today_w())
wadd("WP02", G1, "Today, dark mode", "Offered only after onboarding (Account > Appearance). Same layout.", today_w(dark=True))

# ---- Dashboard, questionnaire, permissions (2 Dec final) ----
import wide_flow  # noqa: E402,F401  (dashboard, questionnaire, permissions)

# ---- PIN, after permissions ----
from onb_parts import pin_dots, keypad, lock_tile, PIN_PROMPT_TITLE, PIN_PROMPT_TEXT, BIO_TEXT, bio_tiles, bio_button  # noqa: E402
wadd("WO10a", G0, "i · Set up a PIN?", "A centred window over the dashboard right after permissions. Sign-in is always mobile number and OTP; the PIN only opens the app quickly. 'Not now' leaves it in Account.",
     today_w(overlay=f"""<div class="wscrim"></div><div class="wmodal" style="width:480px">{lock_tile()}<div class="h2" style="margin:16px 0 6px">{PIN_PROMPT_TITLE}</div><div class="small muted">{PIN_PROMPT_TEXT}</div>
<div class="row" style="gap:12px;margin-top:22px"><div class="btn ghost" style="width:140px;color:#5B6B78">Not now</div><div class="btn" style="flex:1">Set up PIN</div></div></div>"""))


def wpin(title, sub, filled, extra="", unlock=False):
    top = (f'<div style="display:flex;justify-content:center">{person(80, 0, "#FF7800")}</div>' if unlock else f'<div style="display:flex;justify-content:center">{lock_tile(60)}</div>')
    foot = (f'<div style="margin-top:16px">{bio_button()}</div><div class="small" style="text-align:center;margin-top:14px;font-weight:600;color:#B84A00">Forgot PIN? Sign in with OTP</div>' if unlock else "")
    return wfull(f"""<div style="position:absolute;top:30px;left:48px">{logo()}</div><div style="position:absolute;inset:0;display:grid;place-items:center"><div class="card" style="width:440px;padding:30px 34px">
{top}<div style="text-align:center"><div class="h2" style="margin:14px 0 4px">{title}</div><div class="small muted">{sub}</div><div style="margin:22px 0 18px">{pin_dots(filled)}</div>{extra}</div>
<div class="hide-pc">{keypad()}</div>{foot}</div></div>""")


wadd("WO10b", G0, "i · Create PIN", "Any four digits. On a computer the PIN is typed on the keyboard; on a tablet the on-screen keypad shows.",
     wpin("Create a 4-digit PIN", "You'll use it to open Kynex", 2, '<div class="tiny muted hide-tab">Type it on your keyboard</div>'))
wadd("WO10b2", G0, "i · Fingerprint or face", "On a tablet: fingerprint or face. On a computer: Windows Hello or Touch ID through the browser. The PIN is always the backup.",
     wfull(f"""<div style="position:absolute;top:30px;left:48px">{logo()}</div><div style="position:absolute;inset:0;display:grid;place-items:center"><div class="card" style="width:460px;padding:32px 34px;text-align:center">{bio_tiles()}
<div class="h2" style="margin:20px 0 8px">Unlock with fingerprint or face?</div><div class="small muted">{BIO_TEXT.replace("phone", "device")} On a computer this uses Windows Hello or Touch ID.</div>
<div class="row" style="gap:12px;margin-top:22px"><div class="btn ghost" style="width:170px;color:#5B6B78">Use my PIN</div><div class="btn" style="flex:1">Turn on</div></div></div></div>"""))
wadd("WO10c", G0, "Next time · Unlock", "Every time Kynex is opened afterwards: fingerprint, face or Windows Hello first if switched on, the PIN otherwise. Forgot PIN signs in with mobile number and OTP; after 5 wrong tries OTP is required.",
     wpin("Welcome back, Rahul", "Enter your PIN", 1, unlock=True))

chs = [("star", "Form Mastery", "0:00"), ("cam", "Set up your camera space", "0:18"), ("kin", "Kynex Kin, your family", "0:36"), ("chat", "Chat and video visits", "0:52"), ("award", "Badges and your Life Goal", "1:08")]
TOUR = [("Today", "Your plan for today", "Start your session here. Streak, Form Mastery and Life Goal live here too."),
        ("Progress", "See yourself improve", "Pain, movement and strength over time, on your 3D body."),
        ("Care", "Your care team", "Chat with your physio, book video visits, or get help fast."),
        ("Kin", "Bring your family in", "Invite family to cheer you on. You decide what they can see."),
        ("Learn", "Know your body", "Short reads and every exercise explained, in your language.")]


def dots(k):
    return "".join(f'<i class="{"on" if j == k else ""}"></i>' for j in range(5))


def tour_overlay(k):
    t, h, d = TOUR[k]
    y = 96 + k * 54
    return (f'<div class="spotring" style="left:12px;top:{y}px;width:224px;height:54px;border-radius:16px"></div>'
            f'<div class="tip noarrow" style="left:260px;right:auto;top:{y - 30}px;width:380px"><div class="row between"><span class="eyebrow" style="color:#B84A00">{k + 1} of 5</span><span class="small muted" style="font-weight:600">Skip tour</span></div>'
            f'<div class="h2" style="margin:8px 0 6px">{h}</div><div class="small muted">{d}</div><div class="row between" style="margin-top:14px"><div class="dots">{dots(k)}</div><div class="btn sm">{"Next" if k < 4 else "Got it"}</div></div></div>')


ACCT_TIP = ('<div class="spotring" style="right:34px;top:28px;width:50px;height:50px;border-radius:50%"></div>'
            '<div class="tip up" style="left:auto;right:24px;top:96px;width:380px;--ax:330px"><div class="h2" style="margin-bottom:6px">Your account</div><div class="small muted">Profile, language, dark mode, privacy and the tutorial again. Also at the bottom of the side menu.</div>'
            '<div class="btn" style="margin-top:14px">Start my first session</div></div>')
TOURGRID = [(f"Step {k + 1} · {TOUR[k][0]}", today_w(spot=TOUR[k][0], overlay=tour_overlay(k))) for k in range(5)] + [("Last · Account", today_w(overlay=ACCT_TIP))]
wadd("TOUR", G0, "j · Guided tour, each side-menu item in turn", "First visit to the dashboard: each item in the side menu lights up in turn with one line of explanation (on tablet, each icon in the rail). The account photo is shown last, then 'Start my first session'.")

# ---- Sessions ----
wadd("WP03", G1, "Session plan", "Exercise list on the left; the selected exercise on the right with its muscles on the 3D body and the demo. Start sits at the bottom of the list.",
     wapp("Today", f'''{wtop("Today's session", "Lower back · Day 9", back=True, right=None)}
<div class="wg cols" style="grid-template-columns:1fr 1.1fr;flex:1"><div style="display:flex;flex-direction:column"><div class="row" style="gap:8px;margin-bottom:14px"><span class="pill o">{ic("clock", 13)} 14 min</span><span class="pill">5 exercises</span><span class="pill g">Set by Dr. Anita Rao</span></div>
{card("".join(f'<div class="li" style="{"background:#FFF6EC;margin:0 -14px;padding:13px 14px;border-radius:16px" if k == 0 else ""}"><div style="width:52px;height:60px;border-radius:14px;background:#F4EFE6;overflow:hidden;display:flex;justify-content:center">{body(b, 120, "margin-top:-6px")}</div><div style="flex:1"><div class="h3" style="font-size:15.5px">{n}</div><div class="small muted">{d}</div></div>{ic("chev", 18, style="color:#9AA6AF")}</div>' for k, (n, d, b) in enumerate(exs)), "padding:4px 14px")}
<div style="flex:1"></div><div class="btn" style="margin-top:16px">{ic("cam", 20)} Set up camera</div></div>
{card(f'<div class="row top" style="gap:20px"><div style="width:180px;height:330px;display:flex;justify-content:center;flex:none">{body("core", 330)}</div><div style="flex:1"><div class="eyebrow" style="color:#B84A00">Exercise 1 of 5</div><div class="h2" style="margin:4px 0 8px">Pelvic tilt</div><div class="chips"><span class="pill o">Abdominals</span><span class="pill o">Glutes</span><span class="pill">Lower back</span></div><div class="small muted" style="margin-top:10px">10 reps · 2 sets · Beginner</div><div class="stack s8 small" style="margin-top:14px">' + "".join(f'<div class="row top" style="gap:10px"><b style="width:22px;height:22px;border-radius:50%;background:#FFE6CC;color:#A33F00;display:grid;place-items:center;font-size:12px;flex:none">{k + 1}</b><span>{t}</span></div>' for k, t in enumerate(["Lie on your back, knees bent, feet flat.", "Breathe out and gently flatten your lower back to the floor.", "Hold for 3 seconds, then relax."])) + f'</div><div class="btn sec sm" style="margin-top:16px;width:180px">{ic("play", 16)} Watch demo</div></div></div>', "padding:22px")}</div>'''))

wadd("WP04", G1, "Camera setup", "Full window, no menu. The 3D mannequin shows where to stand; the checklist sits beside it and turns green item by item. On PC the webcam is used; a phone can also be paired as the camera.",
     wfull(f'''<div class="cam"></div><div style="position:absolute;inset:0;padding:28px 40px;display:grid;grid-template-columns:1.3fr 1fr;gap:30px" class="cols">
<div style="position:relative;display:flex;justify-content:center;align-items:flex-end"><div style="position:absolute;inset:10px 15% 10px;border:2.5px dashed rgba(255,177,92,.7);border-radius:30px"></div>{body("clay_dark", 720, "margin-bottom:20px", "glowfig")}
<div class="tb-back" style="position:absolute;left:0;top:0;background:rgba(255,255,255,.12);border:none;color:#fff">{ic("x", 20)}</div></div>
<div style="display:flex;flex-direction:column;justify-content:center"><div class="glass" style="padding:26px"><div class="eyebrow" style="color:#FFB15C">Camera setup</div><div class="h2" style="margin:8px 0 18px">Step back until your whole body fits</div>
<div class="stack small"><div class="row" style="gap:10px;color:#7EE2AE">{ic("check", 20, 2.6)} Camera at hip height, facing you</div><div class="row" style="gap:10px;color:#7EE2AE">{ic("check", 20, 2.6)} Good light, no window behind you</div><div class="row" style="gap:10px;color:#FFB15C">{ic("clock", 20)} Head to feet in the frame, about 2.5 m away</div></div>
<div class="row small" style="gap:8px;margin-top:22px;color:#B7C8D6">{ic("speaker", 18)} Voice is reading each check aloud</div></div>
<div class="glass row" style="margin-top:14px;padding:14px 18px;gap:12px">{ic("phone", 20)}<div class="small" style="flex:1">No webcam? <b>Use your phone as the camera</b></div>{ic("chev", 16)}</div></div></div>''', "dark"))

live_side = f'''<div style="width:300px;display:flex;flex-direction:column;gap:14px">
<div style="border-radius:22px;overflow:hidden;background:linear-gradient(160deg,#F4EAE0,#E6D6C6);position:relative;height:300px;border:2px solid rgba(255,255,255,.6)"><div style="position:absolute;left:50%;transform:translateX(-50%);bottom:-8px">{body("clay_34", 300)}</div><div style="position:absolute;left:10px;top:10px;background:rgba(11,34,51,.7);color:#fff;border-radius:8px;padding:3px 9px;font-size:11px;font-weight:700">KYNEX COACH</div></div>
<div class="glass row between" style="padding:16px 20px"><div><div class="tiny" style="color:#B7C8D6;font-weight:700">REP</div><div style="font-size:44px;font-weight:700;line-height:1">6<span style="font-size:20px;color:#B7C8D6"> / 10</span></div></div>{ring(0.88, 74, 7, "88", "", color="#7EE2AE", track="rgba(255,255,255,.15)", fs=22, ink="#fff")}</div>
<div class="glass" style="padding:14px 18px"><div class="tiny" style="color:#B7C8D6;font-weight:700">UP NEXT</div><div class="h3" style="margin-top:4px">Bridge · 10 reps</div></div>
<div style="flex:1"></div><div class="row" style="gap:10px"><div class="glass" style="width:58px;height:58px;border-radius:50%;display:grid;place-items:center">{ic("pause", 22)}</div><div style="flex:1;height:58px;border-radius:29px;background:#C62828;color:#fff;display:flex;align-items:center;justify-content:center;gap:8px;font-weight:700">{ic("hand", 20)} It hurts</div></div></div>'''


def live(cue, sub, fault=False):
    glow = "filter:drop-shadow(0 0 2px #9FE3C0) drop-shadow(0 0 8px rgba(126,226,174,.5))" if fault else ""
    cuebox = (f'<div style="display:inline-flex;align-items:center;gap:10px;background:#FF8A1F;color:#0B2233;padding:12px 24px;border-radius:22px;font-size:30px;font-weight:700">{ic("speaker", 26)} {cue}</div>' if fault
              else f'<div style="display:inline-block;background:rgba(8,22,32,.72);padding:12px 26px;border-radius:22px;font-size:34px;font-weight:700;color:#fff">{cue}</div>')
    ring_ = '<div style="position:absolute;left:calc(50% - 55px);bottom:120px;width:110px;height:110px;border-radius:50%;border:3px solid #FF8A1F;box-shadow:0 0 30px rgba(255,138,31,.8)"></div>' if fault else ""
    return wfull(f'''<div class="cam" style="background:radial-gradient(70% 60% at 45% 50%,#46525A,#232D34 65%,#151D23)"></div>
<div style="position:absolute;inset:0;padding:26px 30px;display:flex;gap:24px"><div style="flex:1;position:relative;display:flex;flex-direction:column;align-items:center">
<div style="text-align:center">{cuebox}<div class="small" style="color:#fff;margin-top:10px;opacity:.85">{sub}</div></div>
<div style="position:absolute;bottom:0;left:0;right:0;display:flex;justify-content:center">{body("clay_dark", 660, glow, "" if fault else "glowfig")}</div>{ring_}
<div class="glass row" style="position:absolute;left:0;bottom:0;padding:10px 16px;gap:10px;font-size:13px;font-weight:600">Sit to stand · set 1 of 2</div></div>{live_side}</div>''', "dark")


wadd("WP05", G1, "Live session", "Landscape suits a laptop or a tablet on a stand: the patient's camera fills the left; Coach demo, rep count, Form score and 'It hurts' sit in a column on the right.",
     live("Stand up tall", "Sit to stand · smooth and slow"))
wadd("WP06", G1, "Form correction", "The outline turns orange only around the problem area and the voice gives one short fix.",
     live("Knees over your toes", '"Keep your knees in line with your toes."', fault=True))

wadd("WP07", G1, "Pain noticed", "Centred window over the paused camera. Two big choices, and stop.",
     wfull(f'''<div class="cam"></div><div class="wscrim"></div><div class="wmodal" style="width:480px"><div class="tile" style="background:#FBE1E1;color:#C62828;width:60px;height:60px">{ic("hand", 30)}</div>
<div class="h2" style="margin:16px 0 6px">Are you in pain?</div><div class="small muted">We noticed you stopped and held your lower back. Your safety comes first.</div>
<div class="stack s10" style="margin-top:20px"><div class="btn danger">{ic("phone", 18)} Yes, alert my physio</div><div class="btn sec">I'm fine, continue</div><div class="btn ghost" style="color:#5B6B78">Stop the session</div></div></div>''', "dark"))

wadd("WP08", G1, "Connecting to physio", "Centre physio first; after 60 seconds the central team picks up. Emergency line always visible.",
     wfull(f'''<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center">
<div style="position:relative;width:230px;height:230px;display:grid;place-items:center"><div style="position:absolute;inset:0;border-radius:50%;border:2px solid rgba(255,138,31,.25)"></div><div style="position:absolute;inset:26px;border-radius:50%;border:2px solid rgba(255,138,31,.45)"></div>{person(136, 1)}</div>
<div class="h1" style="margin-top:26px">Calling Dr. Anita Rao</div><div class="muted" style="margin-top:6px">Your physio at QI Spine Andheri</div>
<div class="glass row" style="margin-top:26px;padding:14px 20px;gap:14px;text-align:left;width:520px">{ring(0.4, 48, 5, "38", "", color="#FF8A1F", track="rgba(255,255,255,.15)", fs=15, ink="#fff")}<div class="small">If she can't answer in 60 seconds, the QI Spine central team will take your call.</div></div>
<div class="row" style="gap:18px;margin-top:30px"><div style="width:64px;height:64px;border-radius:50%;background:rgba(255,255,255,.1);display:grid;place-items:center">{ic("mic", 24)}</div><div style="width:64px;height:64px;border-radius:50%;background:#C62828;display:grid;place-items:center;color:#fff">{ic("x", 26, 2.4)}</div></div>
<div class="small muted" style="margin-top:22px">If pain is severe: stop, rest, and call 108 for an ambulance.</div></div>''', "dark"))

wadd("WP09", G1, "Check-in", "A centred card after the last exercise: how it felt, then pain on a 0 to 10 line.",
     wfull(f'''<div style="position:absolute;inset:0;display:grid;place-items:center"><div class="card" style="width:640px;padding:32px"><div class="h1" style="font-size:32px">How did that feel?</div>
<div class="g3" style="margin-top:20px">{"".join(f'<div class="card" style="padding:16px;text-align:center;{"border:2px solid #FF7800;background:#FFF6EC" if k == 1 else ""}"><div class="tile {"" if k == 1 else "b"}" style="margin:0 auto;width:48px;height:48px">{ic(i, 22)}</div><div class="h3" style="margin-top:10px">{t}</div><div class="tiny muted">{d}</div></div>' for k, (t, d, i) in enumerate(feel))}</div>
<div class="h3" style="margin:26px 0 12px">Pain right now</div><div class="row" style="gap:6px">{"".join(f'<div style="flex:1;height:48px;border-radius:12px;display:grid;place-items:center;font-weight:700;{"background:#003F63;color:#fff" if n == 3 else "background:#fff;border:1px solid #E2DDD1"}">{n}</div>' for n in range(11))}</div>
<div class="row between tiny muted" style="margin-top:8px;font-weight:600"><span>No pain</span><span>Worst imaginable</span></div><div class="btn" style="margin-top:24px">Save</div></div></div>'''))

wadd("WP10", G1, "Session summary", "Score in the centre, stats and the personal best beside it, the Life Goal stage moving forward underneath.",
     wfull(f'''<div style="position:absolute;inset:0;padding:40px 60px;display:flex;flex-direction:column;align-items:center"><div class="eyebrow" style="color:#B84A00">Session complete</div><div class="h1" style="font-size:42px;margin-top:8px">Brilliant work, Rahul</div>
<div class="wg cols" style="grid-template-columns:1fr auto 1fr;align-items:center;margin-top:24px;width:100%;max-width:1060px">
<div class="stack">{"".join(card(f'<div style="font-size:28px;font-weight:700">{v}</div><div class="small muted">{l}</div>', "padding:16px 20px") for v, l in [("50", "reps"), ("14:20", "minutes")])}</div>
<div style="color:#0B2233">{ring(0.88, 230, 13, "88", "FORM MASTERY", fs=64)}</div>
<div class="stack">{card(f'<div class="row">{medal("trophy", size=52)}<div><div class="tiny" style="color:#FFB15C;font-weight:700">NEW PERSONAL BEST</div><div class="h3">Bridge hold: 9 seconds</div></div></div>', "padding:16px", "navy")}{card('<div style="font-size:28px;font-weight:700">13</div><div class="small muted">day streak</div>', "padding:16px 20px")}</div></div>
{card(f'<div class="row" style="gap:16px">{scene(0.8, "mist", u="sumw", w=150, h=84)}<div style="flex:1"><div class="tiny muted" style="font-weight:600">Life Goal · now stage 4 of 5</div><div class="h3">The mist is lifting over the temple</div></div></div>', "margin-top:22px;width:100%;max-width:640px;padding:14px", "warm")}
<div class="btn" style="margin-top:20px;width:280px">Done</div></div>'''))

# ---- Progress and rewards ----
poly = " ".join(f"{30 + i * 62},{230 - v * 26}" for i, v in enumerate(pts))
chart = (f'<svg viewBox="0 0 740 250" style="width:100%;height:250px;display:block">' + "".join(f'<line x1="20" x2="730" y1="{230 - v * 26}" y2="{230 - v * 26}" stroke="#EFEBE2"/><text x="0" y="{234 - v * 26}" font-size="11" fill="#8D98A1">{v}</text>' for v in (0, 2, 4, 6, 8))
         + f'<polyline points="{poly}" fill="none" stroke="#FF7800" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'
         + "".join(f'<circle cx="{30 + i * 62}" cy="{230 - v * 26}" r="4.5" fill="#fff" stroke="#FF7800" stroke-width="2.4"/>' for i, v in enumerate(pts)) + "</svg>")
wadd("WP11", G2, "Progress", "The chart gets the width it needs; the 3D body sits beside it. Function and strength as small cards underneath.",
     wapp("Progress", f'''{wtop("Progress", "Week 3 of 8")}
<div class="wg cols" style="grid-template-columns:1.6fr 1fr;flex:1;align-items:start"><div class="stack s20">
{card(f'<div class="row between"><div><div class="tiny muted" style="font-weight:600">Average pain</div><div style="font-size:38px;font-weight:700;letter-spacing:-.03em">3<span class="small muted">/10</span></div></div><div class="seg" style="width:330px"><span class="on">Pain</span><span>Function</span><span>Strength</span></div></div>{chart}<div class="row between tiny muted"><span>Week 1</span><span>Week 3</span></div>', "padding:22px")}
<div class="g2">{card('<div class="tiny muted" style="font-weight:600">Function</div><div style="font-size:30px;font-weight:700">14<span class="small muted">/20</span></div><span class="pill g">Up from 9</span>', "padding:18px")}{card('<div class="tiny muted" style="font-weight:600">Bridge hold</div><div style="font-size:30px;font-weight:700">9<span class="small muted"> s</span></div><span class="pill g">Up from 3 s</span>', "padding:18px")}</div></div>
{card(f'<div style="height:400px;display:flex;justify-content:center">{body("lowback", 400)}</div><div class="h3" style="margin-top:8px">Lower back</div><div class="small muted">Pain is easing. Your back extensors are getting stronger every week.</div><div class="btn sec sm" style="margin-top:12px">Open Recovery Body</div>', "padding:18px")}</div>'''))

wadd("WP12", G2, "Recovery Body", "Big rotating 3D body on deep navy with healing areas listed beside it.",
     wapp("Progress", f'''{wtop("Recovery Body", back=True, right=None, dark=True)}
<div class="wg cols" style="grid-template-columns:1.3fr 1fr;flex:1;align-items:center"><div style="position:relative;display:flex;justify-content:center"><div style="position:absolute;inset:20px 15%;border-radius:50%;background:radial-gradient(closest-side,rgba(255,138,31,.25),transparent)"></div>{body("lowback34", 640, "filter:drop-shadow(0 0 24px rgba(255,138,31,.35))")}</div>
<div class="stack">{card(f'<div class="row between"><div><div class="tiny" style="color:#FFB15C;font-weight:700">HEALING</div><div class="h2">Lower back · 72% restored</div></div>{ring(0.72, 70, 7, "72", "", color="#FF8A1F", track="rgba(255,255,255,.12)", fs=20, ink="#F7F5EF")}</div>', "padding:22px")}
{card("".join(f'<div class="li"><div style="flex:1"><b>{m}</b><div class="tiny muted">{d}</div></div><div class="bar" style="width:120px"><i style="width:{p}%"></i></div></div>' for m, d, p in [("Erector spinae", "Back extensors", 72), ("Gluteus maximus", "Hip strength", 64), ("Abdominals", "Core control", 80)]), "padding:4px 20px")}
<div class="row small muted" style="gap:8px">{ic("rotate", 16)} Drag to turn the body</div></div></div>''', dark=True))

wadd("WP13", G2, "Achievements", "Form Mastery level on top; badges in one row of six; Kin challenge beside personal bests.",
     wapp("Progress", f'''{wtop("Achievements", back=True, right=None)}
{card(f'<div class="row" style="gap:20px">{medal("star", size=74)}<div style="flex:1"><div class="tiny" style="color:#FFB15C;font-weight:700">FORM MASTERY · SILVER</div><div class="h2">16 points to Gold</div><div class="bar" style="margin-top:10px;background:rgba(255,255,255,.18);max-width:420px"><i style="width:70%"></i></div></div></div>', "padding:22px", "navy")}
<div class="h3" style="margin:22px 0 12px">Badges</div><div class="wg" style="grid-template-columns:repeat(6,1fr);gap:12px">{"".join(card(f'{medal(i, size=64, locked=l)}<div class="small" style="font-weight:600;margin-top:8px">{t}</div>', "padding:16px 8px;display:flex;flex-direction:column;align-items:center;text-align:center") for i, t, l in badges)}</div>
<div class="wg cols" style="grid-template-columns:1fr 1fr;margin-top:20px">{card(f'<div class="h3" style="margin-bottom:10px">Kin challenge</div><div class="row">{person(44, 4)}<div style="flex:1"><div class="h3" style="font-size:15px">Walk 5,000 steps with Asha</div><div class="bar" style="margin-top:8px"><i style="width:55%"></i></div></div><span class="small muted">3 days left</span></div>', "padding:18px")}
{card('<div class="h3" style="margin-bottom:6px">Personal bests</div>' + "".join(f'<div class="row between small" style="padding:6px 0"><span>{a}</span><b>{b}</b></div>' for a, b in [("Bridge hold", "9 s"), ("Sit to stand", "12 in 30 s"), ("Form Mastery", "91")]), "padding:18px")}</div>'''))

ML = [("First week done", "Done"), ("Pain below 5", "Done"), ("Form Mastery 80+", "Done"), ("Walk 15 minutes without pain", "4 sessions to go"), ("Walk to the temple", "Your goal")]
wadd("WP14", G2, "My Life Goal (Mist clearing)", "Option (b), chosen. The scene fills the left; milestones on the right. Each milestone lifts more of the mist.",
     wapp("Progress", f'''{wtop("My Life Goal", back=True, right=None)}
<div class="wg cols" style="grid-template-columns:1.5fr 1fr;flex:1"><div style="border-radius:26px;overflow:hidden;box-shadow:0 20px 44px -20px rgba(11,34,51,.5);align-self:start">{scene(0.6, "mist", u="lgw", w=700, h=460)}</div>
<div><div class="eyebrow" style="color:#B84A00">Stage 3 of 5 · The mist is lifting</div><div class="h1" style="margin:6px 0 6px">Walk to the temple</div><div class="small muted">Each milestone clears more of the mist.</div>
{card("".join(f'<div class="li"><div class="tick {"on" if k < 3 else ""}" style="border-radius:50%">{ic("check", 14, 3) if k < 3 else ""}</div><div style="flex:1" class="small"><b>{t}</b></div><span class="tiny muted">{s}</span></div>' for k, (t, s) in enumerate(ML)), "margin-top:16px;padding:4px 18px")}</div></div>'''))

# ---- Care (Care + Chat merged on wide screens) ----
chat_panel = f'''<div class="card" style="padding:0;display:flex;flex-direction:column;overflow:hidden"><div class="row" style="padding:14px 18px;border-bottom:1px solid #EFEBE2">{person(42, 1)}<div style="flex:1"><div class="h3" style="font-size:15.5px">Dr. Anita Rao</div><div class="tiny" style="color:#0F7A4F;font-weight:600">Online</div></div><div class="iconbtn">{ic("video", 20)}</div><div class="iconbtn">{ic("phone", 18)}</div></div>
<div class="stack" style="padding:18px;flex:1"><div class="tiny muted" style="text-align:center">Today</div><div class="bubble">Great session yesterday, Rahul. Your bridge hold is up to 9 seconds.</div><div class="bubble me">Thank you! A little stiffness this morning though.</div><div class="bubble">That's normal in week 3. Do the cat and camel slowly first. I've moved it to the start of your plan.</div></div>
<div class="row" style="padding:14px 18px;border-top:1px solid #EFEBE2"><div class="iconbtn">{ic("plus", 20)}</div><div class="field" style="flex:1;padding:11px 16px"><div class="v ph2" style="font-size:15px">Message Dr. Anita</div></div><div style="width:48px;height:48px;border-radius:50%;background:#FF7800;display:grid;place-items:center">{ic("mic", 22)}</div></div></div>'''
wadd("WP15", G3, "Care and chat", "On wide screens Care and Chat are one page: care team and actions on the left, the chat with the physio open on the right.",
     wapp("Care", f'''{wtop("Care")}<div class="wg cols" style="grid-template-columns:1fr 1.25fr;flex:1"><div class="stack s20">
<div class="g2">{card(f'<div class="tile b">{ic("video", 22)}</div><div class="h3" style="margin-top:10px">Book a video visit</div><div class="tiny muted">2 left this month</div>', "padding:18px")}{card(f'<div class="tile" style="background:#FBE1E1;color:#C62828">{ic("alert", 22)}</div><div class="h3" style="margin-top:10px">Urgent help</div><div class="tiny muted">Severe pain or a new symptom</div>', "padding:18px;border-color:#F3C7C7")}</div>
<div><div class="h3" style="margin-bottom:10px">Your care team</div>{card("".join(f'<div class="li">{person(48, i)}<div style="flex:1"><div class="h3" style="font-size:15.5px">{n}</div><div class="small muted">{r}</div></div><span class="pill {"g" if s in ("On duty", "Online") else ""}">{s}</span></div>' for n, r, i, s in team), "padding:4px 18px")}</div>
{card(f'<div class="row">{ic("cal", 22, style="color:#003F63")}<div style="flex:1"><div class="h3" style="font-size:15px">Next video visit</div><div class="small muted">Wed 9 Dec · 12:30 pm · Dr. Anita Rao</div></div><span class="small" style="font-weight:600;color:#B84A00">Change</span></div>', "padding:16px 18px")}</div>{chat_panel}</div>'''))

wadd("WP16", G3, "Video visit", "Full-window video; self-view top right; controls along the bottom. The physio can put an exercise demo on screen beside her.",
     wfull(f'''<div style="position:absolute;inset:0;background:radial-gradient(70% 60% at 40% 40%,#E9DED2,#C9B8A7)"><div style="position:absolute;left:28%;top:90px">{person(520, 1)}</div></div>
<div style="position:absolute;right:30px;top:30px;width:240px;height:160px;border-radius:20px;overflow:hidden;border:3px solid #fff;background:linear-gradient(160deg,#BFD0DD,#8FA9BF);display:grid;place-items:center">{person(130, 0)}</div>
<div class="glass" style="position:absolute;left:30px;top:30px;padding:10px 16px;font-size:14px;font-weight:600">Dr. Anita Rao · 04:12</div>
<div class="glass hide-port" style="position:absolute;right:30px;top:220px;width:240px;padding:12px"><div class="tiny" style="color:#FFB15C;font-weight:700">SHARED BY DR. ANITA</div><div style="height:150px;display:flex;justify-content:center">{body("clay_34", 150)}</div><div class="small" style="font-weight:600">Cat and camel · demo</div></div>
<div class="row" style="position:absolute;left:0;right:0;bottom:34px;justify-content:center;gap:16px">{"".join(f'<div class="glass" style="width:64px;height:64px;border-radius:50%;display:grid;place-items:center">{ic(i, 24)}</div>' for i in ["mic", "video", "speaker", "chat"])}<div style="width:64px;height:64px;border-radius:50%;background:#C62828;display:grid;place-items:center;color:#fff">{ic("phone", 24)}</div></div>''', "dark"))


def month():
    cells = "".join(f'<div class="tiny muted" style="text-align:center;font-weight:700">{d}</div>' for d in "MTWTFSS") + "<div></div>"  # 1 Dec 2026 is a Tuesday
    for d in range(1, 32):
        sel = d == 9
        avail = d in (8, 9, 10, 11, 12, 15, 16, 17, 18)
        st = "background:#003F63;color:#fff" if sel else ("background:#FFF1E3;color:#8A3700;font-weight:700" if avail else "color:#9AA6AF")
        cells += f'<div style="height:42px;border-radius:12px;display:grid;place-items:center;font-size:14.5px;{st}">{d}</div>'
    return f'<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:6px">{cells}</div>'


wadd("WP17", G3, "Book a video visit", "Month calendar on the left (days with free times in orange); the times for the chosen day on the right.",
     wapp("Care", f'''{wtop("Book a video visit", back=True, right=None)}
<div class="wg cols" style="grid-template-columns:1.1fr 1fr">{card(f'<div class="row between" style="margin-bottom:14px"><div class="h3">December 2026</div><div class="row" style="gap:6px"><div class="iconbtn" style="width:36px;height:36px">{ic("back", 16)}</div><div class="iconbtn" style="width:36px;height:36px">{ic("chev", 16)}</div></div></div><div style="margin-left:-2px">' + month().replace('<div class="tiny muted"', '<div class="tiny muted"', 1) + '</div>', "padding:22px")}
<div class="stack">{card(f'<div class="row">{person(50, 1)}<div><div class="h3">Dr. Anita Rao</div><div class="small muted">30 min · included in your plan</div></div></div>', "padding:16px 18px")}
<div class="h3">Wednesday, 9 December</div><div class="g3">{"".join(f'<div class="chip {"on" if k == 3 else ""}" style="justify-content:center">{t}</div>' for k, t in enumerate(slots))}</div>
<div class="btn" style="margin-top:8px">Book 12:30 pm</div><div class="tiny muted" style="text-align:center">You'll get a reminder 1 hour before, on WhatsApp and in the app.</div></div></div>'''))

# ---- Kin ----
kin_rows = (f'<div class="li">{person(48, 4)}<div style="flex:1"><div class="h3" style="font-size:15.5px">Asha Mehta</div><div class="small muted">Wife · sees streak and sessions</div></div><span class="small" style="font-weight:600;color:#B84A00">Edit access</span></div>'
            f'<div class="li">{person(48, 2)}<div style="flex:1"><div class="h3" style="font-size:15.5px">Kabir Mehta</div><div class="small muted">Son · sees streak only</div></div><span class="small" style="font-weight:600;color:#B84A00">Edit access</span></div>'
            f'<div class="li"><div class="tile" style="width:48px;height:48px;border-radius:50%">{ic("clock", 20)}</div><div style="flex:1"><div class="h3" style="font-size:15.5px">Ravi Mehta</div><div class="small muted">Brother · waiting for your approval</div></div><span class="pill o">Review</span></div>')
wadd("WP18", G4, "Kin", "Family list with what each can see on the left; latest cheers and video messages on the right.",
     wapp("Kin", f'''{wtop("Kynex Kin")}<div class="wg cols" style="grid-template-columns:1.2fr 1fr"><div class="stack">
{card(f'<div class="row">{person(50, 4, "#fff")}{person(50, 2, "#fff")}<div style="margin-left:8px;flex:1"><div class="h3">2 people cheering you on</div><div class="small muted">You decide what they can see</div></div><div class="btn sm">{ic("plus", 16)} Invite family</div></div>', "padding:20px", "warm")}
{card(kin_rows, "padding:4px 18px")}</div><div class="stack"><div class="h3">Latest cheers</div>
{card(f'<div style="height:170px;border-radius:16px;background:linear-gradient(160deg,#F6DCC9,#E7BFA4);position:relative;display:grid;place-items:center">{person(110, 4)}<div style="position:absolute;width:58px;height:58px;border-radius:50%;background:rgba(255,255,255,.92);display:grid;place-items:center">{ic("play", 24)}</div></div><div class="small" style="margin-top:10px"><b>Asha</b> sent a video: "So proud of you!" · yesterday</div>', "padding:14px")}
{card(f'<div class="row">{person(42, 2)}<div class="small" style="flex:1"><b>Kabir</b> sent a cheer for your 12-day streak</div><span class="tiny muted">2 d</span></div>', "padding:14px 16px")}</div></div>'''))

wadd("WP19", G4, "Approve a Kin member", "Centred window with back/close. Who entered the code, and what they may see, or deny.",
     wapp("Kin", wtop("Kynex Kin") + card(kin_rows, "padding:4px 18px;max-width:680px"),
          overlay=f'''<div class="wscrim"></div><div class="wmodal" style="width:560px"><div class="row between"><div class="tb-back">{ic("back", 20)}</div><div class="iconbtn">{ic("x", 18)}</div></div>
<div style="text-align:center">{person(90, 5)}<div class="h2" style="margin-top:10px">Ravi Mehta wants to join</div><div class="small muted" style="margin-top:4px">Entered your code from +91 98190 ••• 21, today at 9:12 am</div></div>
<div class="h3" style="margin:18px 0 8px">What Ravi can see</div>{card("".join(f'<div class="li"><div style="flex:1" class="small"><b>{t}</b></div>{toggle(on)}</div>' for t, on in [("Streak and sessions done", True), ("Life Goal progress", True), ("Pain scores", False), ("Session videos", False)]), "padding:2px 16px;box-shadow:none")}
<div class="row" style="gap:12px;margin-top:18px"><div class="btn ghost" style="color:#C62828;width:140px">Deny</div><div class="btn" style="flex:1">Approve Ravi</div></div></div>'''))

wadd("WP20", G4, "Kin viewer (simple)", "What family sees on a computer or tablet: one centred column, done today, streak, goal, two ways to cheer. No menu.",
     wfull(f'''<div style="position:absolute;inset:0;padding:26px 48px"><div class="row between">{logo()}<div class="row" style="gap:10px"><span class="small muted">You're Rahul's Kin</span><div class="acct">{person(40, 4)}</div></div></div>
<div style="width:min(620px,92%);margin:30px auto 0" class="stack"><div class="h1">Rahul's recovery</div>
{card(f'<div class="row" style="gap:18px"><div class="tile" style="background:rgba(126,226,174,.18);color:#7EE2AE;width:64px;height:64px;border-radius:50%">{ic("check", 30, 2.6)}</div><div><div class="h2">Today&rsquo;s session done</div><div class="small muted">Finished at 7:42 am</div></div></div>', "padding:24px", "navy")}
<div class="g2">{card('<div class="tiny muted" style="font-weight:600">Streak</div><div style="font-size:34px;font-weight:700">13 <span class="small muted">days</span></div>', "padding:18px")}{card(f'<div class="row">{scene(0.6, "mist", u="kinw", w=90, h=60)}<div><div class="tiny muted" style="font-weight:600">Life Goal</div><div style="font-size:26px;font-weight:700">3<span class="small muted">/5</span></div></div></div>', "padding:14px")}</div>
<div class="g2"><div class="btn">{ic("heart", 18)} Send a cheer</div><div class="btn sec">{ic("video", 18)} Record a video</div></div></div></div>'''))

# ---- Learn and account ----
wadd("WP21", G5, "Learn", "Featured read across the top; articles and your exercises as a grid of cards.",
     wapp("Learn", f'''{wtop("Learn", search="Search exercises and articles")}
{card(f'<div class="row" style="gap:20px"><div style="flex:1"><div class="tiny" style="color:#FFB15C;font-weight:700">READ · 3 MIN</div><div class="h2" style="margin-top:6px">Why your back feels stiff in the morning</div><div class="small muted" style="margin-top:6px">And the two-minute routine that helps.</div></div><div style="width:200px;height:150px;overflow:hidden">{body("lowback_zoom", 150)}</div></div>', "padding:22px 26px;overflow:hidden", "navy")}
<div class="h3" style="margin:22px 0 12px">Your exercises</div><div class="wg" style="grid-template-columns:repeat(4,1fr);gap:14px">{"".join(card(f'<div style="height:150px;border-radius:16px;background:#F4EFE6;display:flex;justify-content:center;overflow:hidden">{body(b, 170, "margin-top:-4px")}</div><div class="h3" style="font-size:15px;margin-top:10px">{n}</div><div class="tiny muted">{d}</div>', "padding:12px") for n, d, b in exs[:4])}</div>'''))

wadd("WP22", G5, "Exercise info", "Demo video large on the left; muscles on the 3D body and the steps on the right; common mistakes under the video.",
     wapp("Learn", f'''{wtop("Pelvic tilt", "Learn · Your exercises", back=True, right=None)}
<div class="wg cols" style="grid-template-columns:1.3fr 1fr;flex:1"><div class="stack"><div style="height:400px;border-radius:24px;overflow:hidden;position:relative;background:linear-gradient(160deg,#F4EAE0,#E3D2C1)"><div style="position:absolute;left:12%;bottom:-40px">{body("clay_34", 460)}</div>
<div style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:76px;height:76px;border-radius:50%;background:rgba(255,255,255,.92);display:grid;place-items:center">{ic("play", 30)}</div><span class="pill" style="position:absolute;left:14px;top:14px;background:rgba(255,255,255,.85)">Demo · 0:24</span></div>
{card('<div class="h3" style="margin-bottom:6px">Common mistakes</div><div class="small muted">Holding your breath · lifting the hips off the floor · rushing the hold</div>', "padding:16px 18px")}</div>
<div class="stack">{card(f'<div class="row" style="gap:16px"><div style="width:90px;height:170px;display:flex;justify-content:center">{body("core", 170)}</div><div class="stack s8"><div class="h3">Works</div><div class="chips"><span class="pill o">Abdominals</span><span class="pill o">Glutes</span><span class="pill">Lower back</span></div><div class="small muted">10 reps · 2 sets · Beginner</div></div></div>', "padding:16px 18px")}
{card('<div class="h3" style="margin-bottom:10px">Steps</div><div class="stack s8 small">' + "".join(f'<div class="row top" style="gap:10px"><b style="width:22px;height:22px;border-radius:50%;background:#FFE6CC;color:#A33F00;display:grid;place-items:center;font-size:12px;flex:none">{k + 1}</b><span>{t}</span></div>' for k, t in enumerate(["Lie on your back, knees bent, feet flat.", "Breathe out and gently flatten your lower back to the floor.", "Hold for 3 seconds, then relax."])) + "</div>", "padding:18px")}</div></div>'''))

wadd("WP23", G5, "Recovery certificate", "Certificate shown large in the centre with Share and Download PDF.",
     wapp("Learn", f'''{wtop("Certificate", back=True, right=f'<div class="row" style="gap:10px"><div class="btn sec sm">Download PDF</div><div class="btn sm">{ic("send", 16)} Share</div></div>')}
<div style="flex:1;display:grid;place-items:center"><div class="card" style="width:640px;padding:0;overflow:hidden;border:none;box-shadow:0 24px 50px -20px rgba(11,34,51,.45)"><div style="padding:34px 40px;text-align:center;background:radial-gradient(90% 60% at 50% 0%,#FFE9D2,#fff 70%);border:10px solid #fff;outline:1.5px solid #E8D7C2;outline-offset:-18px">
<div class="row" style="justify-content:center;gap:8px"><div style="width:30px;height:30px;border-radius:9px;background:linear-gradient(135deg,#FFB15C,#FF7800);display:grid;place-items:center;font-weight:800;color:#0B2233">K</div><b>Kynex by QI Spine</b></div>
<div class="eyebrow" style="margin-top:22px;color:#B84A00">Certificate of recovery</div><div style="font-size:40px;font-weight:700;letter-spacing:-.03em;margin:10px 0 4px">Rahul Mehta</div><div class="muted">completed an 8-week lower back programme with 48 sessions and Form Mastery 91</div>
<div style="margin:20px auto 6px;display:flex;justify-content:center">{medal("award", size=80)}</div><div class="row between small muted" style="margin-top:16px;text-align:left"><span>Dr. Anita Rao<br><b style="color:#0B2233">Physiotherapist</b></span><span style="text-align:right">2 February 2027<br><b style="color:#0B2233">QI Spine Andheri</b></span></div></div></div></div>'''))

ACC = [("user", "Profile", "Name, birthday, city, email"), ("globe", "Language", "English"), ("moon", "Appearance", "Light · Dark · Automatic"), ("bell", "Reminders", "7:00 am every day"),
       ("lock", "PIN and fingerprint", "PIN on · fingerprint on"), ("cam", "App permissions", "Camera, microphone, notifications on · contacts off"), ("shield", "Privacy and consent", "Consents given 2 Dec 2026"), ("play", "Watch the tutorial again", "1 min 30 s"), ("card", "Plan and billing", "8-week back plan")]


def acct_list(on):
    return card("".join(f'<div class="li" style="{"background:#FFF6EC;margin:0 -12px;padding:12px;border-radius:14px" if t == on else ""}"><div class="tile b" style="width:40px;height:40px;border-radius:12px">{ic(i, 19)}</div><div style="flex:1"><div class="h3" style="font-size:15px">{t}</div><div class="tiny muted">{d}</div></div>{ic("chev", 18)}</div>' for i, t, d in ACC)
                + f'<div class="li" style="color:#C62828;font-weight:600">{ic("logout", 18)} Sign out</div>', "padding:4px 16px")


wadd("WP24", G5, "Account", "Settings list on the left, the chosen section on the right (here: Profile). Opened from the photo top right or Account in the side menu.",
     wapp("", f'''{wtop("Account", back=True, right=None)}<div class="wg cols" style="grid-template-columns:380px 1fr">{acct_list("Profile")}
{card(f'<div class="row" style="gap:16px">{person(80, 0, "#FF7800")}<div><div class="h2">Rahul Mehta</div><div class="small muted">Patient since 30 Nov 2026 · QI Spine Andheri</div></div></div><div class="g2" style="margin-top:22px"><div class="field"><label>Full name</label><div class="v">Rahul Mehta</div></div><div class="field"><label>Mobile</label><div class="v">+91 98200 41173</div></div><div class="field"><label>Date of birth</label><div class="v">14 March 1985 <span class="pill" style="margin-left:auto">41</span></div></div><div class="field"><label>Gender</label><div class="v">Male</div></div><div class="field"><label>City</label><div class="v">Varanasi, Uttar Pradesh</div></div><div class="field"><label>Email</label><div class="v ph2">Add email</div></div></div><div class="btn" style="margin-top:20px;width:200px">Save</div>', "padding:24px")}</div>'''))

wadd("WP25", G5, "Privacy and consent", "Same two-pane Account page with Privacy open: the three consents with dates, download or delete data, Kin access.",
     wapp("", f'''{wtop("Account", back=True, right=None)}<div class="wg cols" style="grid-template-columns:380px 1fr">{acct_list("Privacy and consent")}
<div class="stack">{card("".join(f'<div class="li"><div style="flex:1"><div class="h3" style="font-size:15px">{t}</div><div class="small muted">{d}</div></div>{tg}</div>' for t, d, tg in [("Terms and privacy", "Accepted 2 Dec 2026 · version 1.0", '<span class="small" style="font-weight:600;color:#B84A00">View</span>'), ("AI consent", "Allow QI Spine to use my exercise videos and progress data to improve Kynex. Given 2 Dec 2026.", '<span class="small" style="font-weight:600;color:#B84A00">View</span>')]), "padding:4px 20px")}
{card("".join(f'<div class="li">{ic(i, 20)}<div style="flex:1" class="h3">{t}</div>{ic("chev", 18)}</div>' for i, t in [("doc", "Download my data"), ("kin", "Manage Kin access"), ("eye", "Who has viewed my data")]), "padding:4px 20px")}
<div class="btn sec" style="color:#C62828;border-color:#F0C9C9;width:260px">Delete my account</div></div></div>'''))

wadd("WP26", G5, "Direct patient: plan and trial", "For people without a centre: the suggested plan, what's included, and the free trial, side by side.",
     wfull(f'''<div style="position:absolute;inset:0;padding:30px 56px;display:flex;flex-direction:column"><div class="row between">{logo()}<div class="acct">{person(40, 0)}</div></div>
<div class="wg cols" style="grid-template-columns:1.2fr 1fr;flex:1;align-items:center;gap:40px"><div><div class="eyebrow" style="color:#B84A00">Your suggested plan</div><div class="h1" style="font-size:44px;margin:8px 0 10px">8-week lower back programme</div>
<div class="muted">Built from your answers and 15 years of QI Spine outcomes. A physio reviews it before you start.</div>
{card("".join(f'<div class="li">{ic("check", 20, 2.4, style="color:#0F7A4F")}<div class="small" style="flex:1"><b>{t}</b></div></div>' for t in ["Daily guided sessions with camera feedback", "Your own physio, chat replies in minutes", "Video visits included", "Pain alerts answered within 60 seconds"]), "margin-top:20px;padding:4px 18px")}</div>
<div class="stack">{card(f'<div style="height:230px;display:flex;justify-content:center;overflow:hidden">{body("lowback34", 260)}</div><div class="row between" style="margin-top:10px"><div><div class="tiny" style="color:#FFB15C;font-weight:700">START FREE</div><div class="h2">7-day trial</div></div><span class="pill" style="background:rgba(255,255,255,.14);color:#fff">Price to be set</span></div>', "padding:22px", "navy")}
<div class="btn">Start my free week</div><div class="btn ghost">{ic("phone", 17)} Talk to the team first</div></div></div></div>'''))

# ---- tablet portrait set (rendered on its own page) ----
wadd("PORT1", G1, "Tablet portrait", "")
