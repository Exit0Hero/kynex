from wide_base import *  # noqa: F401,F403

G = "Clinic platform (physio, PC and tablet)"
PTS = [("Priya Sharma", "58 · Lower back · week 5", "Pain alert · 0:38 ago", "r", 0, "Alert"), ("Rahul Mehta", "41 · Lower back · new", "Questionnaire ready to review", "o", 2, "Review"),
       ("Imran Khan", "36 · Neck · week 2", "Missed 3 sessions", "", 3, "Nudge"), ("Lata Iyer", "63 · Knee · week 6", "Form dropped to 61 on Bridge", "", 4, "Look")]


def ctop(title, sub=None, back=False):
    return wtop(title, sub, back=back, avatar_i=1, search="Search patients")


def queue():
    rows = "".join(f'<div class="li">{person(46, i)}<div style="flex:1"><div class="h3" style="font-size:15.5px">{n}</div><div class="tiny muted">{a}</div></div>'
                   f'<div style="flex:1.2" class="small"><span style="color:{"#C62828" if c == "r" else "#33414c"};font-weight:{600 if c == "r" else 400}">{d}</span></div><span class="pill {c}">{b}</span></div>' for n, a, d, c, i, b in PTS)
    return card(rows, "padding:4px 20px")


wadd("WC01", G, "Needs attention", "The physio's home on a desk computer: the action queue (most urgent first, live pain alerts in red) with today's numbers and video visits on the right.",
     wapp("Attention", f'''{ctop("Good morning, Anita", "QI Spine Andheri · Tuesday, 8 December")}
<div class="wg cols" style="grid-template-columns:1.7fr 1fr;flex:1"><div class="stack"><div class="row between"><div class="h3">To act on</div><div class="chips"><span class="chip on" style="height:36px">All 4</span><span class="chip" style="height:36px">Alerts</span><span class="chip" style="height:36px">Reviews</span></div></div>{queue()}
<div class="g3">{"".join(card(f'<div style="font-size:32px;font-weight:700">{v}</div><div class="small muted">{l}</div>', "padding:16px 18px") for v, l in [("23", "sessions done today"), ("64", "active patients"), ("4 min", "average chat reply")])}</div></div>
<div class="stack"><div class="h3">Today's video visits</div>{card("".join(f'<div class="li"><div style="width:52px" class="small"><b>{t}</b></div>{person(40, i)}<div style="flex:1"><div class="h3" style="font-size:15px">{n}</div><div class="tiny muted">{d}</div></div>{ic("video", 18, style="color:#B84A00")}</div>' for t, n, d, i in [("10:00", "Sanjay Patil", "First review", 5), ("12:30", "Meera Joshi", "Week 7 review", 1), ("4:00", "Lata Iyer", "Week 6 review", 4)]), "padding:4px 18px")}</div></div>''', clinic=True))

wadd("WC02", G, "Pain alert", "Takes over the screen with the 60-second countdown, the moment the camera noticed pain, and call buttons. The queue stays visible behind.",
     wapp("Attention", ctop("Good morning, Anita") + queue(), clinic=True, overlay=f'''<div class="wscrim" style="background:rgba(120,10,10,.35)"></div>
<div class="wmodal" style="width:760px;padding:0;overflow:hidden"><div style="background:#C62828;color:#fff;padding:22px 26px" class="row between"><div><div class="tiny" style="font-weight:700;opacity:.85">PAIN ALERT · PRIYA SHARMA · 58 · LOWER BACK</div><div class="h1" style="font-size:30px;margin-top:4px">Asked for help</div><div class="small" style="opacity:.9;margin-top:4px">Central team takes over in 38 seconds</div></div>{ring(0.62, 84, 7, "38", "", color="#fff", track="rgba(255,255,255,.25)", fs=26, ink="#fff")}</div>
<div class="row top" style="padding:22px 26px;gap:22px"><div style="width:300px;height:230px;border-radius:18px;background:#1E2A33;position:relative;overflow:hidden;flex:none"><div style="position:absolute;left:50%;transform:translateX(-50%);bottom:-30px">{body("clay_dark", 290, "", "glowfig")}</div><span class="pill r" style="position:absolute;left:10px;top:10px">Hand on lower back · sudden stop</span></div>
<div style="flex:1"><div class="small muted">Bridge, rep 4 of 10 · pain 3 before the session · slip disc on MRI</div><div class="stack s10" style="margin-top:18px"><div class="btn">{ic("video", 18)} Video call now</div><div class="btn sec">{ic("phone", 18)} Phone call</div><div class="btn ghost" style="color:#5B6B78">Pass to central team now</div></div></div></div></div>'''))

wadd("WC03", G, "Review evaluation", "Questionnaire summary on the left (flags, scores, 3D body, history, goal); the AI-suggested plan on the right to edit and approve.",
     wapp("Attention", f'''{ctop("Rahul Mehta", "41 · Male · Varanasi · joined 30 Nov", back=True)}
<div class="wg cols" style="grid-template-columns:1fr 1.1fr;flex:1"><div class="stack"><div class="row" style="gap:8px"><span class="pill g">No red flags</span><span class="pill o">Pain 7/10</span><span class="pill">Function 9/20</span></div>
{card(f'<div class="row top" style="gap:18px"><div style="width:130px;height:250px;display:flex;justify-content:center;flex:none">{body("lowback", 250)}</div><div class="stack s10 small"><div><b>Where:</b> lower back, 6 weeks</div><div><b>History:</b> slip disc on MRI, high blood pressure</div><div><b>Surgery:</b> suggested, wants to avoid it</div><div><b>Daily life:</b> hardest is putting on socks and sitting over 30 min</div><div><b>Goal:</b> walk to the temple every morning</div><div class="row" style="gap:8px;color:#B84A00;font-weight:600">{ic("play", 15)} Voice note, 0:42</div></div></div>', "padding:18px")}</div>
<div style="display:flex;flex-direction:column">{card('<div class="row between" style="margin-bottom:6px"><div class="h3">Suggested plan · 8 weeks</div><span class="pill">AI suggestion</span></div>' + "".join(f'<div class="li"><div style="flex:1" class="small"><b>{n}</b><div class="tiny muted">{d}</div></div><span class="small muted">{w}</span>{ic("edit", 18, style="color:#9AA6AF")}</div>' for n, d, w in [("Pelvic tilt", "10 x 2", "Week 1+"), ("Single knee to chest", "8 each side", "Week 1+"), ("Cat and camel", "10", "Week 1+"), ("Bridge", "10, hold 3 s", "Week 2+"), ("Sit to stand", "10", "Week 3+")]) + f'<div class="row small" style="gap:8px;color:#B84A00;font-weight:600;padding-top:10px">{ic("plus", 16)} Add exercise</div>', "padding:16px 20px")}
<div style="flex:1"></div><div class="row" style="gap:12px;margin-top:14px"><div class="btn sec" style="width:200px">Ask a question</div><div class="btn" style="flex:1">Approve plan</div></div></div></div>''', clinic=True))

reps = ["#3FBF84"] * 6 + ["#FF8A1F"] + ["#3FBF84"] * 3
wadd("WC04", G, "Session review", "Recorded session large, with the rep timeline under it (green good, orange fault; click to jump). Scores and a feedback box on the right.",
     wapp("Patients", f'''{ctop("Session review", "Rahul Mehta · today 7:30 am · Day 9", back=True)}
<div class="wg cols" style="grid-template-columns:1.6fr 1fr;flex:1"><div class="stack"><div style="height:400px;border-radius:22px;position:relative;overflow:hidden;background:radial-gradient(70% 60% at 50% 50%,#46525A,#1B252C)"><div style="position:absolute;left:50%;transform:translateX(-50%);bottom:-50px">{body("clay_dark", 480, "", "glowfig")}</div><span class="pill o" style="position:absolute;left:14px;top:14px">Rep 7 · knees inward</span>
<div class="glass row" style="position:absolute;left:14px;right:14px;bottom:14px;padding:10px 14px;gap:12px">{ic("pause", 18)}<div class="bar" style="flex:1;background:rgba(255,255,255,.2)"><i style="width:64%"></i></div><span class="tiny">4:10 / 6:30</span></div></div>
<div><div class="row" style="gap:4px">{"".join(f'<div style="flex:1;height:30px;border-radius:7px;background:{c}"></div>' for c in reps)}</div><div class="row between tiny muted" style="margin-top:6px"><span>Sit to stand · rep 1</span><span>rep 10</span></div></div></div>
<div class="stack"><div class="g3">{"".join(card(f'<div style="font-size:26px;font-weight:700">{v}</div><div class="tiny muted">{l}</div>', "padding:14px;text-align:center") for v, l in [("88", "Form"), ("1", "Fault"), ("3", "Pain after")])}</div>
{card('<div class="h3" style="margin-bottom:8px">Exercises</div>' + "".join(f'<div class="row between small" style="padding:6px 0"><span>{a}</span><b>{b}</b></div>' for a, b in [("Pelvic tilt", "92"), ("Knee to chest", "90"), ("Cat and camel", "86"), ("Bridge", "89"), ("Sit to stand", "84")]), "padding:16px 18px")}
<div class="field" style="min-height:90px"><label>Feedback to Rahul</label><div class="v ph2">Write or record a voice note</div></div><div class="btn">{ic("send", 18)} Send feedback</div></div></div>''', clinic=True))

PROWS = [("Priya Sharma", "Lower back", "Week 5", "Today 7:10", "2 → 3", "#C62828", 0), ("Rahul Mehta", "Lower back", "New", "Today 7:30", "7", "#FF8A1F", 2),
         ("Imran Khan", "Neck", "Week 2", "3 days ago", "5", "#FF8A1F", 3), ("Lata Iyer", "Knee", "Week 6", "Yesterday", "2", "#3FBF84", 4),
         ("Sanjay Patil", "Shoulder", "Week 1", "Today 6:50", "4", "#3FBF84", 5), ("Meera Joshi", "Lower back", "Week 7", "Today 8:05", "1", "#3FBF84", 1),
         ("Arjun Rao", "Knee", "Week 3", "Yesterday", "3", "#3FBF84", 0)]
wadd("WC05", G, "Patients", "A proper table on wide screens: search, filters, and sortable columns (condition, week, last session, pain, status). Tablet hides the less important columns.",
     wapp("Patients", f'''{ctop("Patients", "QI Spine Andheri · 64 active")}
<div class="row between" style="margin-bottom:14px"><div class="chips"><span class="chip on" style="height:38px">All 64</span><span class="chip" style="height:38px">Needs review 3</span><span class="chip" style="height:38px">Off track 5</span><span class="chip" style="height:38px">Finished 12</span></div><div class="btn sm">{ic("plus", 16)} Invite patient</div></div>
{card('<table class="wt"><tr><th>Patient</th><th>Condition</th><th>Week</th><th class="hide-tab">Last session</th><th>Pain</th><th class="hide-tab">Form</th><th>Status</th></tr>' + "".join(f'<tr><td><div class="row">{person(36, i)}<b>{n}</b></div></td><td>{c}</td><td>{w}</td><td class="hide-tab">{l}</td><td>{p}</td><td class="hide-tab">{80 + k * 2}</td><td><i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:{col}"></i></td></tr>' for k, (n, c, w, l, p, col, i) in enumerate(PROWS)) + "</table>", "padding:6px 10px")}''', clinic=True))

CH_LIST = [("Rahul Mehta", "A little stiffness this morning though.", "4 min", True, 2), ("Lata Iyer", "Can I do the session in the evening?", "9 min", True, 4), ("Imran Khan", "Thanks doctor", "1 h", False, 3), ("Priya Sharma", "Feeling much better now", "Yesterday", False, 0)]
wadd("WC06", G, "Chats", "Three panes: conversations (unanswered first, with waiting time), the open chat, and the patient's key facts for context.",
     wapp("Chats", f'''{ctop("Chats", "2 waiting")}
<div class="wg cols" style="grid-template-columns:330px 1fr 260px;flex:1;gap:16px">{card("".join(f'<div class="li" style="{"background:#FFF6EC;margin:0 -12px;padding:12px;border-radius:14px" if k == 0 else ""}">{person(44, i)}<div style="flex:1;min-width:0"><div class="row between"><div class="h3" style="font-size:15px">{n}</div><span class="tiny" style="color:{"#C62828" if w else "#8D98A1"};font-weight:600">{t}</span></div><div class="small muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{m}</div></div></div>' for k, (n, m, t, w, i) in enumerate(CH_LIST)), "padding:4px 16px")}
<div class="card" style="padding:0;display:flex;flex-direction:column"><div class="row" style="padding:14px 18px;border-bottom:1px solid #EFEBE2">{person(40, 2)}<div style="flex:1"><div class="h3" style="font-size:15.5px">Rahul Mehta</div><div class="tiny muted">Lower back · Day 9</div></div><div class="iconbtn">{ic("video", 20)}</div></div>
<div class="stack" style="padding:18px;flex:1"><div class="bubble me" style="margin-left:auto">Great session yesterday, Rahul. Your bridge hold is up to 9 seconds.</div><div class="bubble" style="margin-left:0">Thank you! A little stiffness this morning though.</div></div>
<div class="row" style="padding:14px 18px;border-top:1px solid #EFEBE2"><div class="chip" style="height:38px">Suggested: "That's normal in week 3…"</div><div class="field" style="flex:1;padding:10px 14px"><div class="v ph2" style="font-size:15px">Reply</div></div></div></div>
<div class="stack hide-tab">{card(f'<div style="height:200px;display:flex;justify-content:center">{body("lowback", 200)}</div><div class="h3" style="margin-top:6px">Rahul Mehta</div><div class="small muted">41 · slip disc on MRI · high BP</div><div class="row between small" style="margin-top:10px"><span>Pain</span><b>7 → 3</b></div><div class="row between small"><span>Form</span><b>84</b></div><div class="row between small"><span>Streak</span><b>12 days</b></div>', "padding:16px")}</div></div>''', clinic=True))

HOURS = ["9", "10", "11", "12", "1", "2", "3", "4", "5"]
EV = [(1, 1, 1, "Sanjay Patil", "First review"), (1, 3.5, 1, "Meera Joshi", "Week 7"), (1, 7, 1, "Lata Iyer", "Week 6"), (2, 3.5, 1, "Rahul Mehta", "Plan check"), (3, 2, 1, "Arjun Rao", "Week 3"), (4, 5, 1, "Imran Khan", "Neck check")]
cal_days = ["Mon 7", "Tue 8", "Wed 9", "Thu 10", "Fri 11"]
grid = "".join(f'<div style="position:absolute;left:0;right:0;top:{40 + k * 54}px;border-top:1px solid #EFEBE2"><span class="tiny muted" style="position:absolute;left:4px;top:4px">{h}:00</span></div>' for k, h in enumerate(HOURS))
heads = "".join(f'<div style="position:absolute;top:8px;left:calc(60px + {d} * (100% - 60px) / 5);width:calc((100% - 60px) / 5);text-align:center;font-weight:{700 if d == 1 else 500};font-size:14px;color:{"#B84A00" if d == 1 else "#33414c"}">{n}</div>' for d, n in enumerate(cal_days))
evs = "".join(f'<div style="position:absolute;top:{40 + y * 54 + 3}px;height:{h * 54 - 6}px;left:calc(64px + {d} * (100% - 60px) / 5);width:calc((100% - 60px) / 5 - 8px);border-radius:12px;background:#FFF1E3;border-left:4px solid #FF7800;padding:6px 10px"><div class="small" style="font-weight:700">{n}</div><div class="tiny muted">{t} · video</div></div>' for d, y, h, n, t in EV)
wadd("WC07", G, "Schedule and duty", "Week calendar of video visits; the on-duty switch for pain alerts and the hours sit above it.",
     wapp("Schedule", f'''{ctop("Schedule", "Week of 7 December")}
<div class="row" style="gap:16px;margin-bottom:16px">{card(f'<div class="row" style="gap:14px"><div><div class="h3">On duty for pain alerts</div><div class="tiny muted">Until 8:00 pm · central team covers after</div></div>{toggle(True)}</div>', "padding:14px 18px")}<div style="flex:1"></div><div class="seg" style="width:240px"><span>Day</span><span class="on">Week</span></div><div class="btn sm">{ic("plus", 16)} Block time</div></div>
<div class="card" style="flex:1;position:relative;padding:0;overflow:hidden">{heads}{grid}{evs}</div>''', clinic=True))
