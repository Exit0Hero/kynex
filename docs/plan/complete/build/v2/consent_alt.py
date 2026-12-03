"""Consent screen redo (2 Dec feedback): two separate tick boxes kept, bigger icons, much shorter text.
Builds a 2-page PDF: mobile (current vs option A vs option B, plus Settings) and PC/tablet of option A."""
import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from base import *  # noqa: F401,F403
from wide_base import WCSS, frame
from wide_onb import split
from build_v2 import cell
import screens_onb  # noqa: F401
from screens_common import S

HERE = pathlib.Path(__file__).parent
OUT = HERE.parent.parent
TAG = "Kynex by QI Spine · Consent screen options · 2 Dec 2026"
NOW = next(s[4] for s in S if s[0] == "O4")


def tick(on):
    return f'<div class="tick {"on" if on else ""}" style="width:30px;height:30px;border-radius:9px">{ic("check", 17, 3) if on else ""}</div>'


def card_a(icon, tone, title, pill, line, link, on):
    tile = f'<div class="tile {tone}" style="width:60px;height:60px;border-radius:18px">{ic(icon, 30, 1.8)}</div>'
    return (f'<div class="card" style="padding:18px;{"border:2px solid #FF7800;background:#FFF9F2" if on else ""}"><div class="row top" style="gap:14px">{tile}'
            f'<div style="flex:1"><div class="row between"><div class="h3">{title}</div>{tick(on)}</div><div class="row" style="gap:6px;margin-top:2px">{pill}</div>'
            f'<div class="small muted" style="margin-top:8px">{line}</div>'
            + (f'<div class="small" style="margin-top:6px;font-weight:600;color:#B84A00">{link}</div>' if link else "") + '</div></div></div>')


REQ = '<span class="pill o">Required</span>'
OPT = '<span class="pill">Optional</span>'
A_CARDS = (card_a("doc", "", "Terms and privacy", REQ, "I agree to the Terms and Privacy Policy.", "Read the terms", True)
           + card_a("sparkle", "b", "Help improve Kynex", OPT, "Use my exercise videos and progress data to improve Kynex.", None, False))


def card_b(icon, tone, title, pill, link, on):
    return (f'<div class="card row" style="padding:16px 18px;gap:14px;{"border:2px solid #FF7800;background:#FFF9F2" if on else ""}"><div class="tile {tone}" style="width:60px;height:60px;border-radius:18px">{ic(icon, 30, 1.8)}</div>'
            f'<div style="flex:1"><div class="h3">{title}</div><div class="row" style="gap:8px;margin-top:4px">{pill}' + (f'<span class="tiny" style="font-weight:600;color:#B84A00">{link}</span>' if link else "") + f'</div></div>{tick(on)}</div>')


B_CARDS = (card_b("doc", "", "I accept the Terms and Privacy Policy", REQ, "Read", True)
           + card_b("sparkle", "b", "Use my data to improve Kynex", OPT, "What this means", False))


def mobile(cards):
    return screen(f'''<div class="body full">{topbar(back=True, right=None)}
<div class="stack s20" style="margin-top:8px"><div class="eyebrow">Step 2 of 4</div><div class="h1">Your privacy,<br>your choice</div>
<div class="stack">{cards}</div><div class="tiny muted row" style="gap:8px">{ic("shield", 16)} Change this any time in Settings.</div></div>
<div style="flex:1"></div><div class="btn">Continue</div></div>''', "light")


settings = screen(f'''<div class="body full">{topbar("Privacy and consent", back=True, right=None)}
<div class="card" style="padding:4px 16px">
<div class="li"><div class="tile" style="width:48px;height:48px;border-radius:15px">{ic("doc", 24)}</div><div style="flex:1"><div class="h3" style="font-size:15.5px">Terms and privacy</div><div class="tiny muted">Accepted 2 Dec 2026</div></div><span class="small" style="font-weight:600;color:#B84A00">View</span></div>
<div class="li"><div class="tile b" style="width:48px;height:48px;border-radius:15px">{ic("sparkle", 24)}</div><div style="flex:1"><div class="h3" style="font-size:15.5px">Help improve Kynex</div><div class="tiny muted">Videos and progress data</div></div>
<div style="width:48px;height:28px;border-radius:14px;background:#FF7800;position:relative;flex:none"><i style="position:absolute;top:3px;right:3px;width:22px;height:22px;border-radius:50%;background:#fff"></i></div></div></div>
<div class="card" style="margin-top:12px;padding:4px 16px">{"".join(f'<div class="li">{ic(i, 20)}<div style="flex:1" class="h3">{t}</div>{ic("chev", 18)}</div>' for i, t in [("doc", "Download my data"), ("kin", "Manage Kin access"), ("eye", "Who has viewed my data")])}</div>
<div style="flex:1"></div><div class="btn sec" style="color:#C62828;border-color:#F0C9C9">Delete my account</div></div>''', "light")

wide = split(1, f'''<div class="eyebrow">Step 2 of 4</div><div class="h1" style="margin:8px 0 22px">Your privacy, your choice</div>
<div class="stack">{A_CARDS}</div><div class="tiny muted row" style="gap:8px;margin-top:16px">{ic("shield", 16)} Change this any time in Settings.</div><div class="btn" style="margin-top:24px">Continue</div>''', "back")


def head(t):
    return f'<div class="ph"><div><div class="eb">Consent screen · your feedback</div><h2>{t}</h2></div><div class="r"><b>Kynex by QI Spine</b>Options for approval</div></div>'


def foot(n):
    return f'<div class="foot"><span>{TAG}</span><span>Page {n}</span></div>'


p1 = (f'<section class="page">{head("Shorter text, bigger icons, two separate boxes")}<div class="row4">'
      + cell("NOW", "Current (v2)", "Long sentences in both boxes; no icons.", NOW)
      + cell("OPTION A", "Short line under each title", "Big icon, title, Required/Optional, one short line. 'Read the terms' link stays. Recommended.", mobile(A_CARDS))
      + cell("OPTION B", "Title only", "Shortest: the title is the sentence. Details only behind 'Read' and 'What this means'.", mobile(B_CARDS))
      + cell("SETTINGS", "Privacy and consent (with A)", "The same icons and short titles in Settings, so both places match.", settings)
      + f'</div>{foot(1)}</section>')
p2 = (f'<section class="page">{head("Option A on PC and tablet")}<div class="wrow"><div><div class="flab">PC · 1440 × 900</div>{frame("pc", wide, 0.56)}</div>'
      f'<div><div class="flab">Tablet · 1180 × 820</div>{frame("tab", wide, 0.5)}</div></div>'
      f'<div class="wcap" style="margin-top:5mm;max-width:330mm"><p style="font-size:10pt">The removed detail (session recordings reviewed by your physio, data kept in India) moves into the Terms and the "Read the terms" page, so nothing is hidden, just not on this screen.</p></div>{foot(2)}</section>')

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
    f = OUT / "Kynex-Consent-Options.pdf"
    out.save(str(f), garbage=3, deflate=True)
    for i, pgx in enumerate(out):
        pgx.get_pixmap(dpi=110).save(str(OUT / f"Kynex-Consent-Options-p{i+1}.png"))
    print("wrote", f, round(f.stat().st_size / 1e6, 1), "MB")
