"""Builds the v2 mobile mockups PDF (4 phones per page) and one PNG per screen.
Run with the venv that has playwright:  python build_v2.py [--png]"""
import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from base import CSS, FONTS
import screens_onb  # noqa: F401  (registers screens)
import screens_app  # noqa: F401
import screens_clinic  # noqa: F401
from screens_common import S
from intro import intro_pages, lifegoal_page

HERE = pathlib.Path(__file__).parent
OUT = HERE.parent.parent  # docs/plan/complete
TAG = "Kynex by QI Spine · Mobile screens · final draft · 2 Dec 2026"


def cell(id_, title, note, html):
    return (f'<div class="cell"><div class="pf"><div class="sc">{html}</div></div>'
            f'<div><div class="id">{id_}</div><h3>{title}</h3><p>{note}</p></div></div>')


def pages():
    out, n = [], len(intro_pages()) + 1
    groups = []
    for s in S:
        if not groups or groups[-1][0] != s[1]:
            groups.append((s[1], []))
        groups[-1][1].append(s)
    for g, items in groups:
        if g == "Life Goal unlocking":
            out.append(lifegoal_page(n, "".join(cell(c[0], c[2], c[3], c[4]) for c in items)))
            n += 1
            continue
        for k in range(0, len(items), 4):
            chunk = items[k:k + 4]
            cells = "".join(cell(*c[0:1], c[2], c[3], c[4]) for c in chunk)
            cells += '<div class="cell"></div>' * (4 - len(chunk))
            part = f" ({k//4+1} of {(len(items)+3)//4})" if len(items) > 4 else ""
            out.append(f'<section class="page"><div class="ph"><div><div class="eb">{g}</div><h2>{g}{part}</h2></div>'
                       f'<div class="r"><b>Kynex by QI Spine</b>Mobile screens · final draft</div></div><div class="row4">{cells}</div>'
                       f'<div class="foot"><span>{TAG}</span><span>Page {n}</span></div></section>')
            n += 1
    return out


def html_doc():
    return (f"<!DOCTYPE html><html><head><meta charset='utf-8'><title>Kynex mobile screens v2</title>{FONTS}<style>{CSS}</style></head><body>"
            + "".join(intro_pages()) + "".join(pages()) + "</body></html>")


if __name__ == "__main__":
    from playwright.sync_api import sync_playwright
    src = HERE / "mockups_v2.html"
    src.write_text(html_doc(), encoding="utf-8")
    with sync_playwright() as p:
        b = p.chromium.launch(channel="msedge")
        pg = b.new_page()
        pg.goto(src.as_uri(), wait_until="networkidle")
        pg.wait_for_timeout(800)
        pdf = OUT / "Kynex-Mobile-Screens-v2.pdf"
        pg.pdf(path=str(pdf), width="420mm", height="236mm", print_background=True)
        print("wrote", pdf, round(pdf.stat().st_size / 1e6, 1), "MB")
        if "--png" in sys.argv:
            d = OUT / "screens-v2-png"
            d.mkdir(exist_ok=True)
            sp = b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
            for s in S:
                sp.set_content(f"<!DOCTYPE html><html><head><meta charset='utf-8'><base href='{HERE.as_uri()}/'>{FONTS}<style>{CSS} body{{margin:0}}</style></head>"
                               f"<body><div style='position:relative;width:390px;height:844px'>{s[4]}</div></body></html>", wait_until="networkidle")
                sp.screenshot(path=str(d / f"{s[0]}.png"))
            print("pngs", len(S))
        b.close()
