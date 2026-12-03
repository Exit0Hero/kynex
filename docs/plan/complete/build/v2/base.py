"""Kynex mockups v2: mobile-first design system. Inter, no emojis, real 3D body renders (assets/), placeholder people."""
import math

A = "assets/"  # relative to the HTML file
FONTS = '<link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap" rel="stylesheet">'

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
    "speaker": '<path d="M4 9h4l5-4v14l-5-4H4zM16 8a5 5 0 0 1 0 8"/>',
    "users": '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M19 14.5a6.5 6.5 0 0 1 2.5 5.5"/>',
    "alert": '<path d="M12 3l10 18H2zM12 10v5M12 18v.5"/>',
    "cal": '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    "list": '<path d="M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5"/>',
    "chev": '<path d="M9 5l7 7-7 7"/>',
    "down": '<path d="M5 9l7 7 7-7"/>',
    "back": '<path d="M15 5l-7 7 7 7"/>',
    "plus": '<path d="M12 5v14M5 12h14"/>',
    "lock": '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    "send": '<path d="M3 11l18-8-8 18-2-8z"/>',
    "heart": '<path d="M12 21s-7-4.5-9.5-9A5 5 0 0 1 12 6a5 5 0 0 1 9.5 6c-2.5 4.5-9.5 9-9.5 9z"/>',
    "info": '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
    "pause": '<path d="M8 5v14M16 5v14"/>',
    "x": '<path d="M6 6l12 12M18 6L6 18"/>',
    "search": '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    "award": '<circle cx="12" cy="9" r="6"/><path d="M8.5 14L7 22l5-3 5 3-1.5-8"/>',
    "pin": '<path d="M12 22s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>',
    "locate": '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="8"/>',
    "globe": '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
    "shield": '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
    "mail": '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    "user": '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    "rotate": '<path d="M20 12a8 8 0 1 1-3-6.2M20 4v5h-5"/>',
    "sparkle": '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
    "moon": '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    "sun": '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/>',
    "clock": '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    "trophy": '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4a3 3 0 0 0 4 4M16 6h4a3 3 0 0 1-4 4M12 13v4M8 21h8M9 17h6"/>',
    "edit": '<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/>',
    "eye": '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    "mountain": '<path d="M3 20l6-10 4 6 3-4 5 8z"/>',
    "run": '<circle cx="14" cy="4.5" r="2"/><path d="M10 21l2-6-3-3 2-5 4 3h3M7 12l2-5M12 15l4 2v4"/>',
    "dumbbell": '<path d="M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12"/>',
    "family": '<circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="7" r="2.5"/><circle cx="12" cy="13" r="2"/><path d="M3 21v-4a4 4 0 0 1 8 0M13 21v-4a4 4 0 0 1 8 0M9.5 21v-2a2.5 2.5 0 0 1 5 0v2"/>',
    "plane": '<path d="M2 15l20-8-6 14-4-6z"/>',
    "temple": '<path d="M12 2l3 6H9zM8 8h8v3H8zM6 11h12v10H6zM10 21v-5h4v5M3 21h18"/>',
    "bed": '<path d="M3 18V7M3 14h18v4M21 14v-3a3 3 0 0 0-3-3h-7v6M7 11.5a1.5 1.5 0 1 0 0-.1"/>',
    "briefcase": '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5h6v2M3 13h18"/>',
    "ball": '<circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18M5.5 5.5c4 3 9 3 13 0M5.5 18.5c4-3 9-3 13 0"/>',
    "car": '<path d="M5 17h14M4 17v-4l2-5h12l2 5v4M7 17v2M17 17v2"/><circle cx="8" cy="14" r="1"/><circle cx="16" cy="14" r="1"/>',
    "skip": '<path d="M5 5l9 7-9 7zM18 5v14"/>',
    "wave": '<path d="M2 12c2-4 4-4 6 0s4 4 6 0 4-4 6 0"/>',
    "hand": '<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V6a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-7 7 6 6 0 0 1-5-3l-2.5-4.5a1.5 1.5 0 0 1 2.6-1.5L8 15"/>',
    "doc": '<path d="M6 2h9l5 5v15H6zM14 2v6h6M9 13h8M9 17h8"/>',
    "logout": '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>',
    "card": '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',
    "finger": '<path d="M12 11v4a6 6 0 0 1-1 3M8.5 11a3.5 3.5 0 0 1 7 0v2.5M5.5 14v-3a6.5 6.5 0 0 1 13 0v3.5a9 9 0 0 1-.6 3M8 4.5A8 8 0 0 1 17 5M15 16a10 10 0 0 1-1.6 4.5M8.6 15.5a7 7 0 0 1-1.6 4"/>',
    "face": '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M9 9.5v1.5M15 9.5v1.5M12 9.5V13h-1M9.5 16a4 4 0 0 0 5 0"/>',
    "ruler": '<path d="M3 17L17 3l4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2"/>',
    "scale": '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 9a5 5 0 0 1 8 0l-3 3"/>',
    "zap": '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
}


def ic(name, size=20, sw=1.9, cls="", style=""):
    return (f'<svg class="ic {cls}" style="{style}" width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
            f'stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round">{ICONS[name]}</svg>')


def ring(pct, size=120, sw=9, label="", sub="", color="#FF7800", track="rgba(11,34,51,.08)", fs=32, ink="currentColor"):
    r = (size - sw) / 2
    c = 2 * math.pi * r
    return (f'<svg width="{size}" height="{size}" viewBox="0 0 {size} {size}"><circle cx="{size/2}" cy="{size/2}" r="{r}" fill="none" stroke="{track}" stroke-width="{sw}"/>'
            f'<circle cx="{size/2}" cy="{size/2}" r="{r}" fill="none" stroke="{color}" stroke-width="{sw}" stroke-linecap="round" stroke-dasharray="{c*pct:.1f} {c:.1f}" transform="rotate(-90 {size/2} {size/2})"/>'
            f'<text x="50%" y="{"45%" if sub else "52%"}" text-anchor="middle" dominant-baseline="middle" font-size="{fs}" font-weight="600" fill="{ink}" letter-spacing="-1">{label}</text>'
            + (f'<text x="50%" y="67%" text-anchor="middle" font-size="{max(10, fs*0.3):.0f}" fill="currentColor" opacity=".6" font-weight="600">{sub}</text>' if sub else "") + "</svg>")


def body(name, h=300, style="", cls=""):
    return f'<img class="bodyimg {cls}" src="{A}{name}.webp" style="height:{h}px;{style}">'


# Placeholder portrait: soft photo-style backdrop + head-and-shoulders shape. Real photos replace these.
PALETTES = [("#F3D3B8", "#C98B6B", "#7A4E3A"), ("#DCE7F0", "#8FA9BF", "#3E5A70"), ("#F0E2CF", "#B9926F", "#5D4433"),
            ("#E5EADF", "#98A58A", "#4F5B44"), ("#F6DCC9", "#D0957A", "#6E4432"), ("#E8E1F0", "#A595B9", "#4E4361")]


def person(size=44, i=0, ring_color=None):
    bg, skin, hair = PALETTES[i % len(PALETTES)]
    rc = f"box-shadow:0 0 0 2.5px {ring_color};" if ring_color else ""
    return (f'<svg class="person" width="{size}" height="{size}" viewBox="0 0 48 48" style="border-radius:50%;flex:none;{rc}">'
            f'<defs><radialGradient id="pg{i}{size}" cx="30%" cy="20%"><stop offset="0" stop-color="#fff" stop-opacity=".7"/><stop offset="1" stop-color="{bg}"/></radialGradient></defs>'
            f'<rect width="48" height="48" fill="url(#pg{i}{size})"/>'
            f'<path d="M8 48c1-9 7-13 16-13s15 4 16 13z" fill="{"#F7F5EF" if i % 2 == 0 else "#003F63"}"/>'
            f'<path d="M20 31h8v5c-2 2-6 2-8 0z" fill="{skin}"/>'
            f'<ellipse cx="24" cy="22" rx="8" ry="9.5" fill="{skin}"/>'
            f'<path d="M15.5 21c0-7 4-10.5 8.5-10.5s8.5 3.5 8.5 10c-1.5-3-4-5-8.5-5.2-4 .2-7 2.4-8.5 5.7z" fill="{hair}"/></svg>')


def medal(icon, c1="#FFB15C", c2="#FF7800", size=64, locked=False):
    if locked:
        c1, c2 = "#E4E1D6", "#CFCABD"
    return (f'<div class="medal" style="width:{size}px;height:{size}px;background:conic-gradient(from 200deg,{c1},{c2},{c1});{"opacity:.55" if locked else ""}">'
            f'<div class="medal-in">{ic("lock" if locked else icon, size*0.38, 1.8)}</div></div>')


def statusbar(dark=False):
    c = "#F7F5EF" if dark else "#0B2233"
    return (f'<div class="sb" style="color:{c}"><b>9:41</b><span>'
            f'<svg width="17" height="11" viewBox="0 0 17 11"><rect x="0" y="7" width="3" height="4" rx="1" fill="{c}"/><rect x="4.5" y="5" width="3" height="6" rx="1" fill="{c}"/><rect x="9" y="2.5" width="3" height="8.5" rx="1" fill="{c}"/><rect x="13.5" y="0" width="3" height="11" rx="1" fill="{c}"/></svg>'
            f'<svg width="25" height="12" viewBox="0 0 25 12"><rect x=".5" y=".5" width="21" height="11" rx="3" fill="none" stroke="{c}" opacity=".5"/><rect x="2" y="2" width="16" height="8" rx="1.8" fill="{c}"/><rect x="22.5" y="4" width="1.8" height="4" rx="1" fill="{c}" opacity=".5"/></svg></span></div>')


TABS = [("Today", "home"), ("Progress", "chart"), ("Care", "care"), ("Kin", "kin"), ("Learn", "book")]
CTABS = [("Attention", "alert"), ("Patients", "users"), ("Chats", "chat"), ("Schedule", "cal"), ("More", "list")]


def nav(active, clinic=False, dark=False, spot=None):
    tabs = CTABS if clinic else TABS
    items = ""
    for t, i in tabs:
        cls = ("on " if t == active else "") + ("spot" if t == spot else "")
        items += f'<a class="{cls}"><span class="ti">{ic(i, 23)}</span><span>{t}</span></a>'
    return f'<nav class="bnav {"dk" if dark else ""}">{items}</nav>'


def topbar(title=None, sub=None, back=False, right="default", dark=False, avatar_i=0):
    left = f'<div class="tb-back">{ic("back", 22)}</div>' if back else ""
    if right == "default":
        right = (f'<div class="tb-r"><div class="iconbtn">{ic("bell", 20)}<i class="badge-dot"></i></div>'
                 f'<div class="acct">{person(40, avatar_i)}</div></div>')
    t = ""
    if title:
        t = f'<div class="tb-t">{f"<small>{sub}</small>" if sub else ""}<b>{title}</b></div>'
    return f'<div class="tb {"back" if back else ""}">{left}{t}<div style="flex:1"></div>{right or ""}</div>'


def screen(inner, theme="light", bg=None, dark_sb=None, cls=""):
    dk = theme == "dark" if dark_sb is None else dark_sb
    style = f"background:{bg};" if bg else ""
    return f'<div class="scr {theme} {cls}" style="{style}">{statusbar(dk)}{inner}</div>'


CSS = r"""
@page { size: 420mm 236mm; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font-family: Inter, 'Segoe UI', sans-serif; background: #d9d6cc; -webkit-font-smoothing: antialiased; }
.page { width: 420mm; height: 236mm; padding: 9mm 12mm 8mm; page-break-after: always; position: relative; overflow: hidden; background: #F3F1EA; display: flex; flex-direction: column; }
.page:last-child { page-break-after: auto; }
.ph { display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 6mm; }
.ph .eb { font-size: 8.5pt; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: #C2410C; }
.ph h2 { font-size: 21pt; font-weight: 700; color: #0B2233; letter-spacing: -.02em; }
.ph .r { text-align: right; font-size: 9pt; color: #5B6B78; } .ph .r b { display: block; color: #003F63; font-size: 10.5pt; }
.row4 { display: flex; gap: 9mm; justify-content: space-between; flex: 1; }
.cell { width: 300px; display: flex; flex-direction: column; gap: 3mm; }
.cell .id { font-size: 8pt; font-weight: 700; letter-spacing: .1em; color: #C2410C; }
.cell h3 { font-size: 11.5pt; font-weight: 700; color: #0B2233; letter-spacing: -.01em; }
.cell p { font-size: 8.6pt; color: #4a5863; line-height: 1.42; }
.pf { width: 300px; height: 650px; border-radius: 46px; background: #0d1114; padding: 9px; box-shadow: 0 16px 36px rgba(11,34,51,.22); flex: none; }
.pf .sc { width: 390px; height: 844px; transform: scale(.7333); transform-origin: 0 0; border-radius: 48px; overflow: hidden; position: relative; }
.foot { position: absolute; bottom: 4mm; left: 12mm; right: 12mm; display: flex; justify-content: space-between; font-size: 7.5pt; color: #8a8f88; }

/* ============ SCREEN ============ */
.scr { position: absolute; inset: 0; font-size: 15px; line-height: 1.42; color: #0B2233; background: #F7F5EF; overflow: hidden; letter-spacing: -.005em; }
.scr.light { background: radial-gradient(130% 55% at 100% 0%, #FFF3E4 0%, transparent 60%), linear-gradient(180deg, #FBFAF6, #F4F1E9); }
.scr.dark { color: #EDEBE7; background: radial-gradient(110% 50% at 100% 0%, rgba(255,138,31,.16), transparent 60%), linear-gradient(180deg, #0C1E2C, #081620); }
.sb { position: absolute; top: 0; left: 0; right: 0; height: 50px; padding: 17px 30px 0 36px; display: flex; justify-content: space-between; font-size: 16px; z-index: 30; }
.sb span { display: flex; gap: 6px; align-items: center; }
.body { position: absolute; top: 50px; left: 0; right: 0; bottom: 0; padding: 6px 20px 110px; overflow: hidden; }
.body.full { padding-bottom: 28px; display: flex; flex-direction: column; }
.ic { flex: none; display: block; }
.tb { display: flex; align-items: center; gap: 12px; min-height: 56px; margin-bottom: 8px; }
.tb-t small { display: block; font-size: 13px; color: #5B6B78; font-weight: 500; }
.dark .tb-t small { color: #9FB0BE; }
.tb-t b { display: block; font-size: 23px; font-weight: 700; letter-spacing: -.025em; }
.tb.back .tb-t b { font-size: 18px; }
.tb-back { width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; background: #fff; border: 1px solid #E8E4DA; margin-left: -4px; }
.dark .tb-back { background: rgba(255,255,255,.08); border-color: rgba(255,255,255,.1); }
.tb-r { display: flex; gap: 10px; align-items: center; }
.iconbtn { width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; background: #fff; border: 1px solid #E8E4DA; position: relative; }
.dark .iconbtn { background: rgba(255,255,255,.08); border-color: rgba(255,255,255,.1); }
.badge-dot { position: absolute; top: 10px; right: 11px; width: 8px; height: 8px; border-radius: 50%; background: #FF7800; box-shadow: 0 0 0 2px #fff; }
.acct { border-radius: 50%; padding: 2px; background: linear-gradient(135deg, #FFB15C, #FF7800); display: grid; }
.acct .person { box-shadow: 0 0 0 2px #fff; }
.bnav { position: absolute; left: 0; right: 0; bottom: 0; height: 88px; padding: 9px 8px 26px; display: flex; justify-content: space-around; background: rgba(255,255,255,.94); border-top: 1px solid #E8E4DA; z-index: 20; }
.bnav.dk { background: rgba(12,30,44,.96); border-top-color: rgba(255,255,255,.08); }
.bnav a { display: flex; flex-direction: column; align-items: center; gap: 4px; font-size: 11.5px; font-weight: 600; color: #6B7A86; width: 70px; position: relative; }
.bnav a .ti { width: 56px; height: 32px; border-radius: 16px; display: grid; place-items: center; }
.bnav a.on { color: #0B2233; } .bnav a.on .ti { background: #FFE6CC; color: #B84A00; }
.bnav.dk a.on { color: #F7F5EF; } .bnav.dk a.on .ti { background: rgba(255,138,31,.2); color: #FFB15C; }

.eyebrow { font-size: 12px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: #6B7A86; }
.dark .eyebrow { color: #9FB0BE; }
.h1 { font-size: 30px; font-weight: 700; letter-spacing: -.03em; line-height: 1.13; }
.h2 { font-size: 21px; font-weight: 700; letter-spacing: -.02em; line-height: 1.2; }
.h3 { font-size: 16.5px; font-weight: 650; letter-spacing: -.01em; }
.muted { color: #5B6B78; } .dark .muted { color: #A9B7C3; }
.small { font-size: 13.5px; } .tiny { font-size: 12px; }
.num { font-size: 52px; font-weight: 300; letter-spacing: -.04em; line-height: 1; }
.card { background: #fff; border-radius: 24px; padding: 18px; border: 1px solid #ECE8DE; box-shadow: 0 1px 2px rgba(11,34,51,.04), 0 10px 28px -12px rgba(11,34,51,.12); }
.dark .card { background: #13293A; border-color: rgba(255,255,255,.07); box-shadow: none; }
.navy { background: radial-gradient(90% 120% at 100% 0%, rgba(255,120,0,.32), transparent 52%), linear-gradient(150deg, #00507D, #003F63 55%, #002A44); color: #F7F5EF; border: none; }
.navy .muted { color: #B7C8D6; }
.warm { background: radial-gradient(90% 120% at 100% 0%, rgba(255,120,0,.18), transparent 55%), radial-gradient(80% 90% at 0% 100%, rgba(255,217,181,.6), transparent 60%), #fff; }
.stack { display: flex; flex-direction: column; gap: 14px; } .stack.s8 { gap: 8px; } .stack.s10 { gap: 10px; } .stack.s20 { gap: 20px; }
.row { display: flex; align-items: center; gap: 12px; } .between { justify-content: space-between; } .top { align-items: flex-start; }
.g2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; } .g3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px; }
.btn { display: flex; align-items: center; justify-content: center; gap: 10px; height: 58px; border-radius: 999px; background: #FF7800; color: #0B2233; font-weight: 700; font-size: 17px; letter-spacing: -.01em; box-shadow: 0 8px 22px -6px rgba(255,120,0,.55), inset 0 1px 0 rgba(255,255,255,.35); }
.btn.sec { background: #fff; color: #0B2233; border: 1.5px solid #E2DDD1; box-shadow: none; }
.dark .btn.sec { background: rgba(255,255,255,.06); color: #F7F5EF; border-color: rgba(255,255,255,.16); }
.btn.navyb { background: #003F63; color: #F7F5EF; box-shadow: 0 8px 20px -8px rgba(0,63,99,.6); }
.btn.ghost { background: transparent; box-shadow: none; color: inherit; height: 46px; font-weight: 600; font-size: 15.5px; }
.btn.danger { background: #C62828; color: #fff; box-shadow: 0 8px 20px -8px rgba(198,40,40,.6); }
.btn.sm { height: 44px; font-size: 15px; padding: 0 18px; }
.chip { display: inline-flex; align-items: center; gap: 7px; padding: 0 16px; height: 44px; border-radius: 999px; background: #fff; border: 1.5px solid #E2DDD1; font-weight: 600; font-size: 14.5px; }
.chip.on { border-color: #FF7800; background: #FFF1E3; color: #8A3700; }
.dark .chip { background: rgba(255,255,255,.06); border-color: rgba(255,255,255,.14); color: #EDEBE7; }
.dark .chip.on { background: rgba(255,138,31,.18); border-color: #FF8A1F; color: #FFD2A6; }
.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.pill { display: inline-flex; align-items: center; gap: 5px; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; background: #DFEDF8; color: #003F63; }
.pill.o { background: #FFE6CC; color: #A33F00; } .pill.g { background: #DDF1E6; color: #0F6A45; } .pill.r { background: #FBE1E1; color: #B02020; }
.dark .pill { background: rgba(156,195,222,.15); color: #BFD8EA; }
.bar { height: 8px; border-radius: 9px; background: #ECE8DE; overflow: hidden; } .bar i { display: block; height: 100%; border-radius: 9px; background: linear-gradient(90deg, #FF9A3C, #FF7800); }
.dark .bar { background: rgba(255,255,255,.1); }
.li { display: flex; align-items: center; gap: 14px; padding: 13px 0; border-bottom: 1px solid #EFEBE2; } .li:last-child { border-bottom: none; }
.dark .li { border-color: rgba(255,255,255,.07); }
.tile { width: 52px; height: 52px; border-radius: 16px; flex: none; display: grid; place-items: center; background: #FFF1E3; color: #B84A00; }
.tile.b { background: #E6F0F8; color: #003F63; } .tile.g { background: #E3F3EA; color: #0F6A45; }
.dark .tile { background: rgba(255,138,31,.15); color: #FFB15C; }
.field { background: #fff; border: 1.5px solid #E2DDD1; border-radius: 18px; padding: 10px 16px 11px; }
.field label { display: block; font-size: 12.5px; font-weight: 600; color: #6B7A86; margin-bottom: 2px; }
.field .v { font-size: 17px; font-weight: 500; display: flex; align-items: center; gap: 8px; min-height: 24px; }
.field .ph2 { color: #A0A9B0; font-weight: 400; }
.field.focus { border-color: #FF7800; box-shadow: 0 0 0 4px rgba(255,120,0,.12); }
.field .ok { color: #0F7A4F; margin-left: auto; }
.prog { display: flex; gap: 6px; } .prog i { flex: 1; height: 5px; border-radius: 5px; background: rgba(11,34,51,.1); } .prog i.on { background: #FF7800; }
.dark .prog i { background: rgba(255,255,255,.14); } .dark .prog i.on { background: #FF8A1F; }
.bubble { max-width: 84%; padding: 13px 16px; border-radius: 22px 22px 22px 6px; background: #fff; border: 1px solid #ECE8DE; font-size: 15.5px; }
.dark .bubble { background: rgba(255,255,255,.07); border-color: rgba(255,255,255,.08); }
.bubble.me { margin-left: auto; border-radius: 22px 22px 6px 22px; background: #003F63; color: #F7F5EF; border: none; }
.orb { width: 38px; height: 38px; border-radius: 50%; flex: none; background: radial-gradient(circle at 35% 30%, #FFD0A0, #FF7800 55%, #B84A00); box-shadow: 0 0 0 5px rgba(255,120,0,.16), 0 0 24px rgba(255,120,0,.45); }
.tick { width: 26px; height: 26px; border-radius: 8px; flex: none; display: grid; place-items: center; border: 2px solid #C9C3B5; }
.tick.on { background: #FF7800; border-color: #FF7800; color: #0B2233; }
.seg { display: flex; padding: 4px; background: #ECE8DE; border-radius: 999px; } .seg span { flex: 1; text-align: center; padding: 11px 10px; border-radius: 999px; font-weight: 600; font-size: 15px; color: #5B6B78; }
.seg span.on { background: #fff; color: #0B2233; box-shadow: 0 1px 4px rgba(0,0,0,.1); }
.dark .seg { background: rgba(255,255,255,.08); } .dark .seg span.on { background: #1E3A50; color: #F7F5EF; }
.medal { border-radius: 50%; display: grid; place-items: center; box-shadow: 0 8px 18px -8px rgba(184,74,0,.6); }
.medal-in { width: 78%; height: 78%; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #fff, #FFF4E8); display: grid; place-items: center; color: #B84A00; }
.cam { position: absolute; inset: 0; background: radial-gradient(70% 55% at 50% 48%, #3A4A55 0%, #1E2A33 60%, #121B22 100%); }
.glass { background: rgba(8,22,32,.66); border: 1px solid rgba(255,255,255,.14); color: #F7F5EF; border-radius: 24px; }
.bodyimg { display: block; }
.glowfig { filter: drop-shadow(0 0 2px #FFB15C) drop-shadow(0 0 10px rgba(255,138,31,.75)); }
.sheet { position: absolute; left: 0; right: 0; bottom: 0; background: #fff; border-radius: 30px 30px 0 0; padding: 12px 22px 30px; box-shadow: 0 -20px 50px rgba(11,34,51,.18); z-index: 25; }
.sheet .grab { width: 44px; height: 5px; border-radius: 5px; background: #DDD7CA; margin: 0 auto 18px; }
.scrim { position: absolute; inset: 0; background: rgba(8,22,32,.55); z-index: 22; }
.spotring { position: absolute; border-radius: 22px; box-shadow: 0 0 0 3px #FF8A1F, 0 0 0 9999px rgba(8,22,32,.66), 0 0 30px 6px rgba(255,138,31,.6); z-index: 24; }
.tip { position: absolute; left: 18px; right: 18px; z-index: 26; background: #fff; border-radius: 24px; padding: 18px 18px 16px; box-shadow: 0 20px 50px rgba(0,0,0,.3); }
.tip:after { content: ""; position: absolute; bottom: -9px; width: 18px; height: 18px; background: #fff; transform: rotate(45deg); left: var(--ax, 50%); margin-left: -9px; border-radius: 3px; }
.tip.up:after { top: -9px; bottom: auto; }
.dots { display: flex; gap: 6px; } .dots i { width: 7px; height: 7px; border-radius: 50%; background: #E2DDD1; } .dots i.on { width: 20px; border-radius: 6px; background: #FF7800; }
.chartline { width: 100%; height: 110px; display: block; }
.ph-note { font-size: 11px; color: #8D98A1; font-style: italic; }
"""
