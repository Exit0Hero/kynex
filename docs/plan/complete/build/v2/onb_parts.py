"""Shared pieces for the 2 Dec changes: consent Option A, country code + WhatsApp tick, PIN screens.
Only depends on base.py so both the mobile and wide screen modules can import it."""
from base import *  # noqa: F401,F403

L = 'style="color:#B84A00;font-weight:600;text-decoration:underline;text-underline-offset:2px"'
T1 = f'By registering, you agree to the <a {L}>Terms &amp; Conditions</a>, <a {L}>Privacy Policy</a> and <a {L}>Electronic Communications Notice</a>.'
T2 = 'I confirm that the information I provide is accurate, including my health and symptom information, and may be securely used to personalise health assessments and follow-up recommendations.'
DISC = ('QI Spine offers symptom-based digital guidance and risk insights. Results may be incomplete or inaccurate and must be reviewed '
        'alongside professional medical advice. In case of emergency, seek immediate medical attention (call 108).')


def tick(on, size=28):
    return f'<div class="tick {"on" if on else ""}" style="width:{size}px;height:{size}px;border-radius:8px;margin-top:1px">{ic("check", size * .57, 3) if on else ""}</div>'


def btn(on, label="Continue"):
    return f'<div class="btn">{label}</div>' if on else f'<div class="btn" style="background:#E4E0D6;color:#9AA3A9;box-shadow:none">{label}</div>'


T3 = 'Allow QI Spine to use my exercise videos and progress data to improve Kynex.'
SEP = '<div style="height:1px;background:#EFEBE2"></div>'


# Option A (chosen 2 Dec): short lines; the full texts live in the linked documents and behind "Read more".
A1 = f'I agree to the <a {L}>Terms</a>, <a {L}>Privacy Policy</a> and <a {L}>Communications Notice</a>.'
A2 = 'My health details are accurate and may be used to personalise my care.'
ADISC = f'Kynex gives guidance, not a diagnosis. In an emergency, call 108. <a {L}>Read more</a>'


def consent_b(a=True, b=True, fs=14.5, c=True):
    row = lambda on, t: f'<div class="row top" style="gap:12px;padding:11px 0">{tick(on)}<div style="flex:1;font-size:{fs}px;line-height:1.4">{t}</div></div>'
    return (f'<div class="card" style="padding:3px 16px">{row(a, A1)}{SEP}{row(b, A2)}{SEP}{row(c, T3)}</div>'
            f'<div class="row top" style="gap:8px;margin-top:10px;padding:0 4px;color:#5B6B78"><div style="color:#003F63">{ic("info", 16)}</div>'
            f'<div style="font-size:12.5px;line-height:1.4">{ADISC}</div></div>')


# ---------- mobile number: country code + WhatsApp ----------
FLAGS = {
    "IN": '<rect width="22" height="5" fill="#FF9933"/><rect y="5" width="22" height="5" fill="#fff"/><rect y="10" width="22" height="5" fill="#138808"/><circle cx="11" cy="7.5" r="1.8" fill="none" stroke="#000080" stroke-width=".7"/>',
    "AE": '<rect width="22" height="15" fill="#fff"/><rect width="22" height="5" fill="#00732F"/><rect y="10" width="22" height="5" fill="#000"/><rect width="6" height="15" fill="#FF0000"/>',
    "SA": '<rect width="22" height="15" fill="#006C35"/><rect x="5" y="9.5" width="12" height="1.2" fill="#fff"/>',
    "QA": '<rect width="22" height="15" fill="#8A1538"/><path d="M0 0h7l-2 1.25 2 1.25-2 1.25 2 1.25-2 1.25 2 1.25-2 1.25 2 1.25-2 1.25 2 1.25-2 1.25 2 1.25H0z" fill="#fff"/>',
    "OM": '<rect width="22" height="15" fill="#fff"/><rect y="10" width="22" height="5" fill="#008000"/><rect y="5" width="22" height="5" fill="#DB161B"/><rect width="7" height="15" fill="#DB161B"/>',
    "KW": '<rect width="22" height="15" fill="#fff"/><rect width="22" height="5" fill="#007A3D"/><rect y="10" width="22" height="5" fill="#CE1126"/><path d="M0 0l6 5v5l-6 5z" fill="#000"/>',
    "BH": '<rect width="22" height="15" fill="#CE1126"/><path d="M0 0h7l-2 1.5 2 1.5-2 1.5 2 1.5-2 1.5 2 1.5-2 1.5 2 1.5-2 1.5 2 1.5H0z" fill="#fff"/>',
    "GB": '<rect width="22" height="15" fill="#012169"/><path d="M0 0l22 15M22 0L0 15" stroke="#fff" stroke-width="3"/><path d="M11 0v15M0 7.5h22" stroke="#fff" stroke-width="4"/><path d="M11 0v15M0 7.5h22" stroke="#C8102E" stroke-width="2.2"/>',
    "US": '<rect width="22" height="15" fill="#fff"/>' + "".join(f'<rect y="{i * 2.3:.1f}" width="22" height="1.15" fill="#B22234"/>' for i in range(7)) + '<rect width="9" height="8" fill="#3C3B6E"/>',
}
COUNTRIES = [("IN", "India", "+91"), ("AE", "United Arab Emirates", "+971"), ("SA", "Saudi Arabia", "+966"), ("QA", "Qatar", "+974"),
             ("OM", "Oman", "+968"), ("KW", "Kuwait", "+965"), ("BH", "Bahrain", "+973"), ("GB", "United Kingdom", "+44"), ("US", "United States", "+1")]


def flag(c, w=24):
    return f'<svg width="{w}" height="{w * 15 / 22:.0f}" viewBox="0 0 22 15" style="border-radius:3px;box-shadow:0 0 0 1px rgba(0,0,0,.08);flex:none">{FLAGS[c]}</svg>'


def phone_field(open_=False, num='98200 4<span style="border-right:2px solid #FF7800;height:22px;margin-left:1px"></span>'):
    code = (f'<div class="field {"focus" if open_ else ""}" style="width:118px;flex:none"><label>Country</label><div class="v" style="gap:7px">{flag("IN")}+91'
            f'<span style="margin-left:auto">{ic("down", 16)}</span></div></div>')
    return f'<div class="row" style="gap:10px">{code}<div class="field {"" if open_ else "focus"}" style="flex:1"><label>Mobile number</label><div class="v">{num}</div></div></div>'


def wa_tick(on=True):
    return (f'<div class="row" style="gap:10px;margin-top:12px;padding-left:4px">{tick(on, 24)}'
            f'<div style="width:26px;height:26px;border-radius:50%;background:#25D366;display:grid;place-items:center;color:#fff;flex:none">{ic("phone", 14, 2.2)}</div>'
            f'<div class="small" style="font-weight:600">Allow updates on WhatsApp</div></div>'
            f'<div class="tiny muted" style="padding-left:38px;margin-top:2px">Session reminders and visit updates. You can turn this off any time.</div>')


def country_list(n=7, sel="IN"):
    return "".join(f'<div class="li" style="padding:11px 0">{flag(c)}<div style="flex:1" class="h3" >{name}</div><span class="small muted" style="font-weight:600">{code}</span>'
                   f'{ic("check", 18, 2.6, style="color:#FF7800") if c == sel else ""}</div>' for c, name, code in COUNTRIES[:n])


# ---------- PIN ----------
def pin_dots(filled, n=4, size=18):
    return ('<div class="row" style="gap:18px;justify-content:center">' + "".join(
        f'<i style="width:{size}px;height:{size}px;border-radius:50%;display:block;{"background:#0B2233" if k < filled else "border:2px solid #C9C3B5"}"></i>' for k in range(n)) + '</div>')


def keypad(dark=False):
    keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"]
    c = "#F7F5EF" if dark else "#0B2233"
    bg = "rgba(255,255,255,.07)" if dark else "#fff"
    cells = ""
    for k in keys:
        if k == "":
            cells += "<div></div>"
        elif k == "del":
            cells += f'<div style="height:64px;display:grid;place-items:center;color:{c}">{ic("back", 26)}</div>'
        else:
            cells += f'<div style="height:64px;border-radius:20px;background:{bg};display:grid;place-items:center;font-size:27px;font-weight:500;color:{c};box-shadow:0 1px 2px rgba(11,34,51,.06)">{k}</div>'
    return f'<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px 14px">{cells}</div>'


def lock_tile(size=64):
    return f'<div class="tile" style="width:{size}px;height:{size}px;border-radius:{size * .3:.0f}px">{ic("lock", size * .47, 1.8)}</div>'


BIO_TITLE = "Unlock with fingerprint or face?"
BIO_TEXT = "Faster than typing your PIN. Your fingerprint and face never leave your phone; Kynex only gets a yes or no."


def bio_tiles():
    return (f'<div class="row" style="gap:14px;justify-content:center">'
            f'<div class="tile b" style="width:72px;height:72px;border-radius:22px">{ic("finger", 36, 1.7)}</div>'
            f'<div class="tile b" style="width:72px;height:72px;border-radius:22px">{ic("face", 36, 1.7)}</div></div>')


def bio_button():
    return f'<div style="width:64px;height:64px;border-radius:20px;background:#E6F0F8;color:#003F63;display:grid;place-items:center;margin:0 auto">{ic("finger", 32, 1.7)}</div>'


# ---------- body measurements (questionnaire) ----------
def ruler(val, lo, hi, step_big=10, width=320):
    n = hi - lo
    px = width / n
    ticks = "".join(f'<line x1="{i * px:.1f}" x2="{i * px:.1f}" y1="{0 if (lo + i) % step_big == 0 else 10}" y2="26" stroke="#B9B2A4" stroke-width="{1.6 if (lo + i) % step_big == 0 else 1}"/>'
                    + (f'<text x="{i * px:.1f}" y="40" font-size="10" text-anchor="middle" fill="#8D98A1">{lo + i}</text>' if (lo + i) % step_big == 0 else "") for i in range(n + 1))
    x = (val - lo) * px
    return (f'<svg width="100%" viewBox="-6 0 {width + 12} 44" style="display:block;margin-top:8px">{ticks}'
            f'<line x1="{x:.1f}" x2="{x:.1f}" y1="-2" y2="30" stroke="#FF7800" stroke-width="3" stroke-linecap="round"/></svg>')


def measure_card(label, icon, value, unit, units, lo, hi, val, step_big, width=320):
    seg = "".join(f'<span class="{"on" if k == 0 else ""}" style="padding:6px 12px;font-size:13px;white-space:nowrap">{u}</span>' for k, u in enumerate(units))
    return (f'<div class="card" style="padding:14px 16px"><div class="row between"><div class="row" style="gap:8px">{ic(icon, 18, style="color:#B84A00")}<span class="small" style="font-weight:700">{label}</span></div>'
            f'<div class="seg" style="padding:3px">{seg}</div></div>'
            f'<div style="text-align:center;margin-top:6px"><span style="font-size:36px;font-weight:700;letter-spacing:-.03em">{value}</span> <span class="muted" style="font-weight:600">{unit}</span></div>'
            f'{ruler(val, lo, hi, step_big, width)}</div>')


ACTIVITY = ["Mostly sitting", "On my feet a lot", "Heavy physical work"]


def body_fields(width=320):
    return (measure_card("Height", "ruler", "172", "cm", ["cm", "ft in"], 140, 200, 172, 10, width)
            + '<div style="height:10px"></div>'
            + measure_card("Weight", "scale", "74", "kg", ["kg", "lb"], 40, 120, 74, 10, width))


PIN_PROMPT_TITLE = "Set up a PIN?"
PIN_PROMPT_TEXT = "Open Kynex with a 4-digit PIN instead of waiting for an OTP every time. You still sign in with your mobile number and OTP on a new phone."
