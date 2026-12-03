"""Builds the PC and tablet mockups PDF. Each page: the PC layout (1440x900) next to the tablet layout (1180x820).
Run with the venv that has playwright:  python build_wide.py"""
import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from base import CSS, FONTS
from wide_base import W, WCSS, frame
import wide_onb  # noqa: F401  (registers screens)
import wide_app  # noqa: F401
import wide_clinic  # noqa: F401
from wide_intro import intro_pages, PORT, TOURGRID

HERE = pathlib.Path(__file__).parent
OUT = HERE.parent.parent
TAG = "Kynex by QI Spine · PC and tablet screens · final draft · 2 Dec 2026"


def head(eb, title):
    return (f'<div class="ph"><div><div class="eb">{eb}</div><h2>{title}</h2></div>'
            f'<div class="r"><b>Kynex by QI Spine</b>PC and tablet screens</div></div>')


def foot(n):
    return f'<div class="foot"><span>{TAG}</span><span>Page {n}</span></div>'


def pair_page(n, s):
    id_, g, title, note, html, kind = s
    return (f'<section class="page">{head(g, title)}<div class="wrow">'
            f'<div><div class="flab">PC · 1440 × 900</div>{frame("pc", html, 0.56)}</div>'
            f'<div><div class="flab">Tablet · 1180 × 820</div>{frame("tab", html, 0.5)}</div></div>'
            f'<div class="wcap" style="margin-top:5mm;max-width:330mm"><div class="id">{id_}</div><p style="font-size:10pt">{note}</p></div>{foot(n)}</section>')


def port_page(n, items, eb, title):
    cells = "".join(f'<div style="width:{820*0.5+28:.0f}px"><div class="flab">Tablet portrait · 820 × 1180</div>{frame("port", h, 0.5)}'
                    f'<div class="wcap" style="margin-top:3mm"><div class="id">{i}</div><h3>{t}</h3><p>{nt}</p></div></div>' for i, t, nt, h in items)
    return f'<section class="page">{head(eb, title)}<div class="wrow" style="gap:8mm">{cells}</div>{foot(n)}</section>'


def grid_page(n, items, eb, title, note):
    cells = "".join(f'<div><div class="flab">{t}</div>{frame("pc", h, 0.3)}</div>' for t, h in items)
    return (f'<section class="page">{head(eb, title)}<div style="display:grid;grid-template-columns:repeat(3,auto);gap:7mm 9mm;justify-content:center">{cells}</div>'
            f'<div class="wcap" style="margin-top:4mm;max-width:330mm"><p style="font-size:10pt">{note}</p></div>{foot(n)}</section>')


def pages():
    out = intro_pages()
    n = len(out) + 1
    order = ["Onboarding", "Today and sessions", "Progress and rewards", "Care", "Kynex Kin", "Learn and account", "Clinic platform (physio, PC and tablet)"]
    for s in sorted(W, key=lambda x: order.index(x[1])):
        if s[0] == "TOUR":
            out.append(grid_page(n, TOURGRID, s[1], s[2], s[3]))
        elif s[0].startswith("PORT"):
            out.append(port_page(n, PORT[s[0]], s[1], s[2]))
        else:
            out.append(pair_page(n, s))
        n += 1
    return out


def html_doc():
    return (f"<!DOCTYPE html><html><head><meta charset='utf-8'><title>Kynex PC and tablet screens</title>{FONTS}<style>{CSS}{WCSS}</style></head><body>"
            + "".join(pages()) + "</body></html>")


if __name__ == "__main__":
    # Chromium shrinks multi-page prints of this document, so each page is printed alone and merged.
    import pymupdf
    from playwright.sync_api import sync_playwright
    secs = pages()
    headhtml = f"<!DOCTYPE html><html><head><meta charset='utf-8'><title>Kynex PC and tablet screens</title>{FONTS}<style>{CSS}{WCSS}</style></head><body>"
    (HERE / "mockups_wide.html").write_text(headhtml + "".join(secs) + "</body></html>", encoding="utf-8")
    tmp, tpdf = HERE / "_page.html", HERE / "_page.pdf"
    out = pymupdf.open()
    with sync_playwright() as p:
        b = p.chromium.launch(channel="msedge")
        pg = b.new_page()
        for s in secs:
            tmp.write_text(headhtml + s + "</body></html>", encoding="utf-8")
            pg.goto(tmp.as_uri(), wait_until="networkidle")
            pg.pdf(path=str(tpdf), width="420mm", height="236mm", print_background=True)
            with pymupdf.open(str(tpdf)) as d:
                out.insert_pdf(d)
        b.close()
    tmp.unlink(); tpdf.unlink()
    pdf = OUT / "Kynex-PC-Tablet-Screens.pdf"
    out.save(str(pdf), garbage=3, deflate=True)
    print("wrote", pdf, round(pdf.stat().st_size / 1e6, 1), "MB", len(secs), "pages")
