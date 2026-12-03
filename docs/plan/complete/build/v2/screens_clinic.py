from screens_common import *

G = "Clinic platform (physio, mobile)"


def cscreen(inner, tab, title, sub=None, dark=False):
    tb = topbar(title, sub, right=f'<div class="tb-r"><div class="iconbtn">{ic("search", 20)}</div><div class="acct">{person(40, 1)}</div></div>')
    return screen(f'<div class="body">{tb}{inner}</div>{nav(tab, clinic=True)}', "light")


pts = [("Priya Sharma", "Pain alert · 0:38 ago", "r", 0, "Alert"), ("Rahul Mehta", "Questionnaire ready to review", "o", 2, "Review"),
       ("Imran Khan", "Missed 3 sessions", "", 3, "Nudge"), ("Lata Iyer", "Form dropped to 61 on Bridge", "", 4, "Look")]
add("C01", G, "Needs attention", "The physio's home: what needs action now, most urgent first. Live pain alerts sit on top in red.",
    cscreen(f'''<div class="row" style="gap:8px;margin-bottom:12px"><span class="pill g"><i style="width:7px;height:7px;border-radius:50%;background:#0F7A4F;display:inline-block"></i> On duty</span><span class="pill">Andheri</span><span class="pill o">4 to act on</span></div>
<div class="card" style="padding:4px 16px">{"".join(f'<div class="li">{person(46, i)}<div style="flex:1"><div class="h3" style="font-size:15.5px">{n}</div><div class="small" style="color:{"#C62828" if c=="r" else "#5B6B78"};font-weight:{600 if c=="r" else 400}">{d}</div></div><span class="pill {c}">{b}</span></div>' for n, d, c, i, b in pts)}</div>
<div class="h3" style="margin:18px 0 8px">Today</div><div class="g2"><div class="card" style="padding:14px"><div style="font-size:28px;font-weight:700">23</div><div class="tiny muted">sessions done</div></div><div class="card" style="padding:14px"><div style="font-size:28px;font-weight:700">3</div><div class="tiny muted">video visits</div></div></div>''', "Attention", "Good morning, Anita"))

add("C02", G, "Pain alert", "Live alert with a 60-second countdown; after that the central team takes it. Shows the moment the camera noticed pain.",
    screen(f'''<div class="body full">{topbar("Pain alert", back=True, right=None)}
<div class="card" style="background:#C62828;color:#fff;border:none;padding:18px"><div class="row between"><div><div class="tiny" style="font-weight:700;opacity:.85">PRIYA SHARMA · 58 · LOWER BACK</div><div class="h2" style="margin-top:4px">Asked for help</div></div>{ring(0.62, 64, 6, "38", "", color="#fff", track="rgba(255,255,255,.25)", fs=20, ink="#fff")}</div>
<div class="small" style="margin-top:8px;opacity:.9">Central team takes over in 38 seconds</div></div>
<div class="card" style="margin-top:12px;padding:0;overflow:hidden;position:relative;height:200px;background:#1E2A33"><div style="position:absolute;left:50%;transform:translateX(-50%);bottom:-20px">{body("clay_dark", 240, "", "glowfig")}</div>
<span class="pill r" style="position:absolute;left:12px;top:12px">Hand on lower back · sudden stop</span></div>
<div class="small muted" style="margin:10px 0">Bridge, rep 4 of 10 · pain 3 before the session</div>
<div style="flex:1"></div><div class="btn">{ic("video", 18)} Video call now</div><div class="btn sec" style="margin-top:10px">{ic("phone", 18)} Phone call</div></div>''', "light"))

add("C03", G, "Review evaluation", "Questionnaire summary for the doctor: red flags, scores, goal, and the AI-suggested plan to approve or edit.",
    screen(f'''<div class="body full">{topbar("Rahul Mehta", "41 · Male · Varanasi", back=True, right=None)}
<div class="row" style="gap:8px"><span class="pill g">No red flags</span><span class="pill o">Pain 7/10</span><span class="pill">Function 9/20</span></div>
<div class="card row" style="margin-top:12px;padding:12px 16px"><div style="width:80px;height:140px;display:flex;justify-content:center">{body("lowback", 140)}</div><div class="stack s8 small"><div><b>Where:</b> lower back, 6 weeks</div><div><b>History:</b> slip disc on MRI, high BP</div><div><b>Surgery:</b> suggested, wants to avoid it</div><div><b>Goal:</b> walk to the temple</div></div></div>
<div class="h3" style="margin:16px 0 8px">Suggested plan</div>
<div class="card" style="padding:4px 16px">{"".join(f'<div class="li"><div style="flex:1" class="small"><b>{n}</b><div class="tiny muted">{d}</div></div>{ic("edit", 18, style="color:#9AA6AF")}</div>' for n, d in [("Pelvic tilt", "10 x 2"), ("Single knee to chest", "8 each side"), ("Cat and camel", "10"), ("Bridge", "10, hold 3 s")])}</div>
<div style="flex:1"></div><div class="btn">Approve plan</div></div>''', "light"))

add("C04", G, "Session review", "The recorded session with the form timeline: green good reps, orange faults; tap to jump to the moment.",
    screen(f'''<div class="body full">{topbar("Session review", "Rahul · today 7:30 am", back=True, right=None)}
<div style="height:250px;border-radius:22px;position:relative;overflow:hidden;background:radial-gradient(70% 60% at 50% 50%,#46525A,#1B252C)"><div style="position:absolute;left:50%;transform:translateX(-50%);bottom:-40px">{body("clay_dark", 330, "", "glowfig")}</div>
<span class="pill o" style="position:absolute;left:12px;top:12px">Rep 7 · knees inward</span></div>
<div class="row" style="gap:3px;margin:14px 0 4px">{"".join(f'<div style="flex:1;height:26px;border-radius:6px;background:{c}"></div>' for c in ["#3FBF84"]*6 + ["#FF8A1F"] + ["#3FBF84"]*3)}</div>
<div class="row between tiny muted"><span>Rep 1</span><span>Rep 10</span></div>
<div class="g3" style="margin-top:14px">{"".join(f'<div class="card" style="padding:12px;text-align:center"><div style="font-size:22px;font-weight:700">{v}</div><div class="tiny muted">{l}</div></div>' for v, l in [("88", "Form"), ("1", "Fault"), ("3", "Pain after")])}</div>
<div style="flex:1"></div><div class="btn sec">{ic("chat", 18)} Send feedback</div></div>''', "light"))

add("C05", G, "Patients", "All patients of the centre with search and filters; status dots show who is on track.",
    cscreen(f'''<div class="field" style="padding:12px 16px"><div class="v ph2" style="font-size:15px">{ic("search", 18)} Search patients</div></div>
<div class="chips" style="margin:12px 0"><span class="chip on">All 64</span><span class="chip">Needs review</span><span class="chip">Off track</span></div>
<div class="card" style="padding:4px 16px">{"".join(f'<div class="li">{person(44, i)}<div style="flex:1"><div class="h3" style="font-size:15px">{n}</div><div class="tiny muted">{d}</div></div><i style="width:10px;height:10px;border-radius:50%;background:{c}"></i></div>' for n, d, c, i in [("Priya Sharma", "Lower back · week 5", "#C62828", 0), ("Rahul Mehta", "Lower back · new", "#FF8A1F", 2), ("Imran Khan", "Neck · week 2", "#FF8A1F", 3), ("Lata Iyer", "Knee · week 6", "#3FBF84", 4), ("Sanjay Patil", "Shoulder · week 1", "#3FBF84", 5)])}</div>''', "Patients", "Patients"))

add("C06", G, "Chats", "All patient chats, unanswered first, with the time waiting. Target: reply within minutes, 8 am to 8 pm.",
    cscreen(f'''<div class="card" style="padding:4px 16px">{"".join(f'<div class="li">{person(46, i)}<div style="flex:1;min-width:0"><div class="row between"><div class="h3" style="font-size:15px">{n}</div><span class="tiny" style="color:{"#C62828" if w else "#8D98A1"};font-weight:600">{t}</span></div><div class="small muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{m}</div></div></div>' for n, m, t, w, i in [("Rahul Mehta", "A little stiffness this morning though.", "4 min", True, 2), ("Lata Iyer", "Can I do the session in the evening?", "9 min", True, 4), ("Imran Khan", "Thanks doctor", "1 h", False, 3), ("Priya Sharma", "Feeling much better now", "Yesterday", False, 0)])}</div>''', "Chats", "Chats"))

add("C07", G, "Schedule and duty", "Today's video visits and the on-duty switch for pain alerts.",
    cscreen(f'''<div class="card row between" style="padding:16px"><div><div class="h3">On duty for alerts</div><div class="tiny muted">Until 8:00 pm</div></div><div style="width:52px;height:30px;border-radius:15px;background:#0F7A4F;position:relative"><i style="position:absolute;top:3px;right:3px;width:24px;height:24px;border-radius:50%;background:#fff"></i></div></div>
<div class="h3" style="margin:18px 0 8px">Wednesday, 9 December</div>
<div class="card" style="padding:4px 16px">{"".join(f'<div class="li"><div style="width:56px" class="small"><b>{t}</b></div>{person(40, i)}<div style="flex:1"><div class="h3" style="font-size:15px">{n}</div><div class="tiny muted">{d}</div></div>{ic("video", 18, style="color:#B84A00")}</div>' for t, n, d, i in [("10:00", "Sanjay Patil", "First review", 5), ("12:30", "Rahul Mehta", "Plan check", 2), ("4:00", "Lata Iyer", "Week 6 review", 4)])}</div>''', "Schedule", "Schedule"))
