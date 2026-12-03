"""Renders the mockup videos frame by frame (deterministic) and encodes with ffmpeg.
  python video_v2.py lifegoal   -> Kynex-LifeGoal-a-Painting.mp4, Kynex-LifeGoal-b-Mist.mp4
  python video_v2.py onboarding -> Kynex-Onboarding-Walkthrough.mp4"""
import pathlib, sys, subprocess, shutil, math
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from base import CSS, FONTS, ic, body
from scene import scene

HERE = pathlib.Path(__file__).parent
OUT = HERE.parent.parent
FPS = 25


def ease(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


def encode(frames_dir, out):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(FPS), "-i", str(frames_dir / "f%05d.jpg"),
                    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "24", "-preset", "slow", "-movflags", "+faststart", str(out)], check=True)
    print("wrote", out, round(out.stat().st_size / 1e6, 1), "MB")


# ---------------- Life Goal ----------------
STAGE_NAMES = {"paint": ["A pencil sketch", "Colour is coming in", "The temple appears", "The path is clear", "You made it"],
               "mist": ["Hidden in the mist", "The mist is lifting", "The temple appears", "Almost clear", "You made it"]}
MILESTONES = ["First week done", "Pain below 5", "Form Mastery 80+", "Walk 15 minutes without pain", "Walk to the temple"]


def lg_timeline(t):
    """returns (p, stage_index) : hold 1.2s at stage1, then 4 transitions of 1.8s + 0.9s hold, then 2.5s end hold."""
    if t < 1.2:
        return 0.2, 0
    t -= 1.2
    for k in range(4):
        if t < 1.8:
            return 0.2 * (k + 1) + 0.2 * ease(t / 1.8), k + (1 if t > 0.9 else 0)
        t -= 1.8
        if t < 0.9:
            return 0.2 * (k + 2), k + 1
        t -= 0.9
    return 1.0, 4


def lg_frame(mode, t):
    p, si = lg_timeline(t)
    title = "(a) Painting" if mode == "paint" else "(b) Mist clearing"
    ms = "".join(f'<div style="display:flex;align-items:center;gap:14px;font-size:24px;font-weight:{700 if k == si else 500};color:{"#0B2233" if k <= si else "#9AA6AF"}">'
                 f'<div style="width:30px;height:30px;border-radius:50%;display:grid;place-items:center;{"background:#FF7800;color:#0B2233" if k < si or (k == si and k == 4 and p >= 1) else "border:2.5px solid #C9C3B5"}">{ic("check", 17, 3) if k < si or (k == si and p >= 1) else ""}</div>{m}</div>'
                 for k, m in enumerate(MILESTONES))
    glow = f'<div style="position:absolute;inset:0;background:radial-gradient(60% 50% at 70% 40%,rgba(255,190,120,{0.5*max(0,(p-0.95)/0.05):.2f}),transparent 70%)"></div>' if p > 0.95 else ""
    return f'''<div style="width:1080px;height:1080px;position:relative;font-family:Inter;background:radial-gradient(90% 50% at 100% 0%,#FFF0DE,transparent 60%),linear-gradient(180deg,#FBFAF6,#F1EDE3);padding:64px 70px">
<div style="font-size:20px;font-weight:700;letter-spacing:.16em;color:#B84A00">KYNEX LIFE GOAL · OPTION {title.upper()}</div>
<div style="font-size:52px;font-weight:700;letter-spacing:-.035em;color:#0B2233;margin-top:6px">Walk to the temple</div>
<div style="margin-top:30px;border-radius:30px;overflow:hidden;box-shadow:0 30px 60px -28px rgba(11,34,51,.55);position:relative">{scene(p, mode, u="v", w=940, h=520)}{glow}</div>
<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-top:34px">
<div><div style="font-size:22px;font-weight:700;letter-spacing:.1em;color:#B84A00">STAGE {si+1} OF 5</div><div style="font-size:38px;font-weight:700;letter-spacing:-.03em;color:#0B2233;margin-top:4px">{STAGE_NAMES[mode][si]}</div></div>
<div style="display:flex;flex-direction:column;gap:12px">{ms}</div></div></div>'''


# ---------------- Onboarding walkthrough ----------------
def onboarding_steps():
    import screens_onb  # noqa
    from screens_common import S
    seq = [s for s in S if s[1] == "Onboarding"]
    order = ["O1", "O2", "O3", "O4", "O5", "O6", "O7", "O8", "Q1", "Q2", "Q3", "Q4", "Q5", "Q6", "O10", "SPARKLE", "O12", "O13", "O14", "O15", "O16", "O17", "O18"]
    by = {s[0]: s for s in seq}
    return [by.get(o, (o, "", "g · Finish, the sparkle", "A sparkle sweep crosses the screen and opens the dashboard in the light theme.", None)) for o in order]


def sparkle_layer(t):
    """t 0..1 progress of the sparkle sweep. deterministic particles."""
    import random
    rnd = random.Random(11)
    out = ""
    x0 = -200 + 900 * ease(t)
    for k in range(70):
        y = rnd.uniform(40, 820)
        dx = rnd.uniform(-160, 40)
        x = x0 + dx + math.sin(y * 0.02 + k) * 20
        s = rnd.uniform(6, 22) * (0.4 + 0.6 * math.sin(math.pi * min(1, max(0, t * 1.3 - rnd.uniform(0, .3)))))
        c = rnd.choice(["#FF7800", "#FFB15C", "#FFD9A8", "#ffffff"])
        if s <= 0.5:
            continue
        out += f'<svg style="position:absolute;left:{x:.0f}px;top:{y:.0f}px" width="{s:.0f}" height="{s:.0f}" viewBox="0 0 24 24"><path d="M12 0l2.6 9.4L24 12l-9.4 2.6L12 24l-2.6-9.4L0 12l9.4-2.6z" fill="{c}"/></svg>'
    band = f'<div style="position:absolute;inset:0;background:linear-gradient(115deg,transparent {x0/4:.0f}%,rgba(255,244,230,{0.9*math.sin(math.pi*t):.2f}) {x0/4+18:.0f}%,transparent {x0/4+40:.0f}%)"></div>'
    return f'<div style="position:absolute;inset:0;z-index:50;overflow:hidden">{band}{out}</div>'


def ob_frame(steps, t, HOLD, TR):
    from screens_common import today
    seg = HOLD + TR
    i = min(int(t // seg), len(steps) - 1)
    lt = t - i * seg
    cur = steps[i]
    nxt = steps[i + 1] if i + 1 < len(steps) else None
    k = ease((lt - HOLD) / TR) if (lt > HOLD and nxt) else 0.0

    def scr(st, extra_t=0.0):
        if st[0] == "SPARKLE":
            return today() + sparkle_layer(extra_t)
        return st[4]
    if cur[0] == "SPARKLE":
        a = scr(cur, min(1, lt / HOLD))
    else:
        a = scr(cur)
    screens = f'<div style="position:absolute;inset:0;transform:translateX({-390*k:.1f}px)">{a}</div>'
    if nxt and k > 0:
        b = scr(nxt, 0.0)
        screens += f'<div style="position:absolute;inset:0;transform:translateX({390*(1-k):.1f}px)">{b}</div>'
    shown = nxt if k > 0.5 else cur
    idx = steps.index(shown) + 1
    letter = shown[2].split("·")[0].strip() if "·" in shown[2] else ""
    name = shown[2].split("·", 1)[1].strip() if "·" in shown[2] else shown[2]
    capop = 1 - abs(k - 0.5) * 2 if 0 < k < 1 else 1
    capop = 1 - (1 - abs(k - 0.5) * 2) if 0 < k < 1 else 1
    flow = ["Welcome", "Mobile and OTP", "Consent", "Profile", "Language", "Questionnaire", "Finish", "Tutorial", "Guided tour"]
    lmap = {"a": 0, "b": 1, "e": 2, "c": 3, "d": 4, "f": 5, "g": 6, "h": 7, "i": 8}
    cur_l = lmap.get(letter, 0)
    flowhtml = "".join(f'<div style="display:flex;align-items:center;gap:12px;font-size:19px;font-weight:{700 if j == cur_l else 500};color:{"#FFB15C" if j == cur_l else ("#C9D7E2" if j < cur_l else "#5E7387")}"><span style="width:10px;height:10px;border-radius:50%;background:{"#FF8A1F" if j <= cur_l else "#2A4559"}"></span>{f}</div>' for j, f in enumerate(flow))
    return f'''<div style="width:1920px;height:1080px;position:relative;font-family:Inter;background:radial-gradient(60% 80% at 80% 10%,rgba(255,138,31,.22),transparent 60%),linear-gradient(150deg,#0C1E2C,#081620);color:#F7F5EF;overflow:hidden">
<div style="position:absolute;left:110px;top:90px;width:520px"><div style="display:flex;align-items:center;gap:12px"><div style="width:46px;height:46px;border-radius:13px;background:linear-gradient(135deg,#FFB15C,#FF7800);display:grid;place-items:center;font-weight:800;color:#0B2233;font-size:23px">K</div><div><div style="font-weight:800;font-size:24px">Kynex</div><div style="font-size:13px;color:#A9B7C3;font-weight:600">by QI Spine</div></div></div>
<div style="font-size:17px;font-weight:700;letter-spacing:.16em;color:#FFB15C;margin-top:70px">NEW ONBOARDING · WALKTHROUGH</div>
<div style="margin-top:28px;display:flex;flex-direction:column;gap:14px">{flowhtml}</div></div>
<div style="position:absolute;left:760px;top:58px;width:412px;height:880px;border-radius:58px;background:#05090c;padding:11px;box-shadow:0 40px 90px rgba(0,0,0,.6),0 0 0 1.5px rgba(255,255,255,.08)">
<div style="position:relative;width:390px;height:844px;border-radius:48px;overflow:hidden;background:#F7F5EF">{screens}</div></div>
<div style="position:absolute;left:1290px;top:300px;width:520px;opacity:{capop:.2f}"><div style="font-size:18px;font-weight:700;letter-spacing:.14em;color:#FFB15C">STEP {letter.upper()} · SCREEN {idx} OF {len(steps)}</div>
<div style="font-size:46px;font-weight:700;letter-spacing:-.03em;line-height:1.1;margin-top:14px">{name}</div>
<div style="font-size:22px;color:#C9D7E2;line-height:1.5;margin-top:18px">{shown[3]}</div></div>
<div style="position:absolute;left:110px;bottom:70px;font-size:15px;color:#5E7387">Mockup walkthrough · 2 Dec 2026 · motion and timing are indicative</div></div>'''


def render(kind):
    from playwright.sync_api import sync_playwright
    jobs = []
    if kind == "lifegoal":
        dur = 1.2 + 4 * 2.7 + 2.5
        for mode, name in [("paint", "Kynex-LifeGoal-a-Painting.mp4"), ("mist", "Kynex-LifeGoal-b-Mist.mp4")]:
            jobs.append((name, (1080, 1080), int(dur * FPS), lambda t, m=mode: lg_frame(m, t)))
    else:
        steps = onboarding_steps()
        HOLD, TR = 2.6, 0.55
        dur = len(steps) * (HOLD + TR) - TR + 1.0
        jobs.append(("Kynex-Onboarding-Walkthrough.mp4", (1920, 1080), int(dur * FPS), lambda t: ob_frame(steps, t, HOLD, TR)))
    head = f"<!DOCTYPE html><html><head><meta charset='utf-8'><base href='{HERE.as_uri()}/'>{FONTS}<style>{CSS} body{{margin:0}} *{{box-sizing:border-box}}</style></head><body>"
    with sync_playwright() as p:
        b = p.chromium.launch(channel="msedge")
        for name, (w, h), n, fn in jobs:
            fd = HERE / "_frames"
            shutil.rmtree(fd, ignore_errors=True)
            fd.mkdir()
            pg = b.new_page(viewport={"width": w, "height": h})
            shell = HERE / "_shell.html"
            shell.write_text(head + "<div id='root'></div></body></html>", encoding="utf-8")
            pg.goto(shell.as_uri(), wait_until="networkidle")
            pg.wait_for_timeout(500)
            last = None
            for f in range(n):
                html = fn(f / FPS)
                if html != last:
                    pg.evaluate("h => { document.getElementById('root').innerHTML = h; }", html)
                    pg.evaluate("() => Promise.all([...document.images].map(i => i.complete ? 1 : new Promise(r => { i.onload = r; i.onerror = r; })))")
                    last = html
                pg.screenshot(path=str(fd / f"f{f:05d}.jpg"), type="jpeg", quality=90)
                if f % 200 == 0:
                    print(name, f, "/", n, flush=True)
            pg.close()
            encode(fd, OUT / name)
            shutil.rmtree(fd, ignore_errors=True)
        b.close()


if __name__ == "__main__":
    render(sys.argv[1] if len(sys.argv) > 1 else "lifegoal")
