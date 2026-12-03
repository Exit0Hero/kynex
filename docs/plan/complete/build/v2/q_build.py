"""Builds the three questionnaire PDFs (F2, F3, F5).  python q_build.py [f2|f3|f5 ...]"""
import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from base import CSS, FONTS
from build_v2 import cell
from q_data import Q, NQ, CHAPTERS, GROUPS, CHAT_CHAPTERS
import q_render as R

HERE = pathlib.Path(__file__).parent
OUT = HERE.parent.parent
DATE = "2 Dec 2026"

FORMATS = {
    "f2": ("F2", "One question per card", "Kynex-Questionnaire-F2-One-Per-Card.pdf",
           "Every question gets its own screen with big answer buttons. Single-choice answers move on by themselves; sliders and multi-choice need Next. Fastest to answer and easiest for older patients, but the most screens."),
    "f3": ("F3", "Small groups", "Kynex-Questionnaire-F3-Small-Groups.pdf",
           "Two to five related questions share one screen (for example height and weight, or the four mood questions). Far fewer screens, a little more reading on each."),
    "f5": ("F5", "Mixed: chat and cards", "Kynex-Questionnaire-F5-Mixed.pdf",
           "A conversation with Kynex for the personal chapters (Hello, Where it hurts, Health story, Your goal); quick cards for the factual ones (Safety check, Daily life, Your body). Height and weight share one card."),
}


def short(t, n=60):
    return t if len(t) <= n else t[:n - 1].rsplit(" ", 1)[0] + "…"


def sequence(fmt):
    """list of (chapter_label, id, title, note, html)"""
    seq = [("Start", "S0", "How would you like to answer?", "Tap (default), talk to Kynex, or get a call from the team. This is where the voice and call option (F4) lives.", R.start_choice())]

    def add_done(c):
        if R.SKY and c < 6:   # P6 celebrations dropped in the final draft
            seq.append((CHAPTERS[c], f"C{c + 1}", f"{CHAPTERS[c]} done", "Short celebration between chapters (progress option P6), with a soft chime.", R.chapter_done(c)))

    if fmt == "f2":
        for c in range(7):
            for i, q in enumerate(Q):
                if q[1] == c:
                    note = q[6] or ("Tap an answer to move on." if q[3] in R.AUTO else "")
                    seq.append((CHAPTERS[c], q[0], short(q[2]), note, R.f2_screen(i)))
            add_done(c)
    elif fmt == "f3":
        for c in range(7):
            for g in GROUPS:
                first = next(q for q in Q if q[0] == g[0])
                if first[1] != c:
                    continue
                notes = " ".join(n for n in (next(q for q in Q if q[0] == x)[6] for x in g) if n)
                seq.append((CHAPTERS[c], " + ".join(g) if len(g) < 4 else f"{g[0]} to {g[-1]}", short(first[2]) if len(g) == 1 else f"{len(g)} questions together", notes, R.f3_screen(g)))
            add_done(c)
    else:
        items = R.f5_screens()
        for c in range(7):
            for kind, pay in items:
                i = pay if kind != "group" else next(k for k, q in enumerate(Q) if q[0] == pay[0])
                if Q[i][1] != c:
                    continue
                if kind == "chat":
                    seq.append((CHAPTERS[c], Q[i][0], short(Q[i][2]), ("Chat: " + Q[i][6]) if Q[i][6] else "Chat with Kynex; earlier answers stay visible above.", R.f5_chat(i)))
                elif kind == "group":
                    seq.append((CHAPTERS[c], "5.1 + 5.2", "Height and weight", "One card for both.", R.f3_screen(pay)))
                else:
                    seq.append((CHAPTERS[c], Q[i][0], short(Q[i][2]), Q[i][6] or "Card.", R.f2_screen(i)))
            add_done(c)
    seq.append(("Finish", "END", "All your answers are in", "Direct customer: starter plan and free trial follow.", R.finish()))
    i23 = next(k for k, q in enumerate(Q) if q[0] == "2.3")
    seq.append(("Voice and call (F4)", "V1", "Talk instead", "The Talk instead button on every question opens this. Answers so far are kept.", R.talk_sheet(i23)))
    seq.append(("Voice and call (F4)", "V2", "Answering by voice", "Kynex reads the question in the patient's language (Sarvam voice); the spoken answer is matched to a choice the patient can correct.", R.voice_mode(i23)))
    seq.append(("Voice and call (F4)", "V3", "Call requested", "A team member asks the same questions on a call and fills them in.", R.call_booked()))
    return seq


def cover(fmt, seq, n):
    code, name, fname, desc = FORMATS[fmt]
    per = {}
    for ch, *_ in seq:
        per[ch] = per.get(ch, 0) + 1
    rows = "".join(f'<tr><td style="padding:2.4mm 4mm;border-bottom:1px solid #E4E1D6;font-weight:600">{k}</td><td style="padding:2.4mm 4mm;border-bottom:1px solid #E4E1D6;text-align:right">{v}</td></tr>' for k, v in per.items())
    return f'''<section class="page"><div class="ph"><div><div class="eb">Direct-customer questionnaire · format {code} · final draft</div><h2>{name}</h2></div><div class="r"><b>Kynex by QI Spine</b>Final draft · {DATE}</div></div>
<div class="row top" style="gap:14mm;align-items:flex-start"><div style="flex:1.3;font-size:11.5pt;line-height:1.6;color:#33414c">
<p>{desc}</p>
<p style="margin-top:4mm"><b>Who sees it:</b> only customers who join directly in the app. Centre patients skip it; their physio enters these details at the centre.</p>
<p style="margin-top:4mm"><b>Questions:</b> {NQ}, from the v1 questionnaire plus the 22 "Your body" questions you chose (name, age, gender and language come from the profile and are not asked again).</p>
<p style="margin-top:4mm"><b>Progress shown:</b> the chapter bar only (P5): seven segments that fill as questions are answered, with "Question 6 of {NQ} · about 7 min left" underneath. Light background throughout; no sunrise and no celebrations.</p>
<p style="margin-top:4mm"><b>Where the questions live:</b> the "Kynex Questionnaire - Questions (live source)" Google Sheet. Each row is one question with its answer type, options, rules and screen number; the app reads the sheet, so questions can be added, removed or reworded without an app update. Later they move into the Kynex database with the same columns.</p>
<p style="margin-top:4mm"><b>Voice and call (F4):</b> chosen on the first screen, and a "Talk instead" button sits on every question. See the last page.</p>
<p style="margin-top:4mm"><b>Example patient:</b> Rahul, 41, lower back pain. Answers shown are examples.</p></div>
<div style="flex:1"><div class="th" style="margin-bottom:3mm">Screens in this format: {n}</div><table style="width:100%;border-collapse:collapse;font-size:10.5pt;background:#fff;border-radius:12px;overflow:hidden">{rows}</table></div></div>
<div class="foot"><span>Kynex by QI Spine · Questionnaire format {code} · {DATE}</span><span>Page 1</span></div></section>'''


def pages(fmt):
    seq = sequence(fmt)
    code, name, *_ = FORMATS[fmt]
    out = [cover(fmt, seq, len(seq))]
    n = 2
    groups = []
    for s in seq:
        if not groups or groups[-1][0] != s[0]:
            groups.append((s[0], []))
        groups[-1][1].append(s)
    for g, items in groups:
        for k in range(0, len(items), 4):
            ch = items[k:k + 4]
            cells = "".join(cell(c[1], c[2], c[3], c[4]) for c in ch) + '<div class="cell"></div>' * (4 - len(ch))
            part = f" ({k // 4 + 1} of {(len(items) + 3) // 4})" if len(items) > 4 else ""
            out.append(f'<section class="page"><div class="ph"><div><div class="eb">Format {code} · {name}</div><h2>{g}{part}</h2></div><div class="r"><b>Kynex by QI Spine</b>Questionnaire · {code}</div></div>'
                       f'<div class="row4">{cells}</div><div class="foot"><span>Kynex by QI Spine · Questionnaire format {code} · {DATE}</span><span>Page {n}</span></div></section>')
            n += 1
    return out


def build(fmts):
    import pymupdf
    from playwright.sync_api import sync_playwright
    head = f"<!DOCTYPE html><html><head><meta charset='utf-8'><base href='{HERE.as_uri()}/'>{FONTS}<style>{CSS}{R.QCSS} .th{{font-size:9pt;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#6B7A86}}</style></head><body>"
    tmp, tpdf = HERE / "_q.html", HERE / "_q.pdf"
    with sync_playwright() as p:
        b = p.chromium.launch(channel="msedge"); pg = b.new_page()
        for f in fmts:
            out = pymupdf.open()
            ps = pages(f)
            for s in ps:
                tmp.write_text(head + s + "</body></html>", encoding="utf-8")
                pg.goto(tmp.as_uri(), wait_until="networkidle")
                pg.pdf(path=str(tpdf), width="420mm", height="236mm", print_background=True)
                with pymupdf.open(str(tpdf)) as d:
                    out.insert_pdf(d)
            full = OUT / ("_full_" + FORMATS[f][2])
            out.save(str(full), garbage=3, deflate=True)
            # share copy (images) for Drive
            import io
            from PIL import Image
            sh = pymupdf.open()
            prev = OUT / "_qprev"; prev.mkdir(exist_ok=True)
            for k, pgx in enumerate(out):
                pix = pgx.get_pixmap(dpi=110)
                im = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
                bb = io.BytesIO(); im.save(bb, "JPEG", quality=72, optimize=True)
                npg = sh.new_page(width=pgx.rect.width, height=pgx.rect.height); npg.insert_image(npg.rect, stream=bb.getvalue())
                im.resize((im.width // 2, im.height // 2)).save(prev / f"{f}_{k + 1:02d}.png")
            dst = OUT / FORMATS[f][2]
            sh.save(str(dst), deflate=True)
            print("wrote", dst, len(ps), "pages", round(dst.stat().st_size / 1e6, 1), "MB")
        b.close()
    tmp.unlink(); tpdf.unlink()


if __name__ == "__main__":
    build([a for a in sys.argv[1:]] or ["f2", "f3", "f5"])
