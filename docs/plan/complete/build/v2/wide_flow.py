"""2 Dec final flow, PC and tablet: dashboard (no sparkle) -> questionnaire (direct customers, F3, chapter bar) -> permissions -> PIN -> tour."""
from wide_base import *  # noqa: F401,F403
from wide_app import today_w  # wide_app is partly loaded when this runs; today_w is already defined
import q_render as R
from q_data import Q, NQ, CHAPTERS, minutes_left
from onb_flow import QSHOW, dots, perm_card, os_dialog, NO_CAM_TITLE, NO_CAM_TEXT

G0 = "Onboarding"

wadd("WO9", G0, "f · Straight to the dashboard", "Signup ends on the dashboard, with no sparkle. Direct customers get this window to build their plan; centre patients skip it and go to permissions.",
     today_w(overlay=f"""<div class="wscrim"></div><div class="wmodal" style="width:500px"><div class="tile" style="width:56px;height:56px;border-radius:17px">{ic("list", 26)}</div>
<div class="h2" style="margin:16px 0 6px">Let's build your plan</div><div class="small muted">A few questions so your physio can plan exactly what you need. About 9 minutes; you can stop and come back.</div>
<div class="row" style="gap:12px;margin-top:22px"><div class="btn ghost" style="width:190px;color:#5B6B78">Remind me later</div><div class="btn" style="flex:1">Start</div></div></div>"""))


def whead(i):
    ch = Q[i][1]
    segs = ""
    for c in range(7):
        n = sum(1 for q in Q if q[1] == c)
        k = sum(1 for q in Q[:i] if q[1] == c)
        f = 1.0 if c < ch else (k / n if c == ch else 0)
        segs += (f'<div style="flex:1"><i style="display:block;height:6px;border-radius:6px;background:rgba(11,34,51,.10);position:relative;overflow:hidden"><b style="position:absolute;left:0;top:0;bottom:0;width:{f * 100:.0f}%;background:#FF8A1F;border-radius:6px"></b></i>'
                 f'<div class="tiny hide-tab" style="margin-top:7px;font-weight:{700 if c == ch else 500};color:{"#0B2233" if c <= ch else "#9AA6B0"}">{CHAPTERS[c]}</div></div>')
    return (f'<div style="position:absolute;left:0;right:0;top:0;padding:24px 48px 0"><div class="row between"><div class="row" style="gap:16px"><div class="tb-back">{ic("back", 22)}</div>{logo(False, True)}</div>'
            f'<div style="text-align:center"><div class="eyebrow" style="font-size:11px">Chapter {ch + 1} of 7</div><div class="h3">{CHAPTERS[ch]}</div></div>'
            f'<div class="row" style="gap:14px"><span class="row" style="gap:6px;padding:7px 14px;border-radius:18px;background:#fff;border:1px solid #E8E4DA;color:#B84A00;font-weight:600;font-size:13.5px">{ic("mic", 15)} Talk instead</span>'
            f'<span class="small muted" style="font-weight:600">Save and finish later</span></div></div>'
            f'<div class="row" style="gap:8px;margin-top:20px;align-items:flex-start">{segs}</div>'
            f'<div class="small muted" style="margin-top:10px;font-weight:600">Question {i + 1} of {NQ} · about {minutes_left(i)} min left</div></div>')


def wq(ids):
    i0, inner = R.f3_inner(ids, btn=False)
    return wfull(f'{whead(i0)}<div style="position:absolute;left:50%;transform:translateX(-50%);top:168px;bottom:34px;width:min(760px,90%);display:flex;flex-direction:column">'
                 f'{inner}<div style="flex:1"></div><div class="btn" style="width:240px;margin-left:auto">Next</div></div>', "light", "#F7F5EF")


wadd("WQ0", G0, "g · Questionnaire, how to answer", "Centred window: tap through (default), talk to Kynex, or get a call from the team.",
     wfull(f'<div style="position:absolute;top:30px;left:48px">{logo()}</div><div style="position:absolute;inset:0;display:grid;place-items:center"><style>.wq0 .sb{{visibility:hidden}} .wq0 .scr{{box-shadow:0 20px 60px -30px rgba(11,34,51,.35);border-radius:28px}}</style><div class="wq0" style="width:390px;height:780px;position:relative;overflow:hidden;border-radius:28px">{R.start_choice()}</div></div>', "light", "#F7F5EF"))
for k, (ids, t, note) in enumerate(QSHOW):
    if k in (0, 2, 3, 4, 6):
        wadd(f"WQ{k + 1}", G0, f"g · Questionnaire, {t}", note + " Chapter names run under the bar on PC (hidden on tablet); 'Question n of 64' underneath.", wq(ids))
wadd("WQ8", G0, "g · Questionnaire done", "Short and calm; then permissions.",
     wfull(f'''<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center">
<div style="position:relative">{ring(1, 170, 9, "", "", color="#FF7800", track="rgba(255,120,0,.15)")}<div style="position:absolute;inset:0;display:grid;place-items:center;color:#FF7800">{ic("check", 72, 2.4)}</div></div>
<div class="h1" style="font-size:46px;margin-top:34px">All your answers are in.</div><div class="muted" style="margin-top:12px;font-size:18px">Here's your starter plan. Our physio team reviews it and calls you before your trial ends.</div>
<div class="btn" style="width:280px;margin-top:28px">Continue</div></div>''', "light", "#F7F5EF"))

def wpop(k, pc_k, n_pc=3):
    # PC asks 3 (no contacts), tablet asks 4: show both step counters, one per device
    d = (f'<div class="hide-tab">{dots(pc_k, n_pc)}</div>' if pc_k is not None else "") + f'<div class="hide-pc">{dots(k, 4)}</div>'
    return f'<div class="wscrim"></div><div class="wmodal" style="width:440px;text-align:center">{perm_card(k, d)}</div>'


wadd("WPM1", G0, "h · Permission pop-up: camera", "Same small pop-ups as on the phone, one at a time, each saying why. PC asks three (camera, microphone, notifications; computers have no contact list), tablet asks four.", today_w(overlay=wpop(0, 0)))
browser_prompt = (f'<div class="hide-tab" style="position:absolute;left:250px;top:10px;z-index:70;width:360px;background:#fff;border-radius:14px;padding:18px 20px;box-shadow:0 18px 50px rgba(0,0,0,.28);color:#0B2233">'
                  f'<div class="small" style="font-weight:700">app.kynex.in wants to</div><div class="row" style="gap:10px;margin-top:12px">{ic("cam", 20)}<span class="small">Use your camera</span></div>'
                  f'<div class="row" style="gap:10px;justify-content:flex-end;margin-top:16px"><span class="chip" style="height:34px">Block</span><span class="chip on" style="height:34px">Allow</span></div></div>')
wadd("WPM2", G0, "h · The browser or tablet asks", "After Continue only. PC: the browser's own prompt under the address bar. Tablet: the system prompt, as on the phone.",
     today_w(overlay=browser_prompt + f'<div class="hide-pc">{os_dialog(380, 380, 260)}</div>'))
wadd("WPM3", G0, "h · Permission pop-up: notifications", "The last pop-up (PC 3 of 3, tablet 4 of 4); then the PIN. Microphone and contacts look the same.", today_w(overlay=wpop(3, 2)))
wadd("WPM4", G0, "h · A feature without permission", "No way round it. Without the camera a session can't start; the window says how to switch it on (PC: the camera icon in the address bar; tablet: Settings).",
     today_w(overlay=f'''<div class="wscrim"></div><div class="wmodal" style="width:520px;text-align:center"><div style="width:90px;height:90px;border-radius:28px;background:#FBE1E1;color:#C62828;display:grid;place-items:center;margin:0 auto">{ic("cam", 40)}</div>
<div class="h2" style="margin:18px 0 8px">{NO_CAM_TITLE}</div><div class="small muted">{NO_CAM_TEXT}</div>
<div class="small" style="margin-top:14px;font-weight:600"><span class="hide-tab">Click the camera icon in the address bar and choose Allow.</span><span class="hide-pc">Settings &gt; Apps &gt; Kynex &gt; Permissions &gt; Camera</span></div>
<div class="row" style="gap:12px;margin-top:20px"><div class="btn ghost" style="width:150px;color:#5B6B78">Close</div><div class="btn" style="flex:1">Try again</div></div></div>'''))
