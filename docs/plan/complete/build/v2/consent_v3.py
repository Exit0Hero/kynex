"""Consent screen v3 (2 Dec feedback, based on two reference screens the user shared):
one card with two tick boxes (agreement + accurate-information confirmation), QI Spine disclaimer underneath,
Continue only lights up when both are ticked. 2-page PDF: phone states + PC/tablet."""
import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from base import *  # noqa: F401,F403
from wide_base import WCSS, frame
from wide_onb import split
from build_v2 import cell

HERE = pathlib.Path(__file__).parent
OUT = HERE.parent.parent
TAG = "Kynex by QI Spine · Consent screen v3 · 2 Dec 2026"
L = 'style="color:#B84A00;font-weight:600;text-decoration:underline;text-underline-offset:2px"'
T1 = f'By registering, you agree to the <a {L}>Terms &amp; Conditions</a>, <a {L}>Privacy Policy</a> and <a {L}>Electronic Communications Notice</a>.'
T2 = 'I confirm that the information I provide is accurate, including my health and symptom information, and may be securely used to personalise health assessments and follow-up recommendations.'
DISC = ('QI Spine offers symptom-based digital guidance and risk insights. Results may be incomplete or inaccurate and must be reviewed '
        'alongside professional medical advice. In case of emergency, seek immediate medical attention (call 108).')


def tick(on):
    return f'<div class="tick {"on" if on else ""}" style="width:28px;height:28px;border-radius:8px;margin-top:1px">{ic("check", 16, 3) if on else ""}</div>'


def consent_card(a, b, fs=14.5):
    row = lambda on, t: f'<div class="row top" style="gap:14px;padding:14px 0">{tick(on)}<div style="flex:1;font-size:{fs}px;line-height:1.45">{t}</div></div>'
    return (f'<div class="card" style="padding:6px 18px">{row(a, T1)}<div style="height:1px;background:#EFEBE2"></div>{row(b, T2)}</div>'
            f'<div class="row top" style="gap:12px;margin-top:12px;padding:14px 16px;border-radius:18px;background:#EEF3F7;color:#33414c">'
            f'<div style="color:#003F63;margin-top:1px">{ic("info", 20)}</div><div style="font-size:{fs - 2}px;line-height:1.45">{DISC}</div></div>')


def btn(on):
    return '<div class="btn">Continue</div>' if on else '<div class="btn" style="background:#E4E0D6;color:#9AA3A9;box-shadow:none">Continue</div>'


def mobile(a, b):
    return screen(f'''<div class="body full">{topbar(back=True, right=None)}
<div style="margin-top:6px"><div class="eyebrow">Step 2 of 4</div><div class="h1" style="margin:8px 0 16px">Before we begin</div>
{consent_card(a, b)}</div><div style="flex:1"></div>{btn(a and b)}</div>''', "light")


wide = split(1, f'''<div class="eyebrow">Step 2 of 4</div><div class="h1" style="margin:8px 0 18px">Before we begin</div>
{consent_card(True, True, 14.5)}<div style="margin-top:22px">{btn(True)}</div>''', "back")


def head(t):
    return f'<div class="ph"><div><div class="eb">Consent screen · version 3</div><h2>{t}</h2></div><div class="r"><b>Kynex by QI Spine</b>For approval</div></div>'


def foot(n):
    return f'<div class="foot"><span>{TAG}</span><span>Page {n}</span></div>'


p1 = (f'<section class="page">{head("One card, two tick boxes, QI Spine disclaimer")}<div class="row4">'
      + cell("STATE 1", "Nothing ticked", "Both boxes empty; Continue is greyed out and cannot be pressed.", mobile(False, False))
      + cell("STATE 2", "One ticked", "Still greyed out: both boxes are needed.", mobile(True, False))
      + cell("STATE 3", "Both ticked", "Continue turns orange and works. The three underlined links open each document.", mobile(True, True))
      + '<div class="cell" style="justify-content:center"><div class="card" style="padding:18px;font-size:9.5pt;line-height:1.5;color:#33414c">'
        '<div class="id" style="font-size:8pt;font-weight:700;letter-spacing:.1em;color:#C2410C">WORDING</div>'
        f'<p style="margin-top:3mm"><b>Box 1.</b> {T1.replace(L, "")}</p><p style="margin-top:3mm"><b>Box 2.</b> {T2}</p>'
        f'<p style="margin-top:3mm"><b>Disclaimer.</b> {DISC}</p><p style="margin-top:3mm;color:#8a5a00"><b>To decide:</b> the optional AI consent box is not on this screen any more. See the note on page 2.</p></div></div>'
      + f'</div>{foot(1)}</section>')
p2 = (f'<section class="page">{head("Both ticked, on PC and tablet")}<div class="wrow"><div><div class="flab">PC · 1440 × 900</div>{frame("pc", wide, 0.56)}</div>'
      f'<div><div class="flab">Tablet · 1180 × 820</div>{frame("tab", wide, 0.5)}</div></div>'
      f'<div class="wcap" style="margin-top:5mm;max-width:340mm"><p style="font-size:10pt">Same single card, same rule: Continue lights up only when both boxes are ticked. '
      f'<b>AI consent:</b> the separate optional line ("Allow QI Spine to use my exercise videos and progress data to improve Kynex") would need a home. It can move to Account &gt; Privacy as an off-by-default switch, or come back as an optional third box here.</p></div>{foot(2)}</section>')

if __name__ == "__main__":
    import pymupdf
    from playwright.sync_api import sync_playwright
    headhtml = f"<!DOCTYPE html><html><head><meta charset='utf-8'><base href='{HERE.as_uri()}/'>{FONTS}<style>{CSS}{WCSS}</style></head><body>"
    out = pymupdf.open()
    tmp, tpdf = HERE / "_c.html", HERE / "_c.pdf"
    with sync_playwright() as p:
        b = p.chromium.launch(channel="msedge"); pg = b.new_page()
        for s in (p1, p2):
            tmp.write_text(headhtml + s + "</body></html>", encoding="utf-8")
            pg.goto(tmp.as_uri(), wait_until="networkidle")
            pg.pdf(path=str(tpdf), width="420mm", height="236mm", print_background=True)
            with pymupdf.open(str(tpdf)) as d:
                out.insert_pdf(d)
        b.close()
    tmp.unlink(); tpdf.unlink()
    f = OUT / "Kynex-Consent-v3.pdf"
    out.save(str(f), garbage=3, deflate=True)
    for i, pgx in enumerate(out):
        pgx.get_pixmap(dpi=110).save(str(OUT / f"Kynex-Consent-v3-p{i+1}.png"))
    print("wrote", f, round(f.stat().st_size / 1e6, 1), "MB")
