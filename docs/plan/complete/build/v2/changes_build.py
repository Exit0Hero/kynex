"""2 Dec changes PDF: only the new or changed screens (mobile 4 per page, then PC + tablet pairs)."""
import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from base import CSS, FONTS
from build_v2 import cell
import build_wide as bw
from wide_base import W, WCSS
from screens_common import S

HERE = pathlib.Path(__file__).parent
OUT = HERE.parent.parent
TAG = "Kynex by QI Spine · Changes of 2 Dec 2026 (round 2)"
MOB = ["O4", "Q5a", "O11b", "O11c2", "O11d", "P26", "P27"]
WID = ["WO4", "WQ5a", "WO10b2", "WO10c", "WP25"]


def head(eb, t):
    return f'<div class="ph"><div><div class="eb">{eb}</div><h2>{t}</h2></div><div class="r"><b>Kynex by QI Spine</b>Changes for approval</div></div>'


def pages():
    out, n = [], 1
    items = [next(s for s in S if s[0] == i) for i in MOB]
    for k in range(0, len(items), 4):
        ch = items[k:k + 4]
        cells = "".join(cell(c[0], c[2], c[3], c[4]) for c in ch) + '<div class="cell"></div>' * (4 - len(ch))
        out.append(f'<section class="page">{head("Phone", "Consent, body details, fingerprint")}<div class="row4">{cells}</div><div class="foot"><span>{TAG}</span><span>Page {n}</span></div></section>')
        n += 1
    for i in WID:
        s = next(x for x in W if x[0] == i)
        out.append(bw.pair_page(n, s).replace(bw.TAG, TAG))
        n += 1
    return out


if __name__ == "__main__":
    import pymupdf
    from playwright.sync_api import sync_playwright
    headhtml = f"<!DOCTYPE html><html><head><meta charset='utf-8'><base href='{HERE.as_uri()}/'>{FONTS}<style>{CSS}{WCSS}</style></head><body>"
    out = pymupdf.open(); tmp, tpdf = HERE / "_c.html", HERE / "_c.pdf"
    with sync_playwright() as p:
        b = p.chromium.launch(channel="msedge"); pg = b.new_page()
        for s in pages():
            tmp.write_text(headhtml + s + "</body></html>", encoding="utf-8")
            pg.goto(tmp.as_uri(), wait_until="networkidle")
            pg.pdf(path=str(tpdf), width="420mm", height="236mm", print_background=True)
            with pymupdf.open(str(tpdf)) as d:
                out.insert_pdf(d)
        b.close()
    tmp.unlink(); tpdf.unlink()
    f = OUT / "Kynex-Changes-2Dec-Round2.pdf"
    out.save(str(f), garbage=3, deflate=True)
    prev = OUT / "_chg"; prev.mkdir(exist_ok=True)
    for i, pgx in enumerate(out):
        pgx.get_pixmap(dpi=80).save(str(prev / f"c{i + 1:02d}.png"))
    print("wrote", f, round(f.stat().st_size / 1e6, 1), "MB", len(out), "pages")
