QCSS = r""".lt { background: #fff !important; color: #0B2233; border-color: #ECE8DE !important; }
.lt .chip { background: #fff; border-color: #E2DDD1; color: #0B2233; } .lt .chip.on { border-color: #FF7800; background: #FFF1E3; color: #8A3700; }
.lt .muted { color: #5B6B78; } .lt .card { background: #fff; border-color: #ECE8DE; color: #0B2233; } .lt .seg { background: #ECE8DE; } .lt .seg span.on { background: #fff; color: #0B2233; }
.lt .field { background: #fff; border-color: #E2DDD1; } .lt .btn.sec { background: #fff; color: #0B2233; border-color: #E2DDD1; } .lt .tile { background: #FFF1E3; color: #B84A00; } .lt .tile.b { background: #E6F0F8; color: #003F63; }
.lt .tick { border-color: #C9C3B5; } .lt .glass { color: #F7F5EF; }
"""

"""Renders the direct-customer questionnaire in three formats (F2 cards, F3 groups, F5 mixed) and the progress options P1-P6.
Phone screens are 390 x 844 like the rest of the v2 mockups."""
from base import *  # noqa: F401,F403
from onb_parts import measure_card, pin_dots  # noqa: F401
from q_data import Q, NQ, CHAPTERS, GROUPS, CHAT_CHAPTERS, minutes_left
from screens_onb import goals

# ---------------- colour of the sky (P1) ----------------
STOPS = [(0.0, "#071520", "#0B1D2B", (255, 120, 0, .14)), (0.3, "#132A40", "#2B4560", (255, 140, 60, .34)),
         (0.5, "#C9C0BA", "#EBD9C6", (255, 170, 100, .55)), (0.75, "#F1E6DA", "#F8EEE2", (255, 190, 130, .45)), (1.0, "#FBF8F2", "#F6F1E8", (255, 200, 140, .25))]


def _hx(h):
    return tuple(int(h[k:k + 2], 16) for k in (1, 3, 5))


def _mix(a, b, t):
    return "#%02x%02x%02x" % tuple(round(x + (y - x) * t) for x, y in zip(_hx(a), _hx(b)))


SKY = False   # 2 Dec final: progress is the chapter bar (P5) only, on the light cream background


def sky(p):
    if not SKY:
        return "#F7F5EF"
    for k in range(len(STOPS) - 1):
        p0, t0, b0, g0 = STOPS[k]
        p1, t1, b1, g1 = STOPS[k + 1]
        if p <= p1:
            t = (p - p0) / (p1 - p0)
            g = tuple(round(x + (y - x) * t, 2) for x, y in zip(g0, g1))
            return (f"radial-gradient(110% 45% at 50% 108%, rgba({int(g[0])},{int(g[1])},{int(g[2])},{g[3]}), transparent 70%),"
                    f" linear-gradient(180deg,{_mix(t0, t1, t)},{_mix(b0, b1, t)})")
    return sky(1.0)


def is_dark(p):
    return SKY and p < 0.42


def sun_arc(p, dark):
    """P1: a small sun climbing an arc behind the header."""
    import math
    a = math.pi * (1 - p)
    x, y = 195 + 150 * math.cos(a), 150 - 70 * math.sin(a)
    col = "rgba(255,255,255,.18)" if dark else "rgba(11,34,51,.10)"
    return (f'<svg style="position:absolute;left:0;top:30px;z-index:0" width="390" height="170" viewBox="0 0 390 170">'
            f'<path d="M45 150 A150 70 0 0 1 345 150" fill="none" stroke="{col}" stroke-width="1.5" stroke-dasharray="3 5"/>'
            f'<circle cx="{x:.1f}" cy="{y:.1f}" r="26" fill="rgba(255,177,92,.25)"/><circle cx="{x:.1f}" cy="{y:.1f}" r="11" fill="#FFB25E"/></svg>')


# ---------------- header with progress (P1 + P5) and the voice/call button ----------------
def header(i, ch, dark, count=True):
    segs = ""
    for c in range(7):
        n = sum(1 for q in Q if q[1] == c)
        k = sum(1 for q in Q[:i] if q[1] == c)
        f = 1.0 if c < ch else (k / n if c == ch else 0)
        bg = "rgba(255,255,255,.16)" if dark else "rgba(11,34,51,.10)"
        segs += f'<i style="flex:1;height:5px;border-radius:5px;background:{bg};position:relative;overflow:hidden"><b style="position:absolute;left:0;top:0;bottom:0;width:{f * 100:.0f}%;background:#FF8A1F;border-radius:5px"></b></i>'
    mut = "#9FB0BE" if dark else "#5B6B78"
    cnt = (f'<div class="row between" style="margin-top:8px;font-size:12.5px;color:{mut};font-weight:600"><span>Question {i + 1} of {NQ} · about {minutes_left(i)} min left</span>'
           f'<span class="row" style="gap:5px;padding:4px 10px;border-radius:14px;background:{"rgba(255,255,255,.1)" if dark else "#fff"};border:1px solid {"rgba(255,255,255,.14)" if dark else "#E8E4DA"};color:{"#FFD2A6" if dark else "#B84A00"}">{ic("mic", 13)} Talk instead</span></div>') if count else ""
    return (f'<div style="position:relative;z-index:2"><div class="row between" style="height:50px"><div class="tb-back" style="width:40px;height:40px">{ic("back", 20)}</div>'
            f'<div style="text-align:center"><div class="eyebrow" style="font-size:11px">Chapter {ch + 1} of 7</div><div class="h3" style="font-size:15px">{CHAPTERS[ch]}</div></div>'
            f'<div class="tiny" style="width:40px;text-align:right;font-weight:600;color:{mut}">Save</div></div>'
            f'<div class="row" style="gap:5px;margin-top:4px">{segs}</div>{cnt}</div>')


def qframe(i, inner, p=None, count=True, sun=False):
    ch = Q[min(i, NQ - 1)][1]
    p = i / NQ if p is None else p
    dk = is_dark(p)
    return screen(f'{sun_arc(p, dk) if sun else ""}<div class="body full" style="z-index:2">{header(i, ch, dk, count)}<div style="height:14px"></div>{inner}</div>',
                  "dark" if dk else "light", bg=sky(p))


# ---------------- answer widgets ----------------
ICON_FOR = {"Desk": "briefcase", "Field work": "pin", "Driving": "car", "Manual work": "dumbbell", "Homemaker": "home", "Student": "book", "Retired": "sun",
            "Lower back": "user", "Right buttock": "user"}


def w_chips(opts, sel, multi=False, h=46, fs=14.5):
    return '<div class="chips">' + "".join(
        f'<span class="chip {"on" if k in sel else ""}" style="height:{h}px;font-size:{fs}px">{ic("check", 15, 2.6) + " " if (multi and k in sel) else ""}{o}</span>' for k, o in enumerate(opts)) + "</div>"


def w_list(opts, sel, multi=False):
    """single-choice options as full-width rows (easier for long labels)."""
    rows = ""
    for k, o in enumerate(opts):
        on = k in sel
        mark = (f'<div class="tick {"on" if on else ""}" style="{"" if multi else "border-radius:50%"}">{ic("check", 15, 3) if on else ""}</div>')
        rows += f'<div class="card row" style="padding:13px 16px;{"border:2px solid #FF7800;background:#FFF6EC" if on else ""}"><div style="flex:1;font-weight:600;font-size:15px;color:#0B2233">{o}</div>{mark}</div>'
    return f'<div class="stack s8">{rows}</div>'


def w_cards(opts, sel):
    return '<div class="g2">' + "".join(
        f'<div class="card" style="padding:14px;{"border:2px solid #FF7800;background:#FFF6EC" if k in sel else ""};color:#0B2233"><div class="tile" style="width:40px;height:40px;border-radius:12px">{ic(ICON_FOR.get(o, "check"), 20)}</div><div class="h3" style="font-size:15px;margin-top:8px">{o}</div></div>'
        for k, o in enumerate(opts)) + "</div>"


def w_scale(lo, hi, val, compact=False):
    cols = ["#0F7A4F", "#3B8A4A", "#5E9A45", "#86A83E", "#AEB13A", "#D2A936", "#E79530", "#EE7A2C", "#E45B2A", "#D23E28", "#C62828"]
    hgt = 38 if compact else 48
    cells = "".join(f'<div style="flex:1;height:{hgt}px;border-radius:11px;display:grid;place-items:center;font-weight:700;font-size:{13 if compact else 15}px;'
                    f'{"background:#003F63;color:#fff;box-shadow:0 0 0 3px rgba(0,63,99,.2)" if n == val else "background:#fff;color:#0B2233;border:1px solid #E2DDD1"};border-bottom:4px solid {cols[n]}">{n}</div>' for n in range(11))
    return (f'<div class="row" style="gap:4px">{cells}</div><div class="row between tiny" style="margin-top:7px;font-weight:600;opacity:.75"><span>{lo}</span><span>{hi}</span></div>')


def w_yesno(compact=False):
    if compact:
        return '<div class="row" style="gap:6px"><span class="chip on" style="height:36px;padding:0 14px">No</span><span class="chip" style="height:36px;padding:0 14px">Yes</span></div>'
    return '<div class="g2"><div class="btn sec" style="height:64px;font-size:18px">No</div><div class="btn sec" style="height:64px;font-size:18px">Yes</div></div>'


def w_func(val, compact=False):
    if compact:
        return '<div class="row" style="gap:4px">' + "".join(
            f'<span style="flex:1;height:34px;border-radius:10px;display:grid;place-items:center;font-size:12px;font-weight:700;{"background:#FF7800;color:#0B2233" if k == val else "background:#fff;border:1px solid #E2DDD1;color:#5B6B78"}">{k}</span>' for k in range(5)) + "</div>"
    dots = lambda k: "".join('<i style="width:7px;height:7px;border-radius:50%%;background:#FF7800;opacity:%.2f"></i>' % (.25 + .19 * j) for j in range(k + 1))
    return '<div class="stack s8">' + "".join(
        f'<div class="chip {"on" if k == val else ""}" style="justify-content:space-between;height:50px">{t}<span class="row" style="gap:3px">{dots(k)}</span></div>' for k, t in enumerate(["No difficulty", "A little hard", "Quite hard", "Very hard", "I can't do it"])) + "</div>"


def w_body():
    return (f'<div style="display:flex;justify-content:center;position:relative;height:330px">{body("lowback", 330)}'
            f'<div class="glass" style="position:absolute;right:0;top:120px;padding:8px 12px;font-size:12.5px;font-weight:600">Lower back</div></div>'
            f'<div class="seg" style="margin:6px 40px 10px"><span>Front</span><span class="on">Back</span><span>Side</span></div>')


def w_goal():
    return '<div class="g2">' + "".join(
        f'<div class="card" style="padding:12px;color:#0B2233;{"border:2px solid #FF7800;background:#FFF6EC" if k == 0 else ""}"><div class="tile" style="width:38px;height:38px;border-radius:12px">{ic(i, 19)}</div><div class="h3" style="font-size:14px;margin-top:8px;line-height:1.25">{t}</div></div>'
        for k, (i, t, d) in enumerate(goals)) + f'</div><div class="chip" style="margin-top:10px;justify-content:center">{ic("edit", 16)} Write my own goal</div>'


def w_text3(opts, vals):
    return '<div class="stack s8">' + "".join(
        f'<div class="field"><label>Activity {k + 1}</label><div class="v" style="font-size:15px">{o}<span class="pill o" style="margin-left:auto">{v}/10</span></div></div>' for k, (o, v) in enumerate(zip(opts, vals))) + "</div>"


def w_time():
    return (w_chips(["Morning", "Afternoon", "Evening"], [0]) + '<div class="field" style="margin-top:12px"><label>Reminder at</label><div class="v">7:00 am ' + ic("clock", 18, style="margin-left:auto") + '</div></div>')


def w_link(opts):
    return ('<div class="stack s8">'
            f'<div class="btn sec">{ic("run", 18)} Link Google Fit</div><div class="btn sec">{ic("heart", 18)} Link Apple Health</div>'
            '<div class="field"><label>Or type a rough number</label><div class="v ph2">For example, 4,000</div></div></div>')


def widget(q, compact=False):
    qid, ch, text, t, opts, sel, note = q
    if t == "chips":
        long_ = max((len(o) for o in opts), default=0) > 18
        return w_list(opts, sel) if (long_ and not compact) else w_chips(opts, sel, h=40 if compact else 46, fs=13.5 if compact else 14.5)
    if t == "multi":
        return w_chips(opts, sel, multi=True, h=40 if compact else 46, fs=13.5 if compact else 14.5)
    if t == "cards":
        return w_cards(opts, sel) if not compact else w_chips(opts, sel, h=40, fs=13.5)
    if t == "scale":
        return w_scale(opts[0], opts[1], sel, compact)
    if t == "yesno":
        return w_yesno(compact)
    if t == "func":
        return w_func(sel, compact)
    if t == "body":
        return w_body()
    if t == "height":
        return measure_card("Height", "ruler", "172", "cm", ["cm", "ft in"], 140, 200, 172, 10, 300)
    if t == "weight":
        return measure_card("Weight", "scale", "74", "kg", ["kg", "lb"], 40, 120, 74, 10, 300)
    if t == "goal":
        return w_goal()
    if t == "text3":
        return w_text3(opts, sel)
    if t == "time":
        return w_time()
    if t == "link":
        return w_link(opts)
    return ""


AUTO = {"chips", "cards", "yesno", "func"}   # single tap moves on


def orb_q(text, dark, size=21):
    return (f'<div class="row top" style="gap:10px"><div class="orb" style="width:30px;height:30px"></div>'
            f'<div class="h2" style="font-size:{size}px;flex:1;line-height:1.25">{text}</div></div>')


# ---------------- F2: one question per card ----------------
def f2_screen(i):
    q = Q[i]
    dk = is_dark(i / NQ)
    lead = '<div class="tiny" style="font-weight:700;opacity:.7;margin-bottom:6px">How hard is this for you right now?</div>' if q[3] == "func" else ""
    nxt = "" if q[3] in AUTO else '<div class="btn" style="margin-top:12px">Next</div>'
    hint = f'<div class="tiny" style="text-align:center;opacity:.6;margin-top:10px">Tap an answer to move on</div>' if q[3] in AUTO else ""
    inner = (f'<div class="card lt" style="padding:20px 18px">{lead}{orb_q(q[2], dk)}<div style="margin-top:16px">{widget(q)}</div></div>'
             f'<div style="flex:1"></div>{nxt}{hint}')
    return qframe(i, inner)


# ---------------- F3: small groups ----------------
def f3_screen(ids):
    i0, inner = f3_inner(ids)
    return qframe(i0, inner)


def f3_inner(ids, btn=True):
    idx = [next(k for k, q in enumerate(Q) if q[0] == x) for x in ids]
    i0 = idx[0]
    qs = [Q[k] for k in idx]
    one = len(qs) == 1
    blocks = ""
    for q in qs:
        if q[3] == "yesno" and not one:
            blocks += f'<div class="row between" style="gap:12px;padding:12px 0;border-bottom:1px solid #EFEBE2"><div style="font-size:14.5px;font-weight:600;flex:1">{q[2]}</div>{w_yesno(True)}</div>'
        elif q[3] == "func" and not one:
            blocks += f'<div style="padding:9px 0;border-bottom:1px solid #EFEBE2"><div style="font-size:14px;font-weight:600;margin-bottom:6px">{q[2]}</div>{w_func(q[5], True)}</div>'
        else:
            blocks += f'<div style="padding:10px 0"><div class="h3" style="font-size:{17 if one else 15.5}px;margin-bottom:10px;line-height:1.3">{q[2]}</div>{widget(q, compact=not one and q[3] not in ("height", "weight"))}</div>'
    legend = ('<div class="tiny muted" style="margin-bottom:4px">0 No difficulty · 1 A little · 2 Quite hard · 3 Very hard · 4 Can\'t do it</div>' if qs[0][3] == "func" and not one else "")
    intro = {"3": "A few quick safety questions. Most people answer No to all of them.", "4.1": "How hard are these for you right now?"}
    lead = intro.get(qs[0][0].split(".")[0] if qs[0][3] == "yesno" else qs[0][0], "")
    leadh = f'<div class="row" style="gap:10px;margin-bottom:8px"><div class="orb" style="width:26px;height:26px"></div><div class="small" style="font-weight:600">{lead}</div></div>' if lead else ""
    inner = (f'<div class="card lt" style="padding:14px 18px">{leadh}{legend}{blocks}</div>' + ('<div style="flex:1"></div><div class="btn" style="margin-top:12px">Next</div>' if btn else ""))
    return i0, inner


# ---------------- F5: chat for personal chapters, cards for quick facts ----------------
def answer_text(q):
    t, opts, sel = q[3], q[4], q[5]
    if t in ("chips", "multi", "cards"):
        return ", ".join(opts[k] for k in sel) if sel else ""
    if t == "scale":
        return f"{sel} out of 10"
    if t == "body":
        return "Lower back, right buttock"
    if t == "yesno":
        return "No"
    if t == "goal":
        return "Walk to the temple"
    if t == "text3":
        return "; ".join(opts)
    if t == "time":
        return "Mornings, 7:00 am"
    return ""


def f5_chat(i):
    q = Q[i]
    dk = is_dark(i / NQ)
    hist = ""
    prev = [k for k in range(max(0, i - 2), i) if Q[k][1] == q[1]]
    for k in prev:
        hist += f'<div class="row top" style="gap:10px"><div class="orb" style="width:26px;height:26px"></div><div class="bubble" style="font-size:14px">{Q[k][2]}</div></div>'
        a = answer_text(Q[k])
        if a:
            hist += f'<div class="bubble me" style="font-size:14px">{a}</div>'
    react = {"2.3": "Six weeks is a long time to put up with this. Let's work on it together.", "6.2": "Thank you. Many people avoid surgery with the right exercise.",
             "7.1": "Lovely. That's your Life Goal now."}.get(Q[i - 1][0] if i else "", "")
    if react:
        hist += f'<div class="row top" style="gap:10px"><div class="orb" style="width:26px;height:26px"></div><div class="bubble" style="font-size:14px;font-style:italic">{react}</div></div>'
    cur = f'<div class="row top" style="gap:10px"><div class="orb" style="width:30px;height:30px"></div><div class="bubble" style="font-size:15.5px;font-weight:600">{q[2]}</div></div>'
    big = q[3] in ("body", "goal")
    dock_bg = "background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12)" if dk else "background:rgba(255,255,255,.75);border:1px solid #ECE8DE"
    dock = f'<div style="border-radius:24px;padding:14px;{dock_bg}">{widget(q, compact=not big)}</div>'
    mic = (f'<div class="row" style="margin-top:10px"><div class="field" style="flex:1;padding:11px 16px;{"background:rgba(255,255,255,.06);border-color:rgba(255,255,255,.14)" if dk else ""}">'
           f'<div class="v" style="font-size:14px;color:#9FB0BE;font-weight:400">Type, tap or speak</div></div><div style="width:50px;height:50px;border-radius:50%;background:#FF8A1F;display:grid;place-items:center;color:#0B2233">{ic("mic", 22)}</div></div>')
    inner = f'<div class="stack s10" style="overflow:hidden">{"" if big else hist}{cur}</div><div style="flex:1"></div>{dock}{mic}'
    return qframe(i, inner)


def f5_screens():
    """list of (kind, payload) in order: chat screens one per question; card chapters use F2 cards, height+weight together."""
    out, skip = [], set()
    for i, q in enumerate(Q):
        if i in skip:
            continue
        if q[1] in CHAT_CHAPTERS:
            out.append(("chat", i))
        elif q[0] == "5.1":
            out.append(("group", ["5.1", "5.2"]))
            skip.add(i + 1)
        else:
            out.append(("card", i))
    return out


# ---------------- shared extra screens ----------------
def start_choice():
    opt = lambda icon, t, d, on: (f'<div class="card row lt" style="padding:16px;gap:14px;{"border:2px solid #FF7800;background:#FFF6EC" if on else ""}">'
                                  f'<div class="tile {"" if on else "b"}" style="width:50px;height:50px">{ic(icon, 24)}</div><div style="flex:1"><div class="h3">{t}</div><div class="small muted">{d}</div></div></div>')
    return screen(f'''<div class="body full">{"".join([])}<div class="row" style="gap:10px;margin-top:6px"><div class="orb"></div><div class="h3">Kynex</div></div>
<div class="h1" style="font-size:28px;margin:18px 0 8px">A few questions so your physio can plan for you</div><div class="muted">About 9 minutes. You can stop and come back any time.</div>
<div class="h3" style="margin:22px 0 10px">How would you like to answer?</div>
<div class="stack s10">{opt("hand", "Tap through the questions", "Fastest for most people", True)}{opt("mic", "Talk to Kynex", "Kynex reads each question aloud and you answer by speaking", False)}{opt("phone", "Get a call from our team", "A QI Spine team member asks the questions on a call", False)}</div>
<div style="flex:1"></div><div class="btn">Start</div><div class="tiny muted" style="text-align:center;margin-top:10px">You can switch any time with the Talk instead button</div></div>''', "dark" if SKY else "light",
                  bg=sky(0.0))


def talk_sheet(i):
    base = f2_screen(i)
    sheet = (f'<div class="scrim"></div><div class="sheet lt"><div class="grab"></div><div class="h2" style="margin-bottom:6px">Prefer to talk?</div><div class="small muted" style="margin-bottom:16px">Your answers so far are saved.</div>'
             f'<div class="stack s10"><div class="card row" style="padding:16px;gap:14px"><div class="tile" style="width:48px;height:48px">{ic("mic", 22)}</div><div style="flex:1"><div class="h3">Answer by voice</div><div class="small muted">Kynex reads each question; you speak</div></div>{ic("chev", 18)}</div>'
             f'<div class="card row" style="padding:16px;gap:14px"><div class="tile b" style="width:48px;height:48px">{ic("phone", 22)}</div><div style="flex:1"><div class="h3">Get a call from our team</div><div class="small muted">Usually within 30 minutes, 8 am to 8 pm</div></div>{ic("chev", 18)}</div></div>'
             f'<div class="btn ghost" style="margin-top:8px">Keep tapping</div></div>')
    return base.replace("</div></div>", "</div></div>" + sheet, 1) if False else base[:-6] + sheet + "</div>"


def voice_mode(i):
    q = Q[i]
    bars = "".join(f'<i style="width:5px;border-radius:3px;background:#FF8A1F;height:{h}px;display:block"></i>' for h in [10, 22, 34, 18, 44, 28, 52, 30, 20, 40, 24, 12, 30, 46, 22, 14])
    inner = (f'<div style="text-align:center;margin-top:20px"><div class="orb" style="width:96px;height:96px;margin:0 auto;box-shadow:0 0 0 14px rgba(255,120,0,.12),0 0 60px rgba(255,120,0,.55)"></div>'
             f'<div class="tiny" style="margin-top:22px;font-weight:700;letter-spacing:.12em;color:#FFB15C">KYNEX IS ASKING</div><div class="h2" style="margin-top:8px">{q[2]}</div></div>'
             f'<div style="flex:1"></div><div class="glass" style="padding:16px"><div class="tiny" style="color:#B7C8D6;font-weight:700">YOU SAID</div><div class="h3" style="margin-top:4px">"About six weeks now"</div>'
             f'<div class="row" style="gap:8px;margin-top:10px"><span class="pill o">6 weeks to 3 months</span><span class="tiny" style="color:#B7C8D6">Tap to change</span></div></div>'
             f'<div class="row" style="justify-content:center;gap:4px;align-items:center;height:60px;margin-top:12px">{bars}</div>'
             f'<div class="row" style="gap:14px;justify-content:center;margin-top:8px"><div class="glass" style="width:58px;height:58px;border-radius:50%;display:grid;place-items:center">{ic("hand", 22)}</div>'
             f'<div style="width:72px;height:72px;border-radius:50%;background:#FF8A1F;display:grid;place-items:center;color:#0B2233">{ic("mic", 30)}</div>'
             f'<div class="glass" style="width:58px;height:58px;border-radius:50%;display:grid;place-items:center">{ic("pause", 22)}</div></div>')
    return qframe(i, inner, p=0.1)


def call_booked():
    return screen(f'''<div class="body full" style="text-align:center;align-items:center;justify-content:center">{person(110, 3, "#FF7800")}
<div class="h1" style="font-size:28px;margin-top:20px">Our team will call you</div><div class="muted" style="margin-top:8px">Usually within 30 minutes, between 8 am and 8 pm.<br>The call takes about 10 minutes.</div>
<div class="card" style="margin-top:22px;padding:14px 18px;text-align:left;width:100%"><div class="row between"><div><div class="tiny muted" style="font-weight:600">We'll call</div><div class="h3">+91 98200 41173</div></div><span class="small" style="font-weight:600;color:#B84A00">Change</span></div></div>
<div class="tiny muted" style="margin-top:14px">Your answers so far are kept. You can also go back to tapping.</div>
<div style="flex:1"></div><div class="btn" style="width:100%">Done</div><div class="btn ghost">Go back to the questions</div></div>''', "light", bg=sky(0.6))


def sparkles_small(seed):
    import random
    r = random.Random(seed)
    s = ""
    for _ in range(26):
        x, y, z = r.uniform(10, 370), r.uniform(80, 560), r.uniform(7, 18)
        s += f'<svg style="position:absolute;left:{x:.0f}px;top:{y:.0f}px;opacity:{r.uniform(.5, 1):.2f}" width="{z:.0f}" height="{z:.0f}" viewBox="0 0 24 24"><path d="M12 0l2.6 9.4L24 12l-9.4 2.6L12 24l-2.6-9.4L0 12l9.4-2.6z" fill="{r.choice(["#FF7800", "#FFB15C", "#FFD9A8"])}"/></svg>'
    return s


CHEERS = ["Nice start", "Great, that's the hardest part done", "Safety check done", "Halfway there", "Almost there", "Last chapter"]


def chapter_done(c):
    """P6: short celebration after chapter c (0-based)."""
    i = sum(1 for q in Q if q[1] <= c)
    p = i / NQ
    dk = is_dark(p)
    inner = (f'<div style="position:absolute;inset:0;pointer-events:none">{sparkles_small(c)}</div>'
             f'<div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;position:relative">'
             f'<div style="position:relative">{ring((c + 1) / 7, 140, 9, str(c + 1) + "/7", "", color="#FF8A1F", track="rgba(255,138,31,.18)", fs=30, ink="#FFFFFF" if dk else "#0B2233")}</div>'
             f'<div class="eyebrow" style="margin-top:22px;color:{"#FFB15C" if dk else "#B84A00"}">{CHAPTERS[c]} done</div><div class="h1" style="margin-top:6px">{CHEERS[c]}</div>'
             f'<div class="muted" style="margin-top:8px">Next: {CHAPTERS[c + 1]} · about {minutes_left(i)} min left</div></div>'
             f'<div class="btn">Continue</div>')
    return qframe(min(i, NQ - 1), inner, p=p, count=False)


def finish():
    return screen(f'''<div class="body full" style="align-items:center;justify-content:center;text-align:center">
<div style="position:relative">{ring(1, 150, 8, "", "", color="#FF7800", track="rgba(255,120,0,.15)")}<div style="position:absolute;inset:0;display:grid;place-items:center;color:#FF7800">{ic("check", 64, 2.4)}</div></div>
<div class="h1" style="margin-top:30px">All your answers<br>are in.</div><div class="muted" style="margin-top:10px;font-size:16px">Here's your starter plan. Our physio team<br>reviews it and calls you before your trial ends.</div></div>''', "light", bg=sky(1.0))
