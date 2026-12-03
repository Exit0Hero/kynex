"""Kynex PC and tablet layouts (wide). Same design system as the mobile v2 (base.py): Inter, no emojis, 3D body renders.
Each wide screen is plain HTML sized to its container, so the same screen renders at PC (1440x900) and
tablet landscape (1180x820, side menu collapses to an icon rail) and tablet portrait (820x1180)."""
from base import *  # noqa: F401,F403
from scene import scene  # noqa: F401

W = []  # (id, group, title, note, html, kind)  kind: "app" (patient/clinic) or "full"


def wadd(id_, group, title, note, html="", kind="app"):
    W.append((id_, group, title, note, html, kind))


PTABS = [("Today", "home"), ("Progress", "chart"), ("Care", "care"), ("Kin", "kin"), ("Learn", "book")]
CTABS_W = [("Attention", "alert"), ("Patients", "users"), ("Chats", "chat"), ("Schedule", "cal"), ("Reports", "doc")]


def logo(dark=False, small=False):
    s = 34 if small else 40
    return (f'<div class="row" style="gap:10px"><div style="width:{s}px;height:{s}px;border-radius:11px;background:linear-gradient(135deg,#FFB15C,#FF7800);'
            f'display:grid;place-items:center;font-weight:800;color:#0B2233;font-size:{s//2}px;flex:none">K</div>'
            f'<div class="lbl"><div style="font-weight:800;font-size:19px;letter-spacing:-.03em;line-height:1.1">Kynex</div>'
            f'<div class="tiny" style="font-weight:600;color:{"#9FB0BE" if dark else "#6B7A86"}">by QI Spine</div></div></div>')


def side(active, clinic=False, dark=False, spot=None):
    tabs = CTABS_W if clinic else PTABS
    items = ""
    for t, i in tabs:
        cls = ("on " if t == active else "") + ("spot" if t == spot else "")
        badge = '<span class="sbadge lbl">4</span>' if clinic and t == "Attention" else ""
        badge = '<span class="sbadge lbl">2</span>' if clinic and t == "Chats" else badge
        items += f'<a class="{cls}">{ic(i, 22)}<span class="lbl">{t}</span>{badge}</a>'
    extra = ""
    if clinic:
        extra = (f'<div class="duty lbl"><i></i><div><b>On duty</b><div class="tiny muted">Pain alerts until 8 pm</div></div></div>')
    else:
        extra = (f'<div class="help lbl"><div class="tile" style="width:38px;height:38px;border-radius:12px;background:#FBE1E1;color:#C62828">{ic("alert", 18)}</div>'
                 f'<div><b>Urgent help</b><div class="tiny muted">Severe pain or new symptom</div></div></div>')
    return (f'<aside class="side {"dk" if dark else ""}"><div class="sbrand">{logo(dark, small=True)}</div><nav>{items}</nav>'
            f'<div style="flex:1"></div>{extra}<a>{ic("gear", 22)}<span class="lbl">Account</span></a></aside>')


def wtop(title, sub=None, back=False, right="default", dark=False, avatar_i=0, search="Search"):
    left = f'<div class="tb-back">{ic("back", 22)}</div>' if back else ""
    if right == "default":
        right = (f'<div class="tb-r"><div class="wsearch">{ic("search", 18)}<span>{search}</span></div>'
                 f'<div class="iconbtn">{ic("bell", 20)}<i class="badge-dot"></i></div><div class="acct">{person(40, avatar_i)}</div></div>')
    t = f'<div class="tb-t">{f"<small>{sub}</small>" if sub else ""}<b>{title}</b></div>' if title else ""
    return f'<div class="wtb">{left}{t}<div style="flex:1"></div>{right or ""}</div>'


def wapp(active, inner, clinic=False, dark=False, spot=None, overlay=""):
    th = "dark" if dark else "light"
    return f'<div class="scr ws {th}">{side(active, clinic, dark, spot)}<main class="main">{inner}</main>{overlay}</div>'


def wfull(inner, theme="light", bg=None):
    style = f"background:{bg};" if bg else ""
    return f'<div class="scr ws {theme}" style="{style}">{inner}</div>'


def card(inner, style="", cls=""):
    return f'<div class="card {cls}" style="{style}">{inner}</div>'


def toggle(on=True):
    return (f'<div style="width:48px;height:28px;border-radius:14px;background:{"#FF7800" if on else "#DCD7CB"};position:relative;flex:none">'
            f'<i style="position:absolute;top:3px;{"right:3px" if on else "left:3px"};width:22px;height:22px;border-radius:50%;background:#fff"></i></div>')


# ---------- frames for the PDF ----------
SIZES = {"pc": (1440, 900), "tab": (1180, 820), "port": (820, 1180)}


def frame(kind, html, scale):
    w, h = SIZES[kind]
    cls = {"pc": "", "tab": "tab", "port": "tab port"}[kind]
    inner = f'<div class="fscreen {cls}" style="width:{w}px;height:{h}px;transform:scale({scale});">{html}</div>'
    if kind == "pc":
        bar = ('<div class="bbar"><i></i><i></i><i></i><div class="url">' + ic("lock", 11) + 'app.kynex.in</div></div>')
        return f'<div class="bframe" style="width:{w*scale:.0f}px">{bar}<div style="width:{w*scale:.0f}px;height:{h*scale:.0f}px;overflow:hidden;position:relative">{inner}</div></div>'
    pad = 14
    return (f'<div class="tframe" style="width:{w*scale+2*pad:.0f}px;padding:{pad}px"><div style="width:{w*scale:.0f}px;height:{h*scale:.0f}px;overflow:hidden;position:relative;border-radius:14px">{inner}</div></div>')


WCSS = r"""
.fscreen { position: absolute; left: 0; top: 0; transform-origin: 0 0; overflow: hidden; }
.bframe { background: #fff; border-radius: 14px; overflow: hidden; box-shadow: 0 18px 40px -14px rgba(11,34,51,.35); border: 1px solid #D9D4C7; flex: none; }
.bbar { height: 30px; background: #ECE9E1; display: flex; align-items: center; gap: 7px; padding: 0 12px; border-bottom: 1px solid #DDD8CC; }
.bbar i { width: 10px; height: 10px; border-radius: 50%; background: #D3CEC2; }
.bbar .url { margin-left: 18px; flex: 1; max-width: 340px; height: 20px; border-radius: 10px; background: #fff; display: flex; align-items: center; gap: 6px; padding: 0 10px; font-size: 10.5px; color: #5B6B78; }
.tframe { background: #101417; border-radius: 30px; box-shadow: 0 18px 40px -14px rgba(11,34,51,.4); flex: none; }

/* wide screen */
.ws { font-size: 15px; }
.side { position: absolute; left: 0; top: 0; bottom: 0; width: 248px; padding: 22px 16px 18px; display: flex; flex-direction: column; gap: 4px;
  background: rgba(255,255,255,.72); border-right: 1px solid #ECE8DE; z-index: 5; }
.side.dk { background: rgba(12,30,44,.9); border-right-color: rgba(255,255,255,.07); }
.side .sbrand { padding: 0 8px 22px; }
.side nav { display: flex; flex-direction: column; gap: 4px; }
.side a { display: flex; align-items: center; gap: 13px; height: 50px; padding: 0 14px; border-radius: 15px; font-weight: 600; font-size: 15.5px; color: #5B6B78; position: relative; }
.side a.on { background: #FFE6CC; color: #8A3700; }
.side.dk a { color: #A9B7C3; } .side.dk a.on { background: rgba(255,138,31,.18); color: #FFD2A6; }
.side a.spot { z-index: 30; }
.sbadge { margin-left: auto; background: #C62828; color: #fff; font-size: 11.5px; font-weight: 700; border-radius: 10px; padding: 1px 8px; }
.side .help, .side .duty { display: flex; gap: 10px; align-items: center; padding: 12px; border-radius: 16px; background: #fff; border: 1px solid #F3C7C7; font-size: 13.5px; margin-bottom: 8px; }
.side .duty { border-color: #CFE7DA; } .side .duty i { width: 10px; height: 10px; border-radius: 50%; background: #0F7A4F; box-shadow: 0 0 0 4px rgba(15,122,79,.15); flex: none; margin: 0 4px; }
.side.dk .help { background: #13293A; border-color: rgba(255,255,255,.08); }
.main { position: absolute; left: 248px; right: 0; top: 0; bottom: 0; padding: 22px 36px 28px; overflow: hidden; display: flex; flex-direction: column; }
.wtb { display: flex; align-items: center; gap: 14px; min-height: 58px; margin-bottom: 18px; }
.wtb .tb-t b { font-size: 27px; }
.wsearch { white-space: nowrap; overflow: hidden; height: 44px; width: 260px; border-radius: 22px; background: #fff; border: 1px solid #E8E4DA; display: flex; align-items: center; gap: 10px; padding: 0 16px; color: #8D98A1; font-size: 14.5px; }
.dark .wsearch { background: rgba(255,255,255,.06); border-color: rgba(255,255,255,.1); }
.wg { display: grid; gap: 20px; }
.split { position: absolute; inset: 0; display: grid; grid-template-columns: 46% 1fr; }
.split .art { position: relative; overflow: hidden; }
.split .form { display: flex; flex-direction: column; justify-content: center; padding: 40px 0; }
.split .form > .inner { width: 440px; margin: 0 auto; display: flex; flex-direction: column; }
.wmodal { position: absolute; z-index: 40; left: 50%; top: 50%; transform: translate(-50%,-50%); background: #fff; border-radius: 28px; padding: 28px; box-shadow: 0 30px 80px rgba(0,0,0,.35); color: #0B2233; }
.wmodal .muted { color: #5B6B78; } .wmodal .btn.sec { background: #fff; color: #0B2233; border-color: #E2DDD1; } .wmodal .card { background: #fff; border-color: #ECE8DE; }
.wscrim { position: absolute; inset: 0; z-index: 35; background: rgba(8,22,32,.5); }
.th { font-size: 12px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: #6B7A86; }
table.wt { width: 100%; border-collapse: collapse; font-size: 14.5px; }
table.wt th { text-align: left; padding: 12px 14px; font-size: 12px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: #6B7A86; border-bottom: 1px solid #ECE8DE; }
table.wt td { padding: 12px 14px; border-bottom: 1px solid #F1EDE4; vertical-align: middle; }
table.wt tr:last-child td { border-bottom: none; }
.tip.noarrow:after { display: none; }
.kbd { display: inline-block; padding: 1px 7px; border-radius: 6px; border: 1px solid #D9D4C7; font-size: 11.5px; font-weight: 600; color: #5B6B78; background: #fff; }

/* tablet: side menu becomes an icon rail */
.tab .side { width: 84px; padding: 20px 12px; align-items: center; }
.tab .side .lbl, .tab .side .help, .tab .side .duty { display: none; }
.tab .side .sbrand { padding: 0 0 20px; }
.tab .side a { width: 58px; height: 52px; padding: 0; justify-content: center; }
.tab .main { left: 84px; padding: 18px 24px 22px; }
.tab .wsearch { width: 46px; padding: 0; justify-content: center; } .tab .wsearch span { display: none; }
.tab .split .form > .inner { width: 400px; }
.tab .hide-tab { display: none !important; }
.hide-pc { display: none; } .tab .hide-pc { display: block; margin-top: 8px; }
/* tablet portrait: columns stack */
.port .cols { grid-template-columns: 1fr !important; }
.port .split { grid-template-columns: 1fr; grid-template-rows: 34% 1fr; }
.port .hide-port { display: none !important; }

/* pages */
.wrow { display: flex; gap: 10mm; align-items: flex-start; justify-content: center; }
.wcap .id { font-size: 8pt; font-weight: 700; letter-spacing: .1em; color: #C2410C; }
.wcap h3 { font-size: 13pt; font-weight: 700; color: #0B2233; letter-spacing: -.01em; margin-top: 1mm; }
.wcap p { font-size: 9.2pt; color: #4a5863; line-height: 1.45; margin-top: 1.5mm; }
.flab { font-size: 8pt; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: #6B7A86; margin-bottom: 2.5mm; }
"""
