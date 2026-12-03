"""Builds docs/plan/complete/Kynex-Screens-and-Design-v1.pdf (and .html): colour scheme, design system and every screen
in a phone frame and a desktop/tablet frame. Run: python build_mockups.py (needs Microsoft Edge)."""
import pathlib
import subprocess

from mock_base import CSS, FONTS, TOKENS, ic, page, ring, shell
import mock_screens_clinic as clinic
import mock_screens_patient as patient

HERE = pathlib.Path(__file__).resolve().parent
OUT_HTML = HERE.parent / "Kynex-Screens-and-Design-v1.html"
OUT_PDF = HERE.parent / "Kynex-Screens-and-Design-v1.pdf"
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"

INTRO_CSS = """
.cover { background: radial-gradient(70% 90% at 100% 0%, rgba(255,120,0,.35), transparent 55%), linear-gradient(150deg,#00507D,#003F63 55%,#002A44); color:#F7F5EF; padding: 22mm 26mm; justify-content: space-between; }
.cover h1 { font-size: 46pt; font-weight: 700; letter-spacing: -.02em; line-height: 1.05; max-width: 260mm; }
.cover p { font-size: 14pt; color: #C9D7E2; max-width: 230mm; margin-top: 6mm; line-height: 1.45; }
.sw { display:grid; grid-template-columns: repeat(6, 1fr); gap: 5mm; }
.sw .s { border-radius: 14px; overflow: hidden; background:#fff; box-shadow: 0 2px 10px rgba(0,0,0,.06); }
.sw .s i { display:block; height: 26mm; }
.sw .s div { padding: 3mm 4mm; font-size: 9pt; color:#33414c; line-height: 1.35; } .sw .s b { display:block; font-size: 10.5pt; color:#0B2233; }
.two { display:grid; grid-template-columns: 1fr 1fr; gap: 10mm; }
.panel { border-radius: 18px; padding: 7mm; }
.rules { font-size: 10.5pt; color:#33414c; line-height: 1.55; } .rules li { margin: 0 0 1.5mm 5mm; }
.h3x { font-size: 12pt; font-weight: 700; color: #003F63; margin-bottom: 3mm; letter-spacing: .02em; }
.cr { display:flex; gap:3mm; flex-wrap:wrap; } .cr span { padding: 2mm 3.5mm; border-radius: 8px; font-size: 9.5pt; font-weight: 700; }
"""


def swatch(hexv, name, use, ink="#0B2233"):
    return f'<div class="s"><i style="background:{hexv}"></i><div><b>{name}</b>{hexv}<br>{use}</div></div>'


def intro_pages():
    pages = []
    pages.append(f'''<section class="page cover"><div class="brand" style="padding:0;color:#F7F5EF"><span class="mark">K</span><b style="font-size:22px">Kynex</b><em style="color:#C9D7E2;font-size:13px">by QI Spine</em></div>
<div><div style="font-size:10pt;font-weight:700;letter-spacing:.16em;color:#FFB15C;text-transform:uppercase">Screens &amp; design system · v1 for approval</div>
<h1>The premium feel of Oura, the simplicity of Hinge Health, in QI Spine's colours</h1>
<p>Colour scheme, type, texture and finish, then all 44 launch screens. Every screen is shown in the phone layout and the desktop/tablet layout (one shared layout for both), as the app will be built.</p></div>
<div style="display:flex;justify-content:space-between;font-size:10pt;color:#C9D7E2"><span>34 patient app screens · 10 clinic platform screens · light and dark themes</span><span>1 Dec 2026 · Go-live Mon 4 Jan 2027</span></div></section>''')

    L, D = TOKENS["light"], TOKENS["dark"]
    pages.append(f'''<section class="page"><div class="ph"><div><div class="eb">For approval · 1</div><h2>Colour scheme</h2></div><div class="r"><b>Kynex by QI Spine</b>From qispine.com's own stylesheet</div></div>
<div class="h3x">Brand colours (QI Spine)</div>
<div class="sw">{swatch("#FF7800","QI Spine orange","Main buttons, highlights, rings filling")}{swatch("#003F63","QI Spine navy","Headings, premium cards, rings, staff buttons")}{swatch("#ECEADF","Warm cream","App background (light), with a fine paper grain")}{swatch("#FFD9B5","Soft peach","Soft glows, hero backgrounds")}{swatch("#DFEDF8","Calm sky","Information panels, calm states")}{swatch("#0B2233","Ink","Body text and text on orange buttons")}</div>
<div class="h3x" style="margin-top:7mm">Light theme (default) and dark theme</div>
<div class="two"><div class="sw" style="grid-template-columns:repeat(4,1fr)">{swatch(L["bg"],"Background","Cream with grain")}{swatch(L["card"],"Card","White, soft shadow")}{swatch(L["muted"],"Secondary text","5.0 : 1 on cream")}{swatch(L["orangeInk"],"Orange text","Links on light, 5.2 : 1")}</div>
<div class="sw" style="grid-template-columns:repeat(4,1fr)">{swatch(D["bg"],"Dark background","Navy-black + orange glow")}{swatch(D["card"],"Dark card","Deep navy")}{swatch(D["orange"],"Orange (dark)","Brighter, 7.5 : 1")}{swatch(D["ink"],"Dark text","Warm white, 14.8 : 1")}</div></div>
<div class="h3x" style="margin-top:7mm">Status colours (always with an icon or word, never colour alone)</div>
<div class="cr"><span style="background:#E3F3EB;color:#0F7A4F">● Good / done · #0F7A4F</span><span style="background:#FBEEDD;color:#B45309">● Needs a look · #B45309</span><span style="background:#F9E1E1;color:#C62828">● Alert / pain · #C62828</span><span style="background:#DFEDF8;color:#003F63">● Information · #003F63</span></div>
<div class="panel" style="background:#fff;margin-top:6mm;font-size:10.5pt;color:#33414c;line-height:1.55"><b style="color:#0B2233">Readability decision:</b> white text on QI Spine orange is too faint (2.7 : 1; the minimum is 4.5 : 1). So orange buttons use <b>dark ink text (6.2 : 1)</b>. This keeps the true brand orange and passes accessibility for older patients. Staff tools use navy buttons with white text (11 : 1).</div>
<div class="foot"><span>Kynex by QI Spine · Screens &amp; design v1 · 1 Dec 2026</span><span>Page 2</span></div></section>''')

    btns = '<div class="btn" style="width:240px">Start session</div><div class="btn sec" style="width:240px">Secondary</div><div class="btn navy" style="width:240px">Staff action</div>'
    pages.append(f'''<section class="page"><div class="ph"><div><div class="eb">For approval · 2</div><h2>Type, shape, texture &amp; finish</h2></div><div class="r"><b>Kynex by QI Spine</b>Design system</div></div>
<div class="app light" style="{';'.join(f'--{k}:{v}' for k,v in TOKENS['light'].items())};height:auto;flex:1;border-radius:18px;padding:8mm;display:grid;grid-template-columns:1fr 1fr 1fr;gap:8mm;align-content:start">
<div class="stack"><div class="h3x">Type: Plus Jakarta Sans</div><div class="h1" style="font-size:34px">Good morning, Priya</div><div class="h2">Lower back · Level 2</div><div>Body text is 15–17 px, never smaller than 13 px. Short sentences, written to the patient.</div><div class="big">84</div><div class="small muted">Big numbers use the light weight, like Oura.</div></div>
<div class="stack"><div class="h3x">Shape &amp; buttons</div>{btns}<div class="chips"><span class="chip on">Selected</span><span class="chip">Chip</span><span class="pill o">Pill</span><span class="pill g">Done</span></div><div class="small muted">Pill-shaped buttons (54 px tall, easy to tap), 22 px card corners, from QI Spine's site.</div></div>
<div class="stack"><div class="h3x">Texture &amp; finish</div><div class="card hero" style="height:110px;display:flex;align-items:flex-end"><b>Soft orange and peach glow on hero cards</b></div>
<div class="card navyhero" style="height:110px;display:flex;align-items:center;gap:16px">{ring(.7,80,6,"70",color="#FF8A1F",track="rgba(255,255,255,.15)",fs=20,ink="#F7F5EF")}<b>Navy premium cards with thin rings</b></div>
<div class="card" style="height:90px;position:relative;overflow:hidden;padding:0"><div class="cam"></div><div class="glass" style="position:absolute;left:12px;right:12px;bottom:12px;padding:10px 14px;font-weight:700">Frosted glass over the camera</div></div>
<div class="small muted">Fine paper grain on the cream background; soft shadows; no hard lines. Motion: gentle fades and rings that fill, nothing bouncy.</div></div>
</div>
<div class="foot"><span>Kynex by QI Spine · Screens &amp; design v1 · 1 Dec 2026</span><span>Page 3</span></div></section>''')

    pages.append(f'''<section class="page"><div class="ph"><div><div class="eb">For approval · 3</div><h2>Layout rules: one design, two layouts</h2></div><div class="r"><b>Kynex by QI Spine</b>Applies to every screen we build</div></div>
<div class="two" style="flex:1">
<div class="panel" style="background:#fff"><div class="h3x">Phone layout</div><ul class="rules"><li>Bottom tab bar with 5 tabs: <b>Today · Progress · Care · Kin · Learn</b> (clinic: Attention · Patients · Chats · Schedule · Library).</li><li>One column. The main action is always in reach of the thumb.</li><li>Full-screen flows (sign-up, questionnaire, sessions, calls) hide the tabs.</li><li>Minimum tap target 48 px; main buttons 54 px.</li><li>During exercise: voice first, one giant number, coloured screen edge, so nothing needs reading from 2 m away.</li></ul>
<div class="h3x" style="margin-top:5mm">Simplicity rules (Hinge Health)</div><ul class="rules"><li>One question or one main action per screen.</li><li>Tap, don't type. Voice input where typing would be needed.</li><li>Plain words, second person, warm tone; praise good work, not only mistakes.</li></ul></div>
<div class="panel" style="background:#fff"><div class="h3x">Desktop &amp; tablet layout (shared)</div><ul class="rules"><li>The same screens switch to a side navigation and 2–3 column grids from 700 px wide.</li><li>Tablets in landscape use the desktop layout; tablets in portrait use the phone layout, scaled.</li><li>Full-screen flows sit in a centred 560 px column.</li><li>Clinic tools use tables on desktop and compact lists on phones: same data, same actions.</li></ul>
<div class="h3x" style="margin-top:5mm">Premium rules (Oura)</div><ul class="rules"><li>Lots of space; one hero element per screen.</li><li>Scores as thin rings and light big numbers; one simple chart at most.</li><li>Gentle wording: "Needs a look" instead of "bad"; counters that only go up.</li><li>Dark mode switches on automatically at night (or by choice).</li></ul>
<div class="h3x" style="margin-top:5mm">Languages</div><ul class="rules"><li>8 languages; Arabic flips the whole layout right-to-left.</li><li>Layouts allow 40% longer text without breaking.</li></ul></div></div>
<div class="foot"><span>Kynex by QI Spine · Screens &amp; design v1 · 1 Dec 2026</span><span>Page 4</span></div></section>''')
    return pages


def build():
    pages = intro_pages()
    n = len(pages)
    for group, label in [(patient.S, "Patient app"), (clinic.S, "Clinic platform")]:
        for sid, title, content, kw, what, why in group:
            n += 1
            ph = shell(content, **kw)
            pages.append(page(f"{label} · {sid}", title, ph, ph, what, why, n))
    doc = f"<!DOCTYPE html><html><head><meta charset='utf-8'><title>Kynex screens & design v1</title>{FONTS}<style>{CSS}{INTRO_CSS}</style></head><body>{''.join(pages)}</body></html>"
    OUT_HTML.write_text(doc, encoding="utf-8")
    subprocess.run([EDGE, "--headless=new", "--disable-gpu", "--no-pdf-header-footer", "--virtual-time-budget=20000",
                    f"--print-to-pdf={OUT_PDF}", OUT_HTML.as_uri()], check=True, capture_output=True)
    print("wrote", OUT_PDF, "pages:", len(pages))


if __name__ == "__main__":
    build()
