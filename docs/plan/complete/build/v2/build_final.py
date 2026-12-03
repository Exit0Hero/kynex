"""Builds the 2 Dec final-draft PDFs: mobile screens, PC/tablet screens and the F3 questionnaire.
Each page is printed alone and merged (Chromium shrinks long multi-page prints). A JPEG 'share' copy is made for Drive (10 MB limit).
python build_final.py [mobile] [wide] [q]"""
import io, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from base import CSS, FONTS

HERE = pathlib.Path(__file__).parent
OUT = HERE.parent.parent
PREV = OUT / "_final_prev"


def mobile():
    import build_v2 as B
    from intro import intro_pages
    return "Kynex-Mobile-Screens-Final-Draft", intro_pages() + B.pages(), ""


def wide():
    import build_wide as B
    from wide_base import WCSS
    return "Kynex-PC-Tablet-Screens-Final-Draft", B.pages(), WCSS


def quest():
    import q_build as Qb
    import q_render as R
    Qb.FORMATS["f3"] = ("F3", "Small groups", "", Qb.FORMATS["f3"][3])
    return "Kynex-Questionnaire-F3-Final-Draft", Qb.pages("f3"), R.QCSS + " .th{font-size:9pt;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#6B7A86}"


def render(name, secs, extra_css, browser):
    import pymupdf
    from PIL import Image
    head = f"<!DOCTYPE html><html><head><meta charset='utf-8'><base href='{HERE.as_uri()}/'>{FONTS}<style>{CSS}{extra_css}</style></head><body>"
    tmp, tpdf = HERE / "_f.html", HERE / "_f.pdf"
    pg = browser.new_page()
    out = pymupdf.open()
    for s in secs:
        tmp.write_text(head + s + "</body></html>", encoding="utf-8")
        pg.goto(tmp.as_uri(), wait_until="networkidle")
        pg.wait_for_timeout(150)
        pg.pdf(path=str(tpdf), width="420mm", height="236mm", print_background=True)
        with pymupdf.open(str(tpdf)) as d:
            out.insert_pdf(d)
    pg.close(); tmp.unlink(); tpdf.unlink()
    full = OUT / f"{name}.pdf"
    out.save(str(full), garbage=3, deflate=True)
    sh = pymupdf.open()
    PREV.mkdir(exist_ok=True)
    for k, p in enumerate(out):
        pix = p.get_pixmap(dpi=110)
        im = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
        bb = io.BytesIO(); im.save(bb, "JPEG", quality=72, optimize=True)
        npg = sh.new_page(width=p.rect.width, height=p.rect.height); npg.insert_image(npg.rect, stream=bb.getvalue())
        im.resize((im.width // 2, im.height // 2)).save(PREV / f"{name[6:12]}_{k + 1:02d}.png")
    share = OUT / f"{name}-share.pdf"
    sh.save(str(share), deflate=True)
    print(name, len(secs), "pages", round(full.stat().st_size / 1e6, 1), "MB full,", round(share.stat().st_size / 1e6, 1), "MB share")


if __name__ == "__main__":
    from playwright.sync_api import sync_playwright
    want = sys.argv[1:] or ["mobile", "wide", "q"]
    jobs = {"mobile": mobile, "wide": wide, "q": quest}
    with sync_playwright() as p:
        b = p.chromium.launch(channel="msedge")
        for w in want:
            render(*jobs[w](), b)
        b.close()
