"""Progress options P1-P6 for the direct-customer questionnaire: a PDF (3 moments per option) and one short video per option.
  python progress_opts.py pdf | video"""
import pathlib, sys, math, shutil
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from base import *  # noqa: F401,F403
import q_render as R
R.SKY = True  # the options PDF shows the sunrise
from q_data import Q, NQ, CHAPTERS, minutes_left

HERE = pathlib.Path(__file__).parent
OUT = HERE.parent.parent
CREAM = "radial-gradient(130% 55% at 100% 0%, #FFF3E4 0%, transparent 60%), linear-gradient(180deg, #FBFAF6, #F4F1E9)"

OPTS = {
    "P1": ("Sunrise", "The whole screen slowly goes from night to full daylight, and a small sun climbs an arc at the top as questions are answered.",
           "Calm and beautiful; needs no reading; matches the night-to-day onboarding already approved.", "Doesn't say exactly how much is left."),
    "P2": ("Walking path", "A thin trail across the top with a small walker heading to a finish flag. Each chapter is a stop on the way.",
           "Easy to understand at a glance; playful; links to the idea of a recovery journey.", "Takes a strip of space at the top."),
    "P3": ("Body filling in", "A small 3D body in the corner fills with colour from the feet up as the questions are answered.",
           "On-brand (the 3D body is Kynex's signature); feels like building your body profile.", "Less exact; the colour fill can look like pain areas, so it needs a neutral colour."),
    "P4": ("Ring with time left", "A ring in the corner fills up, with 'About 4 min left' beside it.",
           "Compact and exact; time left is what people actually want to know.", "Plain; feels more like a form."),
    "P5": ("Chapter bar with count", "The seven chapter segments fill up, with 'Question 18 of 64 · about 6 min left' underneath.",
           "Most precise; shows chapters and questions; easy to build.", "Seeing '64' can feel long at the start."),
    "P6": ("Chapter celebrations", "After each chapter, a one-second card with a sparkle and a kind line: 'Nice start', 'Halfway there', 'Almost there'.",
           "Keeps people going through the long middle; a moment of reward.", "Adds 6 extra taps unless it moves on by itself (it can after 1.5 s)."),
}


def mini_header(dark=False):
    mut = "#9FB0BE" if dark else "#5B6B78"
    return (f'<div class="row between" style="height:50px;position:relative;z-index:2"><div class="tb-back" style="width:40px;height:40px">{ic("back", 20)}</div>'
            f'<div class="h3" style="font-size:15px">Your questions</div><div class="tiny" style="width:40px;text-align:right;font-weight:600;color:{mut}">Save</div></div>')


def qcard(i):
    q = Q[i]
    return f'<div class="card lt" style="padding:20px 18px;position:relative;z-index:2">{R.orb_q(q[2], False)}<div style="margin-top:16px">{R.widget(q)}</div></div>'


def path_strip(p):
    W = 350
    pts = [(12 + k * (W - 24) / 6, 24 + 10 * math.sin(k * 1.3)) for k in range(7)]
    d = "M" + " L".join(f"{x:.0f} {y:.0f}" for x, y in pts)
    # walker position along the polyline
    seg = p * 6
    k = min(int(seg), 5); f = seg - k
    wx = pts[k][0] + (pts[k + 1][0] - pts[k][0]) * f; wy = pts[k][1] + (pts[k + 1][1] - pts[k][1]) * f
    stops = "".join(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="5" fill="{"#FF7800" if j / 6 <= p else "#fff"}" stroke="#FF7800" stroke-width="2"/>' for j, (x, y) in enumerate(pts))
    return (f'<div style="position:relative;z-index:2;margin:4px 0 6px"><svg width="{W}" height="56" viewBox="0 0 {W} 56">'
            f'<path d="{d}" fill="none" stroke="#E2DDD1" stroke-width="4" stroke-dasharray="2 7" stroke-linecap="round"/>'
            f'<clipPath id="pc"><rect x="0" y="0" width="{wx:.0f}" height="56"/></clipPath><path d="{d}" fill="none" stroke="#FF9A3C" stroke-width="4" stroke-linecap="round" clip-path="url(#pc)"/>{stops}'
            f'<g transform="translate({wx:.0f} {wy - 18:.0f})"><circle r="5" fill="#0B2233"/><path d="M-4 6h8l2 12h-3l-2-7-2 7h-3z" fill="#0B2233"/></g>'
            f'<g transform="translate({pts[6][0]:.0f} {pts[6][1] - 22:.0f})"><path d="M0 0v20" stroke="#0B2233" stroke-width="2"/><path d="M0 0h12l-3 4 3 4H0z" fill="#FF7800"/></g></svg>'
            f'<div class="row between tiny" style="font-weight:600;color:#5B6B78;margin-top:-2px"><span>{CHAPTERS[min(6, int(p * 7))]}</span><span>Finish</span></div></div>')


def body_fill(p):
    cut = (1 - p) * 100
    return (f'<div style="position:absolute;right:14px;top:58px;width:84px;height:170px;z-index:3">'
            f'<div style="position:absolute;inset:0;display:flex;justify-content:center;filter:grayscale(1) opacity(.35)">{body("front", 170)}</div>'
            f'<div style="position:absolute;inset:0;display:flex;justify-content:center;clip-path:inset({cut:.0f}% 0 0 0)">{body("front", 170)}</div>'
            f'<div class="tiny" style="position:absolute;left:-70px;top:70px;width:66px;text-align:right;font-weight:700;color:#B84A00">{round(p * 100)}%<br><span style="color:#5B6B78;font-weight:600">done</span></div></div>')


def ring_corner(i):
    p = i / NQ
    return (f'<div class="row" style="gap:10px;position:relative;z-index:2;margin:2px 0 10px;justify-content:flex-end">'
            f'<div style="text-align:right"><div class="small" style="font-weight:700">About {minutes_left(i)} min left</div><div class="tiny muted">{CHAPTERS[Q[i][1]]}</div></div>'
            f'{ring(p, 58, 6, str(round(p * 100)) + "%", "", fs=15)}</div>')


def prog_screen(opt, p):
    i = min(NQ - 1, int(p * NQ))
    if opt == "P1":
        dk = R.is_dark(p)
        return screen(f'{R.sun_arc(p, dk)}<div class="body full" style="z-index:2">{mini_header(dk)}<div style="height:110px"></div>{qcard(i)}</div>', "dark" if dk else "light", bg=R.sky(p))
    if opt == "P2":
        return screen(f'<div class="body full">{mini_header()}{path_strip(p)}{qcard(i)}</div>', "light", bg=CREAM)
    if opt == "P3":
        return screen(f'<div class="body full">{mini_header()}{body_fill(p)}<div style="height:180px"></div>{qcard(i)}</div>', "light", bg=CREAM)
    if opt == "P4":
        return screen(f'<div class="body full">{mini_header()}{ring_corner(i)}{qcard(i)}</div>', "light", bg=CREAM)
    if opt == "P5":
        return screen(f'<div class="body full">{R.header(i, Q[i][1], False, True)}<div style="height:14px"></div>{qcard(i)}</div>', "light", bg=CREAM)
    if opt == "P6":
        c = max(0, min(5, int(p * 7) - 1))
        return R.chapter_done(c)
    if opt == "COMBO":
        return R.qframe(i, qcard(i).replace('position:relative;z-index:2', 'position:relative;z-index:2'), p=p, sun=True)


# ---------------- PDF ----------------
def phone(html):
    return f'<div class="pf"><div class="sc">{html}</div></div>'


def opt_page(n, code, moments):
    name, what, pros, cons = OPTS[code]
    phones = "".join(f'<div><div class="flab" style="font-size:8pt;font-weight:700;letter-spacing:.1em;color:#6B7A86;margin-bottom:2mm">{lab}</div>{phone(prog_screen(code, p))}</div>' for lab, p in moments)
    return (f'<section class="page"><div class="ph"><div><div class="eb">How progress could be shown · {code}</div><h2>{name}</h2></div><div class="r"><b>Kynex by QI Spine</b>Progress options</div></div>'
            f'<div class="row top" style="gap:9mm;align-items:flex-start">{phones}<div style="flex:1;font-size:11pt;line-height:1.55;color:#33414c;padding-top:6mm">'
            f'<p>{what}</p><p style="margin-top:5mm"><b style="color:#0F6A45">Good:</b> {pros}</p><p style="margin-top:3mm"><b style="color:#B02020">Watch out:</b> {cons}</p>'
            f'<p style="margin-top:5mm;color:#5B6B78">Video: Kynex-Progress-{code}.mp4</p></div></div>'
            f'<div class="foot"><span>Kynex by QI Spine · Progress options · 2 Dec 2026</span><span>Page {n}</span></div></section>')


def cover_page():
    rows = "".join(f'<tr><td style="padding:3mm 4mm;border-bottom:1px solid #E4E1D6;font-weight:700;color:#003F63;width:16mm">{k}</td><td style="padding:3mm 4mm;border-bottom:1px solid #E4E1D6;font-weight:700;width:55mm">{v[0]}</td><td style="padding:3mm 4mm;border-bottom:1px solid #E4E1D6;color:#33414c">{v[1]}</td></tr>' for k, v in OPTS.items())
    return (f'<section class="page"><div class="ph"><div><div class="eb">Direct-customer questionnaire</div><h2>How progress could be shown</h2></div><div class="r"><b>Kynex by QI Spine</b>Progress options · 2 Dec 2026</div></div>'
            f'<table style="border-collapse:collapse;font-size:11pt;width:100%;background:#fff;border-radius:14px;overflow:hidden">{rows}</table>'
            f'<p style="margin-top:6mm;font-size:11pt;color:#33414c;line-height:1.55">Each option is shown at the start, the middle and near the end of the 64 questions, and has its own short video. '
            f'They can be combined: my recommendation is <b>P1 + P5 + P6</b> (last page), which is also what the three questionnaire format PDFs use.</p>'
            f'<div class="foot"><span>Kynex by QI Spine · Progress options · 2 Dec 2026</span><span>Page 1</span></div></section>')


def combo_page(n):
    moments = [("START", 0.05), ("MIDDLE", 0.5), ("NEAR THE END", 0.88)]
    phones = "".join(f'<div><div class="flab" style="font-size:8pt;font-weight:700;letter-spacing:.1em;color:#6B7A86;margin-bottom:2mm">{lab}</div>{phone(prog_screen("COMBO", p))}</div>' for lab, p in moments)
    phones += f'<div><div class="flab" style="font-size:8pt;font-weight:700;letter-spacing:.1em;color:#6B7A86;margin-bottom:2mm">BETWEEN CHAPTERS</div>{phone(R.chapter_done(3))}</div>'
    return (f'<section class="page"><div class="ph"><div><div class="eb">Recommended</div><h2>P1 + P5 + P6 together</h2></div><div class="r"><b>Kynex by QI Spine</b>Progress options</div></div>'
            f'<div class="row4">{phones}</div><div class="foot"><span>Kynex by QI Spine · Progress options · 2 Dec 2026 · video: Kynex-Progress-Recommended.mp4</span><span>Page {n}</span></div></section>')


def build_pdf():
    import pymupdf, io
    from PIL import Image
    from playwright.sync_api import sync_playwright
    moments = [("START", 0.06), ("MIDDLE", 0.5), ("NEAR THE END", 0.9)]
    secs = [cover_page()] + [opt_page(k + 2, code, moments if code != "P6" else [("AFTER CHAPTER 1", 0.2), ("AFTER CHAPTER 4", 0.62), ("AFTER CHAPTER 6", 0.9)]) for k, code in enumerate(OPTS)] + [combo_page(8)]
    head = f"<!DOCTYPE html><html><head><meta charset='utf-8'><base href='{HERE.as_uri()}/'>{FONTS}<style>{CSS}{R.QCSS}</style></head><body>"
    out = pymupdf.open(); tmp, tpdf = HERE / "_p.html", HERE / "_p.pdf"
    with sync_playwright() as p:
        b = p.chromium.launch(channel="msedge"); pg = b.new_page()
        for s in secs:
            tmp.write_text(head + s + "</body></html>", encoding="utf-8")
            pg.goto(tmp.as_uri(), wait_until="networkidle")
            pg.pdf(path=str(tpdf), width="420mm", height="236mm", print_background=True)
            with pymupdf.open(str(tpdf)) as d:
                out.insert_pdf(d)
        b.close()
    tmp.unlink(); tpdf.unlink()
    sh = pymupdf.open(); prev = OUT / "_qprev"; prev.mkdir(exist_ok=True)
    for k, pgx in enumerate(out):
        pix = pgx.get_pixmap(dpi=110); im = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
        bb = io.BytesIO(); im.save(bb, "JPEG", quality=74, optimize=True)
        npg = sh.new_page(width=pgx.rect.width, height=pgx.rect.height); npg.insert_image(npg.rect, stream=bb.getvalue())
        im.resize((im.width // 2, im.height // 2)).save(prev / f"prog_{k + 1:02d}.png")
    dst = OUT / "Kynex-Progress-Options.pdf"; sh.save(str(dst), deflate=True)
    print("wrote", dst, round(dst.stat().st_size / 1e6, 1), "MB")


# ---------------- videos ----------------
FPS = 25


def ease(x):
    x = max(0.0, min(1.0, x)); return x * x * (3 - 2 * x)


def vframe(code, t, dur):
    p = ease(max(0, t - 0.8) / (dur - 2.0))
    if code == "P6":
        # questions run; at each chapter end a celebration card pops in for ~1.1 s
        seg = (dur - 1.0) / 7
        c = min(6, int(t / seg)); lt = t - c * seg
        if c < 6 and lt > seg - 1.15:
            k = ease((lt - (seg - 1.15)) / .3)
            html = f'<div style="position:absolute;inset:0;opacity:{k:.2f};transform:scale({.94 + .06 * k:.3f})">{R.chapter_done(c)}</div>'
            base = prog_screen("P5", (c + 1) / 7 - .01)
            screen_html = base + html
        else:
            screen_html = prog_screen("P5", min(.999, c / 7 + (lt / seg) / 7))
        name, what = OPTS[code][0], OPTS[code][1]
    elif code == "COMBO":
        seg = (dur - 1.0) / 7
        c = min(6, int(t / seg)); lt = t - c * seg
        pp = min(.999, c / 7 + (lt / seg) / 7)
        screen_html = prog_screen("COMBO", pp)
        if c < 6 and lt > seg - 1.15:
            k = ease((lt - (seg - 1.15)) / .3)
            screen_html += f'<div style="position:absolute;inset:0;opacity:{k:.2f}">{R.chapter_done(c)}</div>'
        name, what = "Recommended: P1 + P5 + P6", "Sunrise sky, the chapter bar with the question count, and a short celebration after each chapter."
    else:
        screen_html = prog_screen(code, min(.999, p))
        name, what = OPTS[code][0], OPTS[code][1]
    label = code if code != "COMBO" else "P1 + P5 + P6"
    return (f'<div style="position:absolute;inset:0;background:linear-gradient(150deg,#F7F2E9,#EFE8DB);font-family:Inter">'
            f'<div style="position:absolute;left:90px;top:200px;width:560px"><div style="font-size:16px;font-weight:700;letter-spacing:.16em;color:#C2410C">HOW PROGRESS COULD BE SHOWN · {label}</div>'
            f'<div style="font-size:52px;font-weight:700;letter-spacing:-.03em;color:#0B2233;margin-top:14px;line-height:1.05">{name}</div>'
            f'<div style="font-size:21px;color:#33414c;margin-top:20px;line-height:1.5">{what}</div>'
            f'<div style="margin-top:34px;display:flex;gap:16px;align-items:center"><div style="width:52px;height:52px;border-radius:15px;background:linear-gradient(135deg,#FFB15C,#FF7800);display:grid;place-items:center;font-weight:800;color:#0B2233;font-size:26px">K</div><div style="font-weight:800;font-size:22px;color:#0B2233">Kynex <span style="font-weight:600;font-size:15px;color:#6B7A86">by QI Spine</span></div></div></div>'
            f'<div style="position:absolute;right:150px;top:40px;width:300px;height:650px;border-radius:46px;background:#0d1114;padding:9px;box-shadow:0 24px 50px rgba(11,34,51,.3)">'
            f'<div style="width:390px;height:844px;transform:scale(.7333);transform-origin:0 0;border-radius:48px;overflow:hidden;position:relative">{screen_html}</div></div></div>')


def build_videos(codes):
    import subprocess
    from playwright.sync_api import sync_playwright
    head = f"<!DOCTYPE html><html><head><meta charset='utf-8'><base href='{HERE.as_uri()}/'>{FONTS}<style>{CSS}{R.QCSS} body{{margin:0}}</style></head><body><div id='root'></div></body></html>"
    shell = HERE / "_shell_p.html"; shell.write_text(head, encoding="utf-8")
    with sync_playwright() as p:
        b = p.chromium.launch(channel="msedge")
        pg = b.new_page(viewport={"width": 1280, "height": 720})
        pg.goto(shell.as_uri(), wait_until="networkidle"); pg.wait_for_timeout(600)
        for code in codes:
            dur = 14.0 if code in ("P6", "COMBO") else 9.0
            fd = HERE / "_pframes"; shutil.rmtree(fd, ignore_errors=True); fd.mkdir()
            last = None
            for f in range(int(dur * FPS)):
                h = vframe(code, f / FPS, dur)
                if h != last:
                    pg.evaluate("h => { document.getElementById('root').innerHTML = h; }", h)
                    pg.wait_for_timeout(15)
                    last = h
                pg.screenshot(path=str(fd / f"f{f:05d}.jpg"), type="jpeg", quality=86)
            name = "Kynex-Progress-Recommended.mp4" if code == "COMBO" else f"Kynex-Progress-{code}.mp4"
            out = OUT / name
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(FPS), "-i", str(fd / "f%05d.jpg"), "-c:v", "libx264", "-pix_fmt", "yuv420p",
                            "-crf", "25", "-preset", "slow", "-movflags", "+faststart", str(out)], check=True)
            print("wrote", out, round(out.stat().st_size / 1e6, 2), "MB")
        b.close()
    shutil.rmtree(HERE / "_pframes", ignore_errors=True); shell.unlink()


if __name__ == "__main__":
    if sys.argv[1] == "pdf":
        build_pdf()
    else:
        build_videos(sys.argv[2:] or ["P1", "P2", "P3", "P4", "P5", "P6", "COMBO"])
