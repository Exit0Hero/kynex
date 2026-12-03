"""Design system + shells for the Kynex mockups. Every screen is written once and shown in a phone frame and a
desktop/tablet frame; container queries switch the layout, exactly as the real app will."""

FONTS = '<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800&display=swap" rel="stylesheet">'

GRAIN = ("url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'>"
         "<filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/>"
         "<feColorMatrix values='0 0 0 0 0.2  0 0 0 0 0.15  0 0 0 0 0.1  0 0 0 .05 0'/></filter>"
         "<rect width='100%' height='100%' filter='url(%23n)'/></svg>\")")

TOKENS = {
    "light": {"bg": "#F7F5EF", "bg2": "#ECEADF", "card": "#FFFFFF", "ink": "#0B2233", "navy": "#003F63", "muted": "#5B6B78",
              "line": "#E4E1D6", "orange": "#FF7800", "orangeInk": "#C2410C", "peach": "#FFD9B5", "sky": "#DFEDF8",
              "good": "#0F7A4F", "warn": "#B45309", "alert": "#C62828", "ring": "#003F63", "track": "#E4E1D6"},
    "dark": {"bg": "#0A1A26", "bg2": "#0F2231", "card": "#13293A", "ink": "#EDEBE7", "navy": "#9CC3DE", "muted": "#9FB0BE",
             "line": "rgba(255,255,255,.08)", "orange": "#FF8A1F", "orangeInk": "#FFB15C", "peach": "#3A2A1E", "sky": "#16324A",
             "good": "#4CC38A", "warn": "#F0B35A", "alert": "#FF6B6B", "ring": "#EDEBE7", "track": "rgba(255,255,255,.1)"},
}


def theme_vars(t):
    return ";".join(f"--{k}:{v}" for k, v in TOKENS[t].items())


ICONS = {
    "home": '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    "chart": '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    "care": '<path d="M12 21s-7-4.5-9.5-9A5 5 0 0 1 12 6a5 5 0 0 1 9.5 6c-2.5 4.5-9.5 9-9.5 9z"/>',
    "kin": '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17.5" cy="9" r="2.5"/><path d="M16 14.2a5 5 0 0 1 6 5.8"/>',
    "book": '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 5v16"/>',
    "play": '<path d="M7 4l13 8-13 8z"/>',
    "chat": '<path d="M4 5h16v11H9l-5 4z"/>',
    "video": '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3z"/>',
    "phone": '<path d="M5 3h4l2 5-3 2a11 11 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
    "bell": '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0"/>',
    "gear": '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
    "check": '<path d="M5 12l5 5 9-10"/>',
    "flame": '<path d="M12 22c4 0 7-3 7-7 0-5-5-7-5-12-3 2-4 5-4 7-1-1-2-2-2-4-2 2-3 5-3 9 0 4 3 7 7 7z"/>',
    "star": '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    "cam": '<rect x="3" y="7" width="18" height="13" rx="2"/><circle cx="12" cy="13.5" r="3.5"/><path d="M8 7l2-3h4l2 3"/>',
    "mic": '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    "speaker": '<path d="M4 9h4l5-4v14l-5-4H4zM16 8a5 5 0 0 1 0 8M18.5 5.5a9 9 0 0 1 0 13"/>',
    "users": '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M19 14.5a6.5 6.5 0 0 1 2.5 5.5"/>',
    "alert": '<path d="M12 3l10 18H2zM12 10v5M12 18v.5"/>',
    "cal": '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    "list": '<path d="M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5"/>',
    "chev": '<path d="M9 5l7 7-7 7"/>',
    "back": '<path d="M15 5l-7 7 7 7"/>',
    "plus": '<path d="M12 5v14M5 12h14"/>',
    "lock": '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    "send": '<path d="M3 11l18-8-8 18-2-8z"/>',
    "heart": '<path d="M12 21s-7-4.5-9.5-9A5 5 0 0 1 12 6a5 5 0 0 1 9.5 6c-2.5 4.5-9.5 9-9.5 9z"/>',
    "door": '<path d="M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17M3 21h18M15 12h.5"/>',
    "body": '<circle cx="12" cy="4.5" r="2.5"/><path d="M12 7v8M7 10h10M12 15l-3 6M12 15l3 6"/>',
    "info": '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
    "pause": '<path d="M8 5v14M16 5v14"/>',
    "x": '<path d="M6 6l12 12M18 6L6 18"/>',
    "search": '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    "filter": '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
    "award": '<circle cx="12" cy="9" r="6"/><path d="M8.5 14L7 22l5-3 5 3-1.5-8"/>',
    "drop": '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
}


def ic(name, size=20, sw=1.9, cls=""):
    return (f'<svg class="ic {cls}" width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
            f'stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round">{ICONS[name]}</svg>')


def ring(pct, size=120, sw=8, label="", sub="", color="var(--ring)", track="var(--track)", fs=30, ink="var(--ink)"):
    import math
    r = (size - sw) / 2
    c = 2 * math.pi * r
    return (f'<svg class="ring" width="{size}" height="{size}" viewBox="0 0 {size} {size}"><circle cx="{size/2}" cy="{size/2}" r="{r}" fill="none" stroke="{track}" stroke-width="{sw}"/>'
            f'<circle cx="{size/2}" cy="{size/2}" r="{r}" fill="none" stroke="{color}" stroke-width="{sw}" stroke-linecap="round" stroke-dasharray="{c*pct:.1f} {c:.1f}" transform="rotate(-90 {size/2} {size/2})"/>'
            f'<text x="50%" y="{"46%" if sub else "50%"}" text-anchor="middle" dominant-baseline="middle" font-size="{fs}" font-weight="300" fill="{ink}">{label}</text>'
            + (f'<text x="50%" y="68%" text-anchor="middle" font-size="{max(9, fs*0.32):.0f}" fill="var(--muted)" font-weight="600" letter-spacing=".5">{sub}</text>' if sub else "") + "</svg>")


PATIENT_TABS = [("Today", "home"), ("Progress", "chart"), ("Care", "care"), ("Kin", "kin"), ("Learn", "book")]
CLINIC_TABS = [("Attention", "alert"), ("Patients", "users"), ("Chats", "chat"), ("Schedule", "cal"), ("Library", "list")]


def shell(content, surface="patient", tab=None, theme="light", chrome="tabs", title=""):
    """chrome: 'tabs' = app shell with navigation; 'full' = full-screen flow (no nav)."""
    tabs = PATIENT_TABS if surface == "patient" else CLINIC_TABS
    if chrome == "tabs":
        side = "".join(f'<a class="{"on" if t == tab else ""}">{ic(i, 20)}<span>{t}</span></a>' for t, i in tabs)
        brand = ('<div class="brand"><span class="mark">K</span><b>Kynex</b><em>by QI Spine</em></div>' if surface == "patient"
                 else '<div class="brand"><span class="mark">K</span><b>Kynex</b><em>Clinic</em></div>')
        who = ('<div class="me"><span class="av" style="background:linear-gradient(135deg,#FFD9B5,#FF7800)"></span><div><b>Priya Sharma</b><small>Lower back · week 3</small></div></div>' if surface == "patient"
               else '<div class="me"><span class="av" style="background:linear-gradient(135deg,#DFEDF8,#003F63)"></span><div><b>Dr. Anita Rao</b><small>Andheri · <i class="dot on"></i> On duty</small></div></div>')
        nav_side = f'<aside class="side">{brand}<nav>{side}</nav>{who}</aside>'
        items = "".join('<a class="%s">%s<span>%s</span></a>' % ("on" if t == tab else "", ic(i, 22), t) for t, i in tabs)
        nav_bottom = f'<nav class="bottom">{items}</nav>'
        return f'<div class="app {theme} {surface}" style="{theme_vars(theme)}">{nav_side}<main class="main">{content}</main>{nav_bottom}</div>'
    return f'<div class="app {theme} {surface} fullscr" style="{theme_vars(theme)}"><main class="main full">{content}</main></div>'


CSS = r"""
@page { size: 420mm 236mm; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font-family: 'Plus Jakarta Sans', 'Segoe UI', sans-serif; background: #d9d6cc; }
.page { width: 420mm; height: 236mm; padding: 9mm 12mm 7mm; page-break-after: always; position: relative; overflow: hidden;
        background: #F3F1EA; display: flex; flex-direction: column; }
.page:last-child { page-break-after: auto; }
.ph { display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 5mm; }
.ph .eb { font-size: 8.5pt; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: #C2410C; }
.ph h2 { font-size: 20pt; font-weight: 700; color: #0B2233; letter-spacing: -.01em; }
.ph .r { text-align: right; font-size: 9pt; color: #5B6B78; } .ph .r b { display: block; color: #003F63; font-size: 10.5pt; }
.stage { flex: 1; display: flex; gap: 12mm; align-items: flex-start; }
.col-phone { display: flex; flex-direction: column; align-items: center; gap: 3mm; }
.col-desk { flex: 1; display: flex; flex-direction: column; gap: 4mm; }
.lbl { font-size: 8pt; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: #8a8f88; }
.phoneframe { width: 300px; height: 650px; border-radius: 44px; background: #0d1114; padding: 9px; box-shadow: 0 18px 40px rgba(11,34,51,.25); }
.phoneframe .screen { width: 390px; height: 844px; transform: scale(.7333); transform-origin: 0 0; border-radius: 46px; overflow: hidden; position: relative; }
.deskframe { width: 1000px; height: 625px; border-radius: 14px; background: #0d1114; padding: 10px 10px 10px; box-shadow: 0 18px 40px rgba(11,34,51,.22); }
.deskframe .screen { width: 1280px; height: 800px; transform: scale(.7656); transform-origin: 0 0; border-radius: 6px; overflow: hidden; position: relative; }
.notes { display: grid; grid-template-columns: 1.3fr 1fr; gap: 8mm; font-size: 9.6pt; color: #33414c; line-height: 1.45; }
.notes h4 { font-size: 9pt; letter-spacing: .1em; text-transform: uppercase; color: #003F63; margin-bottom: 1.5mm; }
.notes ul { padding-left: 4.5mm; } .notes li { margin-bottom: 1mm; }
.foot { position: absolute; bottom: 4mm; left: 12mm; right: 12mm; display: flex; justify-content: space-between; font-size: 7.5pt; color: #8a8f88; }

/* ============ APP ============ */
.app { container: app / inline-size; width: 100%; height: 100%; background: var(--bg); color: var(--ink); position: relative; display: flex; font-size: 15px; line-height: 1.4; overflow: hidden; }
.app.light { background-image: GRAIN; }
.app.dark { background: radial-gradient(120% 60% at 100% 0%, rgba(255,120,0,.10), transparent 60%), var(--bg); }
.app .ic { flex: none; }
.side { display: none; }
.main { flex: 1; overflow: hidden; padding: 58px 20px 100px; position: relative; }
.main.full { padding: 58px 22px 30px; }
.bottom { position: absolute; left: 0; right: 0; bottom: 0; height: 84px; padding: 8px 6px 22px; display: flex; justify-content: space-around;
          background: color-mix(in srgb, var(--card) 88%, transparent); backdrop-filter: blur(14px); border-top: 1px solid var(--line); }
.bottom a { display: flex; flex-direction: column; align-items: center; gap: 3px; font-size: 11px; font-weight: 600; color: var(--muted); width: 64px; }
.bottom a.on { color: var(--ink); } .bottom a.on .ic { color: var(--orangeInk); }
@container app (min-width: 700px) {
  .side { display: flex; flex-direction: column; width: 240px; flex: none; padding: 26px 16px; background: var(--card); border-right: 1px solid var(--line); }
  .app.dark .side { background: #0C2030; }
  .bottom { display: none; }
  .main { padding: 34px 40px 30px; }
  .main.full { padding: 40px 0; display: flex; flex-direction: column; align-items: center; }
  .main.full > .wrap { width: 560px; }
  .p-only { display: none !important; }
  .g2 { grid-template-columns: 1fr 1fr !important; } .g3 { grid-template-columns: 1fr 1fr 1fr !important; }
  .g21 { grid-template-columns: 1.6fr 1fr !important; } .g12 { grid-template-columns: 1fr 1.6fr !important; }
  .h1 { font-size: 34px !important; }
}
@container app (max-width: 699px) { .d-only { display: none !important; } }
.brand { display: flex; align-items: center; gap: 8px; padding: 0 8px 26px; } .brand b { font-size: 19px; font-weight: 800; letter-spacing: -.02em; }
.brand em { font-style: normal; font-size: 11px; color: var(--muted); font-weight: 600; margin-top: 3px; }
.mark { width: 30px; height: 30px; border-radius: 9px; background: linear-gradient(135deg, #FF9A3C, #FF7800); color: #0B2233; display: grid; place-items: center; font-weight: 800; font-size: 16px; }
.side nav { display: flex; flex-direction: column; gap: 4px; flex: 1; }
.side nav a { display: flex; align-items: center; gap: 12px; padding: 11px 12px; border-radius: 12px; font-weight: 600; font-size: 14.5px; color: var(--muted); }
.side nav a.on { background: var(--bg); color: var(--ink); box-shadow: inset 3px 0 0 var(--orange); } .side nav a.on .ic { color: var(--orangeInk); }
.me { display: flex; gap: 10px; align-items: center; padding: 10px 8px; border-top: 1px solid var(--line); }
.me b { display: block; font-size: 13.5px; } .me small { font-size: 11.5px; color: var(--muted); }
.av { width: 38px; height: 38px; border-radius: 50%; flex: none; display: inline-block; }
.dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: var(--muted); vertical-align: middle; } .dot.on { background: var(--good); }

.eyebrow { font-size: 12px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: var(--muted); }
.h1 { font-size: 28px; font-weight: 700; letter-spacing: -.02em; line-height: 1.15; }
.h2 { font-size: 20px; font-weight: 700; letter-spacing: -.01em; }
.h3 { font-size: 16px; font-weight: 700; }
.muted { color: var(--muted); } .small { font-size: 13px; } .tiny { font-size: 11.5px; }
.big { font-size: 56px; font-weight: 300; letter-spacing: -.03em; line-height: 1; }
.card { background: var(--card); border-radius: 22px; padding: 18px; box-shadow: 0 1px 2px rgba(11,34,51,.04), 0 8px 24px rgba(11,34,51,.06); border: 1px solid var(--line); }
.app.dark .card { box-shadow: none; }
.hero { position: relative; overflow: hidden; background: radial-gradient(90% 120% at 100% 0%, rgba(255,120,0,.22), transparent 55%), radial-gradient(80% 90% at 0% 100%, rgba(255,217,181,.55), transparent 60%), var(--card); }
.app.dark .hero { background: radial-gradient(90% 120% at 100% 0%, rgba(255,138,31,.28), transparent 55%), linear-gradient(160deg, #16324A, #0F2231); }
.navyhero { background: radial-gradient(90% 120% at 100% 0%, rgba(255,120,0,.35), transparent 50%), linear-gradient(150deg, #00507D, #003F63 55%, #002A44); color: #F7F5EF; border: none; }
.navyhero .muted { color: #B7C8D6; }
.stack { display: flex; flex-direction: column; gap: 14px; }
.row { display: flex; align-items: center; gap: 12px; } .between { justify-content: space-between; }
.grid { display: grid; gap: 14px; grid-template-columns: 1fr; }
.btn { display: flex; align-items: center; justify-content: center; gap: 8px; height: 54px; border-radius: 999px; background: var(--orange); color: #0B2233; font-weight: 700; font-size: 16px; box-shadow: 0 6px 18px rgba(255,120,0,.28); }
.btn.sec { background: transparent; color: var(--ink); border: 1.5px solid var(--line); box-shadow: none; }
.btn.navy { background: #003F63; color: #F7F5EF; box-shadow: none; }
.btn.danger { background: var(--alert); color: #fff; box-shadow: none; }
.btn.sm { height: 40px; font-size: 14px; padding: 0 16px; }
.chip { display: inline-flex; align-items: center; gap: 6px; padding: 10px 14px; border-radius: 999px; background: var(--card); border: 1.5px solid var(--line); font-weight: 600; font-size: 14px; }
.chip.on { border-color: var(--orange); background: color-mix(in srgb, var(--orange) 12%, var(--card)); }
.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.pill { display: inline-flex; align-items: center; gap: 5px; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; background: var(--sky); color: var(--navy); }
.pill.o { background: color-mix(in srgb, var(--orange) 16%, transparent); color: var(--orangeInk); }
.pill.g { background: color-mix(in srgb, var(--good) 14%, transparent); color: var(--good); }
.pill.r { background: color-mix(in srgb, var(--alert) 14%, transparent); color: var(--alert); }
.pill.w { background: color-mix(in srgb, var(--warn) 16%, transparent); color: var(--warn); }
.bar { height: 8px; border-radius: 9px; background: var(--track); overflow: hidden; } .bar i { display: block; height: 100%; border-radius: 9px; background: var(--orange); }
.li { display: flex; align-items: center; gap: 12px; padding: 12px 0; border-bottom: 1px solid var(--line); } .li:last-child { border-bottom: none; }
.thumb { width: 54px; height: 54px; border-radius: 14px; flex: none; background: linear-gradient(140deg, var(--peach), var(--sky)); display: grid; place-items: center; color: var(--navy); }
.prog { display: flex; gap: 5px; } .prog i { flex: 1; height: 5px; border-radius: 5px; background: var(--track); } .prog i.on { background: var(--orange); }
.bubble { max-width: 82%; padding: 12px 15px; border-radius: 20px 20px 20px 6px; background: var(--card); border: 1px solid var(--line); }
.bubble.me { margin-left: auto; border-radius: 20px 20px 6px 20px; background: #003F63; color: #F7F5EF; border: none; }
.kyn { display: flex; gap: 10px; align-items: flex-end; }
.kav { width: 34px; height: 34px; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #FFB15C, #FF7800 60%, #C2410C); flex: none; box-shadow: 0 0 0 4px color-mix(in srgb, var(--orange) 18%, transparent); }
.topbar { display: flex; align-items: center; justify-content: space-between; margin-bottom: 18px; }
.iconbtn { width: 42px; height: 42px; border-radius: 50%; display: grid; place-items: center; background: var(--card); border: 1px solid var(--line); }
.cam { position: absolute; inset: 0; background: linear-gradient(180deg, #2a3a44 0%, #1b262d 60%, #111a20 100%); }
.cam::after { content: ""; position: absolute; inset: 0; background: radial-gradient(60% 50% at 50% 45%, rgba(255,255,255,.06), transparent 70%); }
.glass { background: rgba(10,26,38,.55); backdrop-filter: blur(16px); border: 1px solid rgba(255,255,255,.12); color: #F7F5EF; border-radius: 22px; }
.seg { display: flex; padding: 4px; background: var(--bg2); border-radius: 999px; } .seg span { flex: 1; text-align: center; padding: 8px 10px; border-radius: 999px; font-weight: 600; font-size: 13px; color: var(--muted); }
.seg span.on { background: var(--card); color: var(--ink); box-shadow: 0 1px 4px rgba(0,0,0,.08); }
.tbl { width: 100%; border-collapse: collapse; font-size: 13.5px; } .tbl th { text-align: left; font-size: 11px; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); padding: 8px 10px; border-bottom: 1px solid var(--line); }
.tbl td { padding: 11px 10px; border-bottom: 1px solid var(--line); vertical-align: middle; }
"""
CSS = CSS.replace("GRAIN", GRAIN)


def page(eyebrow, title, phone_html, desk_html, notes_left, notes_right, num, total_label="Kynex by QI Spine · Screens & design v1 · 1 Dec 2026"):
    nl = "".join(f"<li>{x}</li>" for x in notes_left)
    nr = "".join(f"<li>{x}</li>" for x in notes_right)
    return f'''<section class="page"><div class="ph"><div><div class="eb">{eyebrow}</div><h2>{title}</h2></div><div class="r"><b>Kynex by QI Spine</b>Screens &amp; design · v1</div></div>
<div class="stage"><div class="col-phone"><div class="lbl">Phone</div><div class="phoneframe"><div class="screen">{phone_html}</div></div></div>
<div class="col-desk"><div class="lbl">Desktop &amp; tablet (same layout)</div><div class="deskframe"><div class="screen">{desk_html}</div></div>
<div class="notes"><div><h4>What this screen does</h4><ul>{nl}</ul></div><div><h4>Design decisions</h4><ul>{nr}</ul></div></div></div></div>
<div class="foot"><span>{total_label}</span><span>Page {num}</span></div></section>'''
