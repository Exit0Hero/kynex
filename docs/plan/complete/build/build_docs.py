"""Renders the plan, questionnaire and architecture markdown into styled A4 PDFs (Kynex by QI Spine look).
Run with a Python that has 'markdown' installed: python build_docs.py"""
import pathlib
import subprocess

import markdown

HERE = pathlib.Path(__file__).resolve().parent
DOCS = HERE.parent
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
FILES = [("00-KYNEX-PLAN-FINAL-DRAFT.md", "Kynex-Plan-Final-Draft.pdf"),
         ("01-SPRINT-1-PLAN.md", "Kynex-Sprint-1-Plan.pdf"),
         ("01-COMPLETE-PLAN.md", "Kynex-1-Complete-Plan-v1.pdf"),
         ("02-QUESTIONNAIRE.md", "Kynex-2-Questionnaire-v1.pdf"),
         ("03-ARCHITECTURE-AND-SECURITY.md", "Kynex-3-Architecture-and-Security-v1.pdf"),
         ("04-PLAN-V2-CHANGES.md", "Kynex-4-Plan-v2-Changes.pdf"),
         ("05-CONTENT-PIPELINE-CLAUDE-CODE.md", "Kynex-5-Content-Pipeline.pdf")]
ONLY = __import__("sys").argv[1:]

CSS = """
@page { size: A4; margin: 16mm 15mm 16mm; }
* { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font-family: 'Inter', 'Segoe UI', sans-serif; color: #1d2b36; font-size: 9.6pt; line-height: 1.5; }
.band { background: radial-gradient(70% 120% at 100% 0%, rgba(255,120,0,.35), transparent 55%), linear-gradient(150deg,#00507D,#003F63 60%,#002A44);
        color: #F7F5EF; border-radius: 14px; padding: 9mm 10mm; margin-bottom: 7mm; }
.band .eb { font-size: 8pt; letter-spacing: .16em; text-transform: uppercase; color: #FFB15C; font-weight: 700; }
h1 { font-size: 21pt; line-height: 1.15; margin: 2mm 0 0; color: #fff; letter-spacing: -.01em; }
.band p, .band em { color: #C9D7E2; }
h2 { font-size: 13.5pt; color: #003F63; margin: 8mm 0 2.5mm; padding-bottom: 1.5mm; border-bottom: 2px solid #FF7800; page-break-after: avoid; }
h3 { font-size: 11pt; color: #0B2233; margin: 5mm 0 2mm; page-break-after: avoid; }
p { margin: 0 0 2.5mm; }
table { width: 100%; border-collapse: collapse; margin: 2mm 0 4mm; font-size: 8.8pt; page-break-inside: auto; }
tr { page-break-inside: avoid; }
th { background: #003F63; color: #fff; text-align: left; padding: 2mm 2.5mm; font-weight: 600; }
td { padding: 1.8mm 2.5mm; border-bottom: 1px solid #E4E1D6; vertical-align: top; }
tr:nth-child(even) td { background: #FAF8F3; }
code { font-family: Consolas, monospace; font-size: 8.5pt; background: #F1EEE5; padding: 0 1mm; border-radius: 3px; }
pre { background: #0F2231; color: #DCE6EE; padding: 4mm; border-radius: 10px; font-size: 7.8pt; line-height: 1.35; overflow: hidden; white-space: pre; }
pre code { background: none; color: inherit; }
ul, ol { margin: 0 0 3mm 5mm; padding-left: 3mm; } li { margin-bottom: 1mm; }
strong { color: #0B2233; }
a { color: #C2410C; text-decoration: none; }
hr { border: none; border-top: 1px solid #E4E1D6; margin: 5mm 0; }
"""

for src, out in FILES:
    if ONLY and src[:2] not in ONLY:
        continue
    md = (DOCS / src).read_text(encoding="utf-8")
    lines = md.split("\n")
    title = lines[0].lstrip("# ").strip()
    # Python-Markdown needs a blank line before a list and 4-space nesting; the source uses GitHub style.
    import re
    fixed, prev = [], ""
    is_item = lambda s: re.match(r"^\s*(?:[-*]|\d+\.)\s", s) is not None
    for ln in lines[1:]:
        m = re.match(r"^( +)((?:[-*]|\d+\.)\s.*)$", ln)
        if m:
            ln = " " * (len(m.group(1)) * 2) + m.group(2)
        elif re.match(r"^ {2,3}\S", ln) and is_item(prev):
            ln = "    " + ln.lstrip()
        if is_item(ln) and prev.strip() and not is_item(prev) and not re.match(r"^ {2,}\S", prev):
            fixed.append("")
        fixed.append(ln)
        prev = ln
    rest = "\n".join(fixed)
    body = markdown.markdown(rest, extensions=["tables", "fenced_code", "sane_lists"])
    head = f'<div class="band"><div class="eb">Kynex by QI Spine · plan</div><h1>{title}</h1></div>'
    html = (f"<!DOCTYPE html><html><head><meta charset='utf-8'><title>{title}</title>"
            "<link href='https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=swap' rel='stylesheet'>"
            f"<style>{CSS}</style></head><body>{head}{body}</body></html>")
    tmp = HERE / f"_{src}.html"
    tmp.write_text(html, encoding="utf-8")
    from playwright.sync_api import sync_playwright  # Edge's --print-to-pdf returns early when Edge is already open
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel="msedge"); pg = b.new_page()
        pg.goto(tmp.as_uri(), wait_until="networkidle"); pg.pdf(path=str(DOCS / out), prefer_css_page_size=True, print_background=True); b.close()
    tmp.unlink()
    print("wrote", DOCS / out)
