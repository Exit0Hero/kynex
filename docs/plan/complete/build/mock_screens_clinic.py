"""Clinic platform screens (physio / centre manager). Plain and light, brand colour used sparingly."""
from mock_base import ic, ring

S = []


def add(sid, title, content, what, why, **kw):
    kw.setdefault("surface", "clinic")
    S.append((sid, title, content, kw, what, why))


AV = ["linear-gradient(135deg,#FFD9B5,#FF7800)", "linear-gradient(135deg,#DFEDF8,#003F63)", "linear-gradient(135deg,#DFF4E8,#4CC38A)", "linear-gradient(135deg,#ECE4F8,#8A6BD1)", "linear-gradient(135deg,#FFE7A3,#E5B53A)"]

add("C01", "Staff sign-in", f'''
<div class="wrap stack" style="gap:18px">
  <div class="brand" style="padding:0"><span class="mark">K</span><b>Kynex</b><em>Clinic</em></div>
  <div><div class="h1">Sign in</div><p class="muted" style="margin-top:6px">For QI Spine physios and centre staff.</p></div>
  <div class="card stack" style="gap:12px"><div class="small muted">Work email</div><div class="card" style="padding:12px 14px;box-shadow:none">anita.rao@qispine.com</div>
    <div class="small muted">Password</div><div class="card" style="padding:12px 14px;box-shadow:none">••••••••••••</div></div>
  <div class="card stack" style="gap:10px"><b>Second step</b><div class="small muted">Enter the 6-digit code from your authenticator app</div>
    <div class="row" style="gap:8px">{"".join(f'<div style="flex:1;height:52px;border-radius:12px;border:1.5px solid var(--line);display:grid;place-items:center;font-size:22px;font-weight:600">{d}</div>' for d in "381  ")}<div style="flex:1;height:52px;border-radius:12px;border:1.5px solid var(--line)"></div></div></div>
  <div class="btn navy">Sign in</div>
  <p class="tiny muted" style="text-align:center">{ic("lock",13)} Every sign-in and patient record you open is logged.</p>
</div>''', ["Staff use work email + password + a second step (authenticator).", "Roles: physio, centre manager (admin dashboard comes after launch)."],
    ["Plain and light; navy primary button for staff tools.", "Audit notice sets expectations."], chrome="full")

ROWS = [("Priya Sharma", "Lower back", ("r", "Pain alert · 2 min ago"), "7 → 3", "4/6", 0),
        ("Ramesh Iyer", "Neck", ("w", "Questionnaire to review"), "—", "—", 1),
        ("Fatima Khan", "Sciatica", ("w", "Pain up 3 points"), "5 → 8", "2/3", 3),
        ("Arjun Mehta", "Knee", ("", "Session to review"), "6 → 4", "3/3", 2),
        ("Sunita Patil", "Lower back", ("", "Missed 2 sessions"), "6 → 5", "0/3", 4),
        ("Vikram Rao", "Shoulder", ("g", "Ready to level up"), "5 → 2", "3/3", 1)]
add("C02", "Needs attention (home)", f'''
<div class="stack" style="gap:14px">
  <div class="row between"><div><div class="h1">Needs attention</div><div class="small muted">Tuesday 15 Dec · QI Spine Andheri · 42 active patients</div></div><div class="row d-only"><div class="btn sec sm">{ic("search",16)} Search</div><div class="btn sm">{ic("plus",16)} Invite patient</div></div></div>
  <div class="grid g3" style="grid-template-columns:1fr 1fr 1fr">{"".join(f'<div class="card" style="padding:14px"><div class="big" style="font-size:34px;color:{c}">{n}</div><div class="small muted">{t}</div></div>' for n,t,c in [("1","Pain alert","var(--alert)"),("3","To review","var(--warn)"),("82%","Did their sessions","var(--good)")])}</div>
  <div class="card d-only" style="padding:4px 8px"><table class="tbl"><tr><th>Patient</th><th>Area</th><th>Why</th><th>Pain</th><th>This week</th><th></th></tr>
    {"".join(f'<tr><td><div class="row"><span class="av" style="width:30px;height:30px;background:{AV[a]}"></span><b>{n}</b></div></td><td class="muted">{ar}</td><td><span class="pill {p}">{w}</span></td><td>{pn}</td><td>{wk}</td><td style="text-align:right">{ic("chev",16)}</td></tr>' for n,ar,(p,w),pn,wk,a in ROWS)}</table></div>
  <div class="card p-only" style="padding:4px 14px">{"".join(f'<div class="li"><span class="av" style="width:36px;height:36px;background:{AV[a]}"></span><div style="flex:1"><b class="small">{n}</b><div><span class="pill {p}" style="font-size:11px">{w}</span></div></div>{ic("chev",16)}</div>' for n,ar,(p,w),pn,wk,a in ROWS)}</div>
</div>''', ["Patients sorted by urgency: pain alerts, questionnaires to review, rising pain, sessions to review, missed sessions, ready to level up.", "Find who needs you in under 10 seconds."],
    ["Desktop: table; phone: compact list. Same data.", "Colour only for status pills; everything else plain."], tab="Attention")

add("C03", "Pain alert arrives (60-second escalation)", f'''
<div class="stack" style="height:100%;justify-content:center;align-items:center">
  <div class="card stack" style="width:100%;max-width:520px;padding:24px;gap:14px;border:2px solid var(--alert)">
    <div class="row between"><span class="pill r" style="font-size:13px">{ic("alert",14)} PAIN ALERT</span><span class="row small" style="gap:6px;color:var(--alert);font-weight:700">{ring(.55,40,4,"33",color="var(--alert)",fs=12)} s left for you</span></div>
    <div class="row"><span class="av" style="width:54px;height:54px;background:{AV[0]}"></span><div><div class="h2">Priya Sharma, 52</div><div class="small muted">Lower back · Glute bridge, set 1, rep 7</div></div></div>
    <div class="card small stack" style="gap:6px;background:var(--bg);box-shadow:none"><b>What the app saw</b><span class="muted">Hand to lower back and held 4 s · stopped mid-rep · pain before session 5/10</span></div>
    <div class="row" style="gap:10px"><div class="btn" style="flex:1">{ic("video",18)} Video call now</div><div class="btn sec" style="flex:1">{ic("phone",18)} Phone call</div></div>
    <div class="tiny muted">If nobody at Andheri takes it in 60 s, it goes to the Kynex central team automatically.</div>
  </div>
</div>''', ["Full-screen on phones (with sound and vibration), pop-up on desktop.", "Centre physio first; after 60 s the central team gets it; video call first, phone call if no answer.", "Every alert and response time is logged."],
    ["Countdown ring makes the 60 s visible.", "Shows what the camera saw, so the physio knows before calling."], tab="Attention")

add("C04", "Invite a patient (SMS / WhatsApp)", f'''
<div class="wrap stack" style="gap:14px">
  <div class="h1">Invite a patient</div>
  <div class="card stack" style="gap:10px">{"".join(f'<div class="small muted">{l}</div><div class="card" style="padding:12px 14px;box-shadow:none">{v}</div>' for l,v in [("Name","Ramesh Iyer"),("Mobile","+91 99300 45678"),("Main area","Neck"),("Preferred language","Tamil")])}</div>
  <div class="card stack" style="gap:8px"><b>Send by</b><div class="seg"><span class="on">WhatsApp</span><span>SMS</span><span>Both</span></div></div>
  <div class="card small" style="background:#E7F6EE;border:none">"Hello Ramesh, Dr. Anita from QI Spine Andheri has invited you to Kynex, your home recovery programme. Tap to start: kynex.app/i/7Kq2"</div>
  <div class="btn navy">Send invite</div>
</div>''', ["The physio sends a personal invite link by WhatsApp (QI Spine's existing number) or SMS.", "Name, language and main area pre-fill the patient's onboarding."],
    ["Shows the exact message the patient will get."], chrome="full")

add("C05", "Evaluation summary + suggested plan", f'''
<div class="stack" style="gap:14px">
  <div class="row between"><div class="row"><span class="av" style="width:46px;height:46px;background:{AV[1]}"></span><div><div class="h2">Ramesh Iyer, 61</div><div class="small muted">Neck · invited by you · questionnaire done 10:12</div></div></div><span class="pill w">Waiting for your plan</span></div>
  <div class="grid g21">
    <div class="grid g2" style="gap:12px">
      {"".join(f'<div class="card" style="padding:14px"><div class="tiny muted">{l}</div><b>{v}</b></div>' for l,v in [("Pain now / worst","5 / 8"),("Duration","3–12 months"),("Travels","Down the right arm"),("Worse with","Reading, phone, driving"),("Function check","11 / 20"),("Surgery intent","6 / 10"),("Mood check","PHQ-2: 1 · GAD-2: 3 ⚠"),("Life Goal","Drive to see my daughter")])}
      <div class="card" style="padding:14px;grid-column:1/-1"><div class="tiny muted">Safety</div><span class="pill g">No red flags</span> <span class="pill w">Hold: night pain → review before start</span></div>
    </div>
    <div class="card stack" style="gap:8px"><div class="row between"><b>Suggested plan</b><span class="tiny muted">From temporary rules</span></div>
      {"".join(f'<div class="li" style="padding:8px 0"><span class="thumb" style="width:38px;height:38px">{ic("body",16)}</span><div style="flex:1"><b class="small">{n}</b><div class="tiny muted">{d}</div></div><span class="muted">✕</span></div>' for n,d in [("Chin tuck","2 × 10 · hold 3 s"),("Neck rotation","2 × 5 each side"),("Upper trap stretch","3 × 20 s"),("Shoulder blade squeeze","2 × 10"),("Belly breathing","2 min")])}
      <div class="row" style="gap:8px"><div class="btn sec sm" style="flex:1">Edit</div><div class="btn sm navy" style="flex:1">Approve plan</div></div></div>
  </div>
</div>''', ["The questionnaire as one page: scores, flags, goal.", "A suggested plan (temporary rules until QI Spine data arrives); the doctor edits and approves."],
    ["Key numbers as tiles; flags as coloured pills.", "Approve in one click; under 2 minutes target."], tab="Patients")

add("C06", "Plan builder", f'''
<div class="stack" style="gap:14px">
  <div class="row between"><div class="h1">Plan: Ramesh Iyer</div><div class="btn sm navy d-only">Save & send to patient</div></div>
  <div class="grid g12">
    <div class="card stack" style="gap:8px"><div class="card row small muted" style="padding:10px 12px;box-shadow:none">{ic("search",16)} Search 60 exercises</div>
      <div class="chips"><span class="chip on" style="padding:6px 10px;font-size:12px">Neck</span><span class="chip" style="padding:6px 10px;font-size:12px">Upper back</span><span class="chip" style="padding:6px 10px;font-size:12px">Level 1</span></div>
      {"".join(f'<div class="li" style="padding:8px 0"><span class="thumb" style="width:36px;height:36px">{ic("plus",16)}</span><div><b class="small">{n}</b><div class="tiny muted">{c}</div></div></div>' for n,c in [("Neck side bend","NK03 · camera ready"),("Levator stretch","NK06 · new rule"),("Isometric neck press","NK08 · level 2"),("Wall angels","UB05 · level 2")])}</div>
    <div class="card stack" style="gap:6px"><div class="row between"><b>This plan · 5 exercises · ~12 min</b><span class="small muted">3 days/week · 6 weeks</span></div>
      {"".join(f'<div class="row" style="padding:10px 12px;border:1px solid var(--line);border-radius:14px;gap:10px"><span class="muted">⋮⋮</span><b class="small" style="flex:1">{n}</b><span class="chip" style="padding:5px 10px;font-size:12px">{s}</span><span class="chip" style="padding:5px 10px;font-size:12px">{r}</span><span class="tiny muted">{nt}</span></div>' for n,s,r,nt in [("Chin tuck","2 sets","10 reps · 3 s",""),("Neck rotation","2 sets","5 each",""),("Upper trap stretch","3 sets","20 s",""),("Shoulder blade squeeze","2 sets","10 reps",""),("Belly breathing","1","2 min","before sleep")])}
      <div class="card small" style="box-shadow:none;background:var(--bg)"><b>Note to patient:</b> <span class="muted">Go gently on looking up. Tell me if the arm tingling changes.</span></div>
      <div class="row" style="gap:8px"><span class="chip">Templates ▾</span><span class="chip">Camera on for all</span></div></div>
  </div>
</div>''', ["Search the 60-exercise library by area and level; add, reorder, set sets/reps/holds, add notes.", "Templates per condition speed things up."],
    ["Two panes on desktop; on phone the library opens as a sheet.", "Shows which exercises the camera can already check."], tab="Patients")

add("C07", "Session review: video replay", f'''
<div class="stack" style="gap:14px">
  <div class="row between"><div><div class="h2">Priya Sharma · session 12</div><div class="small muted">Today 7:34 · 15 min · 112 reps · pain 5 → 3</div></div><div class="btn sm navy d-only">{ic("check",16)} Mark reviewed</div></div>
  <div class="grid g21">
    <div class="card" style="padding:0;overflow:hidden;position:relative;height:330px"><div class="cam"></div>
      <svg viewBox="0 0 100 100" style="position:absolute;inset:0;width:100%;height:100%" preserveAspectRatio="xMidYMid meet"><g stroke="#fff" stroke-width="1.2" fill="none"><path d="M30 72h44"/><path d="M34 64l22 4 10-14 6 18"/></g><circle cx="56" cy="68" r="5" fill="none" stroke="#FF8A1F" stroke-dasharray="2 1.5"/></svg>
      <div style="position:absolute;left:12px;right:12px;bottom:12px" class="glass"><div class="row" style="padding:10px 12px;gap:10px">{ic("play",16)}<div class="bar" style="flex:1;background:rgba(255,255,255,.2)"><i style="width:38%"></i></div><span class="tiny">0.5×</span></div></div></div>
    <div class="card stack" style="gap:8px"><b>Rep timeline · Glute bridge</b>
      <div class="row" style="gap:4px">{"".join(f'<span style="flex:1;height:28px;border-radius:6px;background:{c}"></span>' for c in ["var(--good)"]*5+["var(--warn)"]+["var(--good)"]*2+["var(--alert)"]+["var(--good)"])}</div>
      <div class="tiny muted">● good ● form tip ● pain signs (rep 9)</div>
      <div class="li small"><span class="pill w">Rep 6</span><span>Knees fell apart</span></div><div class="li small"><span class="pill r">Rep 9</span><span>Hand to lower back · alert sent · resolved by call</span></div>
      <div class="card small muted" style="box-shadow:none;background:var(--bg)">Add a note for Priya…</div></div>
  </div>
</div>''', ["Replay of the uploaded session video with the skeleton, zoom and slow motion.", "Rep-by-rep timeline: good, form tips, pain signs."],
    ["Jump straight to the problem rep.", "Notes go straight to the patient's chat."], tab="Patients")

add("C08", "Patient progress & outcomes", f'''
<div class="stack" style="gap:14px">
  <div class="row between"><div class="h2">Priya Sharma · progress</div><span class="pill g">On track</span></div>
  <div class="grid g3" style="grid-template-columns:1fr 1fr 1fr">{"".join(f'<div class="card" style="padding:14px"><div class="tiny muted">{l}</div><div class="big" style="font-size:30px">{v}</div><div class="tiny" style="color:var(--good)">{d}</div></div>' for l,v,d in [("Pain","3","↓ 4 since week 1"),("Function","72","↑ 32"),("Surgery intent","2","↓ 5")])}</div>
  <div class="grid g2">
    <div class="card"><b>Sessions per week</b><svg viewBox="0 0 300 110" width="100%" height="120">{"".join(f'<rect x="{12+k*36}" y="{100-h}" width="22" height="{h}" rx="5" fill="{"var(--orange)" if k==7 else "#003F63"}" opacity="{1 if k==7 else .75}"/>' for k,h in enumerate([40,60,60,80,60,80,80,60]))}</svg><div class="tiny muted">Goal: 3 a week · 8 weeks</div></div>
    <div class="card"><b>Range: forward bend</b><svg viewBox="0 0 300 110" width="100%" height="120"><polyline points="10,90 50,84 90,76 130,70 170,60 210,52 250,46 290,40" fill="none" stroke="#003F63" stroke-width="3"/></svg><div class="tiny muted">+12° since week 1</div></div>
  </div>
</div>''', ["Outcome scores (pain, function, surgery intent, mood) every 2–4 weeks; sessions; range of movement from the camera."],
    ["Every chart has a table view (accessibility).", "Navy for history, orange for this week."], tab="Patients")

add("C09", "Chats inbox", f'''
<div class="stack" style="gap:12px;height:100%">
  <div class="row between"><div class="h1">Chats</div><span class="pill g"><i class="dot on"></i> On duty</span></div>
  <div class="grid g12" style="flex:1">
    <div class="card" style="padding:4px 14px">{"".join(f'<div class="li"><span class="av" style="width:36px;height:36px;background:{AV[a]}"></span><div style="flex:1"><div class="row between"><b class="small">{n}</b><span class="tiny {"" if not u else "pill o"}">{t}</span></div><div class="tiny muted">{m}</div></div></div>' for n,m,t,u,a in [("Fatima Khan","The stretch makes my leg tingle","1 min",1,3),("Priya Sharma","Thank you!","9:42",0,0),("Arjun Mehta","Can I go for a walk too?","9:10",0,2)])}</div>
    <div class="card stack d-only" style="gap:10px"><div class="row"><span class="av" style="background:{AV[3]}"></span><b>Fatima Khan</b><span class="pill w">Sciatica · pain up 3</span></div>
      <div class="bubble">The stretch makes my leg tingle, should I stop?</div>
      <div class="chips">{"".join(f'<span class="chip" style="padding:7px 12px;font-size:12.5px">{q}</span>' for q in ["Stop that one for today","I'll call you","Send video tip"])}</div>
      <div class="card row muted small" style="margin-top:auto;box-shadow:none">Reply… <span style="margin-left:auto" class="row" style="gap:8px">{ic("video",16)} {ic("send",16)}</span></div></div>
  </div>
</div>''', ["All patient chats for this physio; central team sees all unanswered ones.", "Quick replies, video call, attach a plan change."],
    ["Unread messages marked orange; target reply in minutes during 8am–8pm."], tab="Chats")

add("C10", "Schedule & on-duty", f'''
<div class="stack" style="gap:14px">
  <div class="row between"><div class="h1">Schedule</div><div class="card row" style="padding:10px 14px;gap:10px"><b class="small">On duty</b><span style="width:46px;height:28px;border-radius:20px;background:var(--good);position:relative"><i style="position:absolute;right:3px;top:3px;width:22px;height:22px;border-radius:50%;background:#fff"></i></span></div></div>
  <div class="grid g21">
    <div class="card" style="padding:6px 16px">{"".join(f'<div class="li"><b class="small" style="width:56px">{t}</b><span class="av" style="width:30px;height:30px;background:{AV[a]}"></span><div style="flex:1"><b class="small">{n}</b><div class="tiny muted">{k}</div></div><span class="pill {p}">{s}</span></div>' for t,n,k,p,s,a in [("09:30","Ramesh Iyer","First assessment · video","o","In 15 min",1),("11:00","Priya Sharma","Review · video","","Included",0),("14:00","Direct patient: Neha S.","Trial review call","","Trial",3),("17:30","Arjun Mehta","Review · video","","Included",2)])}</div>
    <div class="card stack" style="gap:8px"><b>Today's on-duty team</b>{"".join(f'<div class="row small"><i class="dot {"on" if on else ""}"></i><span style="flex:1">{n}</span><span class="muted">{h}</span></div>' for n,h,on in [("Dr. Anita Rao (Andheri)","8am–2pm",1),("Dr. Kiran Mehta (central)","8am–8pm",1),("Dr. Sana Q. (central)","2pm–8pm",0)])}<div class="tiny muted">Alerts go to whoever is on duty.</div></div>
  </div>
</div>''', ["Today's video visits and calls; on-duty switch that controls who receives alerts and chats.", "Rota covers 8am–8pm."],
    ["One toggle for availability: no confusion about who answers."], tab="Schedule")
