from base import *
from scene import scene

TAG = "Kynex by QI Spine · Mobile screens · final draft · 2 Dec 2026"


def _page(n, eyebrow, title, inner, dark=False):
    bg = "background:radial-gradient(70% 90% at 100% 0%,rgba(255,120,0,.28),transparent 55%),linear-gradient(150deg,#00507D,#003F63 55%,#002A44);color:#F7F5EF" if dark else ""
    return (f'<section class="page" style="{bg}"><div class="ph"><div><div class="eb">{eyebrow}</div><h2 style="{"color:#fff" if dark else ""}">{title}</h2></div>'
            f'<div class="r"><b>Kynex by QI Spine</b>Mobile screens · final draft</div></div>{inner}<div class="foot"><span>{TAG}</span><span>Page {n}</span></div></section>')


def cover():
    return f'''<section class="page" style="background:radial-gradient(60% 90% at 85% 20%,rgba(255,138,31,.30),transparent 60%),linear-gradient(150deg,#0C1E2C,#081620);color:#F7F5EF;padding:18mm 20mm">
<div style="position:absolute;right:40mm;top:10mm">{body("hero34", 820, "filter:drop-shadow(0 0 50px rgba(255,138,31,.35))")}</div>
<div style="position:relative;z-index:2;max-width:200mm"><div class="row" style="gap:12px"><div style="width:52px;height:52px;border-radius:15px;background:linear-gradient(135deg,#FFB15C,#FF7800);display:grid;place-items:center;font-weight:800;color:#0B2233;font-size:26px">K</div>
<div><div style="font-weight:800;font-size:28px;letter-spacing:-.03em">Kynex</div><div style="font-size:13px;color:#A9B7C3;font-weight:600">by QI Spine</div></div></div>
<div style="font-size:12pt;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:#FFB15C;margin-top:30mm">Mobile screens · final draft</div>
<div style="font-size:46pt;font-weight:700;letter-spacing:-.035em;line-height:1.02;margin-top:5mm">Designed for the<br>phone first.</div>
<div style="font-size:13pt;color:#C9D7E2;margin-top:7mm;line-height:1.5;max-width:150mm">Every patient screen redone mobile-first, the new onboarding from welcome to guided tour, the realistic 3D muscle body, Life Goal options (a) and (b), and the physio's clinic screens.</div>
<div style="margin-top:12mm;font-size:10.5pt;color:#A9B7C3">2 December 2026 · final draft for approval · PC and tablet layouts in their own PDF</div></div></section>'''


def changes():
    rows = [("Font", "Inter everywhere (Noto Sans for Indian scripts and Arabic)."), ("Emojis", "None. Line icons, medallions and plain words."),
            ("Layout", "Designed for the phone first: bigger buttons (58 px), one main action per screen, more air."),
            ("Navigation", "Account photo top right on every main screen; back arrow on every inner screen."),
            ("Body", "Realistic 3D male muscle model (Z-Anatomy, free licence with credit). Tapping lights up the muscles. No genitalia."),
            ("Camera", "Stick figures replaced by a 3D mannequin with a glowing outline, and the Kynex Coach in a corner."),
            ("Consent", "One card, three required tick boxes (Terms; accurate health details; use of exercise videos and progress data to improve Kynex) and a one-line disclaimer. Continue only when all three are ticked."),
            ("Sign-in", "Mobile number with country code and an optional WhatsApp tick; OTP every sign-in. After onboarding: a 4-digit PIN, then fingerprint or face unlock."),
            ("Onboarding", "Welcome, OTP, consent, profile, language, then straight to the dashboard (no sparkle). Direct customers answer the questionnaire; then permissions, PIN and the guided tour. Tutorial video moved to Account."),
            ("Questionnaire", "Direct customers only. 64 questions in 7 chapters, 2 to 5 per screen (format F3), with the chapter bar and 'Question n of 64'. Read from the Questions Google Sheet, so questions can change without an app update."),
            ("Permissions", "Camera, microphone, contacts and notifications, asked one at a time: a small pop-up says why, then the phone asks. If one is refused, that feature does not work until it is allowed in Settings. No SMS permission: OTPs fill in automatically."),
            ("Kin viewer", "Much simpler: done today, streak, goal, send a cheer, record a video."),
            ("People", "Placeholder portraits for the care team until real photos arrive.")]
    tr = "".join(f'<tr><td style="width:42mm;font-weight:700;color:#003F63;padding:2.4mm 4mm;border-bottom:1px solid #E4E1D6">{a}</td><td style="padding:2.4mm 4mm;border-bottom:1px solid #E4E1D6;color:#33414c">{b}</td></tr>' for a, b in rows)
    return _page(2, "What changed", "Your review, applied", f'<table style="border-collapse:collapse;font-size:11pt;width:100%;background:#fff;border-radius:14px;overflow:hidden">{tr}</table>')


def design():
    sw = [("#FF7800", "QI orange", "Main buttons (dark text)"), ("#003F63", "QI navy", "Premium cards, rings"), ("#F7F5EF", "Cream", "Light background"),
          ("#FFE6CC", "Peach", "Selected states"), ("#0B2233", "Ink", "Text"), ("#081620", "Night", "Dark mode, welcome"), ("#C62828", "Alert red", "Pain and urgent only"), ("#0F7A4F", "Green", "Done, on duty")]
    cells = "".join(f'<div style="flex:1"><div style="height:30mm;border-radius:14px;background:{c};border:1px solid #E4E1D6"></div><div style="font-weight:700;margin-top:2mm;font-size:10pt">{n}</div><div style="font-size:8.5pt;color:#5B6B78">{c} · {u}</div></div>' for c, n, u in sw)
    type_ = '''<div style="background:#fff;border-radius:16px;padding:7mm;flex:1.2"><div class="eb" style="font-size:8pt;font-weight:700;letter-spacing:.14em;color:#C2410C">TYPE · INTER</div>
<div style="font-size:30pt;font-weight:700;letter-spacing:-.03em;margin-top:3mm">Good morning, Rahul</div><div style="font-size:16pt;font-weight:700;letter-spacing:-.02em;margin-top:2mm">Lower back · Day 9</div>
<div style="font-size:11pt;color:#5B6B78;margin-top:2mm">Body text at 15 px on phones. Numbers use light weights for a calm, premium feel.</div>
<div style="font-size:38pt;font-weight:300;letter-spacing:-.04em;margin-top:2mm">84<span style="font-size:14pt;color:#5B6B78">/100</span></div></div>'''
    btns = f'''<div style="background:#fff;border-radius:16px;padding:7mm;flex:1"><div style="font-size:8pt;font-weight:700;letter-spacing:.14em;color:#C2410C">BUTTONS AND SHAPES</div>
<div class="btn" style="margin-top:4mm;width:260px">Start session</div><div class="btn sec" style="margin-top:3mm;width:260px">Secondary</div>
<div class="row" style="margin-top:4mm;gap:10px">{medal("star", size=56)}{medal("flame", size=56)}{medal("award", size=56, locked=True)}</div>
<div style="font-size:9pt;color:#5B6B78;margin-top:3mm">Pill buttons, 24 px cards, soft shadows. Orange buttons use dark ink text (6:1 contrast).</div></div>'''
    bodies = f'''<div style="background:linear-gradient(160deg,#0C1E2C,#081620);border-radius:16px;padding:5mm;flex:1.1;display:flex;justify-content:space-around;align-items:flex-end">{body("front", 400)}{body("lowback", 400)}{body("clay_dark", 400, "", "glowfig")}</div>'''
    return _page(3, "Colour, type and finish", "Design system v2", f'<div class="row" style="gap:5mm;align-items:stretch">{cells}</div><div class="row" style="gap:6mm;margin-top:6mm;align-items:stretch;flex:1">{type_}{btns}{bodies}</div>')


def intro_pages():
    return [cover(), changes(), design()]


def lifegoal_page(n, phones_html):
    strips = ""
    for mode, name, desc in [("paint", "Option (a) · Painting", "Starts as a pencil sketch; each milestone paints in more colour."),
                             ("mist", "Option (b) · Mist clearing", "The full scene waits behind mist that lifts at each milestone.")]:
        st = "".join(f'<div style="flex:1"><div style="border-radius:12px;overflow:hidden;box-shadow:0 6px 16px -8px rgba(11,34,51,.4)">{scene(s/5, mode, u=f"st{mode}{s}", w=150, h=98)}</div><div style="font-size:8pt;font-weight:700;color:#5B6B78;margin-top:1.5mm;text-align:center">Stage {s}</div></div>' for s in range(1, 6))
        strips += f'<div style="margin-bottom:7mm"><div style="font-size:12pt;font-weight:700;color:#0B2233">{name}</div><div style="font-size:9pt;color:#5B6B78;margin:1mm 0 3mm">{desc}</div><div class="row" style="gap:3mm;align-items:flex-start">{st}</div></div>'
    strips += '<div style="font-size:9pt;color:#33414c;background:#fff;border-radius:12px;padding:4mm 5mm;line-height:1.5"><b>Motion:</b> see the two short videos (Kynex-LifeGoal-a-Painting.mp4 and Kynex-LifeGoal-b-Mist.mp4). Each patient\'s own goal gets its own scene from the Life Goals sheet; the AI pipeline paints each in the same style.</div>'
    return (f'<section class="page"><div class="ph"><div><div class="eb">Life Goal unlocking</div><h2>Life Goal: (b) Mist clearing, chosen</h2></div>'
            f'<div class="r"><b>Kynex by QI Spine</b>Mobile screens · final draft</div></div><div class="row" style="gap:9mm;align-items:flex-start;flex:1">{phones_html}<div style="flex:1">{strips}</div></div>'
            f'<div class="foot"><span>{TAG}</span><span>Page {n}</span></div></section>')
