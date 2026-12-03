"""Consent screen v4: same one-card idea as v3, but the text takes far less room.
Option A: shorter wording + one-line disclaimer.  Option B: v3 wording kept, smaller text, disclaimer folded behind a line."""
import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from base import *  # noqa: F401,F403
from wide_base import WCSS, frame
from wide_onb import split
from build_v2 import cell
from consent_v3 import T1, T2, DISC, L, tick, btn, mobile as mobile_v3

HERE = pathlib.Path(__file__).parent
OUT = HERE.parent.parent
TAG = "Kynex by QI Spine · Consent screen v4 (compact) · 2 Dec 2026"

A1 = f'I agree to the <a {L}>Terms</a>, <a {L}>Privacy Policy</a> and <a {L}>Communications Notice</a>.'
A2 = 'My health details are accurate and may be used to personalise my care.'
ADISC = f'Kynex gives guidance, not a diagnosis. In an emergency, call 108. <a {L}>Read more</a>'


def compact_card(t1, t2, fs, a=True, b=True):
    row = lambda on, t: f'<div class="row top" style="gap:12px;padding:11px 0">{tick(on)}<div style="flex:1;font-size:{fs}px;line-height:1.4">{t}</div></div>'
    return f'<div class="card" style="padding:3px 16px">{row(a, t1)}<div style="height:1px;background:#EFEBE2"></div>{row(b, t2)}</div>'


def disc_line(text, fs=12.5):
    return (f'<div class="row top" style="gap:8px;margin-top:10px;padding:0 4px;color:#5B6B78"><div style="color:#003F63">{ic("info", 16)}</div>'
            f'<div style="font-size:{fs}px;line-height:1.4">{text}</div></div>')


FOLD = (f'<div class="row" style="gap:10px;margin-top:10px;padding:12px 14px;border-radius:16px;background:#EEF3F7;color:#003F63">{ic("info", 18)}'
        f'<div style="flex:1;font-size:13.5px;font-weight:600">Medical disclaimer</div>{ic("down", 16)}</div>')


def phone(inner, on=True):
    return screen(f'''<div class="body full">{topbar(back=True, right=None)}
<div style="margin-top:6px"><div class="eyebrow">Step 2 of 4</div><div class="h1" style="margin:8px 0 16px">Before we begin</div>{inner}</div>
<div style="flex:1"></div>{btn(on)}</div>''', "light")


optA = phone(compact_card(A1, A2, 14.5) + disc_line(ADISC))
optB = phone(compact_card(T1, T2, 13) + FOLD)
optB_open = screen(f'''<div class="body full" style="opacity:.45">{topbar(back=True, right=None)}<div class="h1" style="margin-top:30px">Before we begin</div></div>
<div class="scrim"></div><div class="sheet"><div class="grab"></div><div class="row" style="gap:10px;color:#003F63">{ic("info", 22)}<div class="h2">Medical disclaimer</div></div>
<div class="small" style="margin-top:12px;color:#33414c;line-height:1.5">{DISC}</div><div class="btn" style="margin-top:20px">Got it</div></div>''', "light")

wideA = split(1, f'''<div class="eyebrow">Step 2 of 4</div><div class="h1" style="margin:8px 0 18px">Before we begin</div>
{compact_card(A1, A2, 14.5)}{disc_line(ADISC)}<div style="margin-top:22px">{btn(True)}</div>''', "back")


def head(t):
    return f'<div class="ph"><div><div class="eb">Consent screen · version 4</div><h2>{t}</h2></div><div class="r"><b>Kynex by QI Spine</b>For approval</div></div>'


def foot(n):
    return f'<div class="foot"><span>{TAG}</span><span>Page {n}</span></div>'


p1 = (f'<section class="page">{head("Same card, about half the text")}<div class="row4">'
      + cell("BEFORE", "Version 3", "Full sentences and the full disclaimer box: most of the screen is text.", mobile_v3(True, True))
      + cell("OPTION A", "Shorter wording (recommended)", "Both boxes cut to one short sentence; the disclaimer becomes one line with 'Read more'. Full texts stay in the linked documents.", optA)
      + cell("OPTION B", "Your wording, folded", "Your exact sentences in smaller text; the disclaimer folds into one 'Medical disclaimer' line.", optB)
      + cell("OPTION B", "Disclaimer opened", "Tapping the line opens the full QI Spine disclaimer in a panel.", optB_open)
      + f'</div>{foot(1)}</section>')
p2 = (f'<section class="page">{head("Option A on PC and tablet")}<div class="wrow"><div><div class="flab">PC · 1440 × 900</div>{frame("pc", wideA, 0.56)}</div>'
      f'<div><div class="flab">Tablet · 1180 × 820</div>{frame("tab", wideA, 0.5)}</div></div>'
      f'<div class="wcap" style="margin-top:5mm;max-width:340mm"><p style="font-size:10pt"><b>Option A wording.</b> Box 1: "I agree to the Terms, Privacy Policy and Communications Notice." '
      f'Box 2: "My health details are accurate and may be used to personalise my care." Disclaimer: "Kynex gives guidance, not a diagnosis. In an emergency, call 108. Read more". '
      f'Continue still lights up only when both boxes are ticked.</p></div>{foot(2)}</section>')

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
    f = OUT / "Kynex-Consent-v4.pdf"
    out.save(str(f), garbage=3, deflate=True)
    for i, pgx in enumerate(out):
        pgx.get_pixmap(dpi=110).save(str(OUT / f"Kynex-Consent-v4-p{i+1}.png"))
    print("wrote", f, round(f.stat().st_size / 1e6, 1), "MB")
