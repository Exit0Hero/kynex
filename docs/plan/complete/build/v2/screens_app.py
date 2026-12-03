from screens_common import *

G1, G2, G3, G4, G5 = "Today and sessions", "Progress and rewards", "Care", "Kynex Kin", "Learn and account"

add("P01", G1, "Today", "Mobile-first home. Account photo top right (with notifications). One clear action: Start session. Streak, Form Mastery, Life Goal and physio below.", today())
add("P02", G1, "Today, dark mode", "Dark mode is offered only after onboarding (Account > Appearance). Same layout, navy-black with a soft orange glow.", today(dark=True))

exs = [("Pelvic tilt", "10 reps · 2 sets", "core"), ("Single knee to chest", "8 each side", "glutes"), ("Cat and camel", "10 reps", "lowback"), ("Bridge", "10 reps · hold 3 s", "glutes"), ("Sit to stand", "10 reps", "knee")]
add("P03", G1, "Session plan", "What today holds before starting. Each exercise shows which muscles it works on the 3D body. Back arrow returns to Today.",
    screen(f'''<div class="body full">{topbar("Today's session", "Lower back · Day 9", back=True, right=None)}
<div class="row" style="gap:8px;margin-bottom:12px"><span class="pill o">{ic("clock", 13)} 14 min</span><span class="pill">5 exercises</span><span class="pill g">Set by Dr. Anita Rao</span></div>
<div class="card" style="padding:4px 14px">{"".join(f'<div class="li"><div style="width:52px;height:60px;border-radius:14px;background:#F4EFE6;overflow:hidden;display:flex;justify-content:center">{body(b, 120, "margin-top:-6px")}</div><div style="flex:1"><div class="h3" style="font-size:15.5px">{n}</div><div class="small muted">{d}</div></div>{ic("info", 20, style="color:#9AA6AF")}</div>' for n, d, b in exs)}</div>
<div style="flex:1"></div><div class="btn">{ic("cam", 20)} Set up camera</div></div>''', "light"))

add("P04", G1, "Camera setup", "No stick figures. A 3D mannequin shows exactly where to stand; live checks turn green one by one. Voice reads each check aloud.",
    screen(f'''<div class="cam"></div><div class="body full" style="z-index:2">
<div class="row between"><div class="tb-back" style="background:rgba(255,255,255,.12);border:none;color:#fff">{ic("x", 20)}</div><div class="glass" style="padding:8px 14px;font-size:13px;font-weight:600">{ic("speaker", 16, style="display:inline;vertical-align:-3px")} Voice on</div></div>
<div style="position:relative;flex:1;display:flex;justify-content:center;align-items:flex-end">
<div style="position:absolute;inset:30px 52px 10px;border:2.5px dashed rgba(255,177,92,.7);border-radius:28px"></div>
{body("clay_dark", 470, "margin-bottom:24px", "glowfig")}
<div style="position:absolute;bottom:4px;left:70px;right:70px;height:12px;border-radius:50%;background:radial-gradient(rgba(255,138,31,.6),transparent 70%)"></div></div>
<div class="glass" style="padding:16px 18px"><div class="h3" style="margin-bottom:10px">Step back until your whole body fits</div>
<div class="stack s8 small">
<div class="row" style="gap:10px;color:#7EE2AE">{ic("check", 18, 2.6)} Phone upright at hip height</div>
<div class="row" style="gap:10px;color:#7EE2AE">{ic("check", 18, 2.6)} Good light, no window behind you</div>
<div class="row" style="gap:10px;color:#FFB15C">{ic("clock", 18)} Head to feet in the frame, about 2.5 m away</div></div></div></div>''', "dark"))

add("P05", G1, "Live session", "Voice first, giant cue, rep counter. Patient's own camera fills the screen with a clean glowing outline; the Kynex Coach demo plays in a corner. 'It hurts' is always one tap away.",
    screen(f'''<div class="cam" style="background:radial-gradient(70% 55% at 50% 50%,#46525A,#232D34 65%,#151D23)"></div>
<div style="position:absolute;left:0;right:0;bottom:104px;display:flex;justify-content:center;z-index:2">{body("clay_dark", 470, "", "glowfig")}</div>
<div class="body full" style="z-index:3">
<div class="row between top"><div style="width:108px;height:150px;border-radius:20px;overflow:hidden;background:linear-gradient(160deg,#F4EAE0,#E6D6C6);position:relative;border:2px solid rgba(255,255,255,.7)">
<div style="position:absolute;left:50%;transform:translateX(-50%);bottom:-6px">{body("clay_34", 150)}</div><div style="position:absolute;left:6px;top:6px;background:rgba(11,34,51,.7);color:#fff;border-radius:8px;padding:2px 7px;font-size:10px;font-weight:700">COACH</div></div>
<div class="glass" style="padding:10px 16px;text-align:center"><div style="font-size:40px;font-weight:700;line-height:1">6</div><div class="tiny" style="color:#B7C8D6;font-weight:700">OF 10</div></div></div>
<div style="margin-top:22px;text-align:center"><div style="display:inline-block;background:rgba(8,22,32,.72);padding:12px 22px;border-radius:22px;font-size:30px;font-weight:700;letter-spacing:-.02em;color:#fff">Stand up tall</div>
<div style="display:inline-block;margin-top:8px;background:rgba(8,22,32,.72);padding:5px 12px;border-radius:12px" class="small"><span style="color:#FFB15C;font-weight:600">Sit to stand · set 1 of 2</span></div></div>
<div style="flex:1"></div>
<div class="row" style="gap:12px"><div class="glass" style="width:62px;height:62px;border-radius:50%;display:grid;place-items:center">{ic("pause", 24)}</div>
<div class="glass row" style="flex:1;height:62px;border-radius:31px;padding:0 18px;gap:10px"><div style="flex:1"><div class="bar" style="background:rgba(255,255,255,.18)"><i style="width:60%"></i></div></div><span class="small" style="font-weight:600">Form 88</span></div>
<div style="height:62px;padding:0 18px;border-radius:31px;background:#C62828;color:#fff;display:flex;align-items:center;gap:8px;font-weight:700">{ic("hand", 20)} It hurts</div></div></div>''', "dark"))

add("P06", G1, "Form correction", "A form fault: the outline turns orange only around the problem area and the voice gives one short fix. Praise follows the next good rep.",
    screen(f'''<div class="cam" style="background:radial-gradient(70% 55% at 50% 50%,#46525A,#232D34 65%,#151D23)"></div>
<div style="position:absolute;left:0;right:0;bottom:120px;display:flex;justify-content:center;z-index:2">{body("clay_dark", 560, "filter:drop-shadow(0 0 2px #9FE3C0) drop-shadow(0 0 8px rgba(126,226,174,.5))")}</div>
<div style="position:absolute;left:150px;top:520px;width:96px;height:96px;border-radius:50%;border:3px solid #FF8A1F;box-shadow:0 0 30px rgba(255,138,31,.8);z-index:3"></div>
<div class="body full" style="z-index:4"><div class="row between"><div></div><div class="glass" style="padding:10px 16px;text-align:center"><div style="font-size:40px;font-weight:700;line-height:1">7</div><div class="tiny" style="color:#B7C8D6;font-weight:700">OF 10</div></div></div>
<div style="margin-top:30px;text-align:center"><div style="display:inline-flex;align-items:center;gap:10px;background:#FF8A1F;color:#0B2233;padding:12px 22px;border-radius:22px;font-size:26px;font-weight:700">{ic("speaker", 24)} Knees over your toes</div>
<div class="small" style="color:#fff;margin-top:10px;opacity:.85">"Keep your knees in line with your toes."</div></div></div>''', "dark"))

add("P07", G1, "Pain noticed", "Kept from v1 (approved). The camera noticed a hand on the lower back and a sudden stop. Two big choices.",
    screen(f'''<div class="cam"></div><div class="body full" style="z-index:2;justify-content:flex-end">
<div class="card" style="background:#fff;color:#0B2233;padding:22px"><div class="tile" style="background:#FBE1E1;color:#C62828;width:56px;height:56px">{ic("hand", 28)}</div>
<div class="h2" style="margin:14px 0 6px">Are you in pain?</div><div class="small" style="color:#5B6B78">We noticed you stopped and held your lower back. Your safety comes first.</div>
<div class="stack s10" style="margin-top:18px"><div class="btn danger">{ic("phone", 18)} Yes, alert my physio</div><div class="btn sec" style="background:#fff;color:#0B2233;border-color:#E2DDD1">I'm fine, continue</div>
<div class="btn ghost" style="color:#5B6B78">Stop the session</div></div></div></div>''', "dark"))

add("P08", G1, "Connecting to physio", "Kept from v1 (approved). Centre physio first; after 60 seconds the central team picks up. Video call, then a normal call.",
    screen(f'''<div class="body full" style="align-items:center;text-align:center;justify-content:center">
<div style="position:relative;width:190px;height:190px;display:grid;place-items:center"><div style="position:absolute;inset:0;border-radius:50%;border:2px solid rgba(255,138,31,.25)"></div><div style="position:absolute;inset:22px;border-radius:50%;border:2px solid rgba(255,138,31,.45)"></div>{person(112, 1)}</div>
<div class="h2" style="margin-top:24px">Calling Dr. Anita Rao</div><div class="muted small" style="margin-top:6px">Your physio at QI Spine Andheri</div>
<div class="glass" style="margin-top:26px;padding:14px 18px;display:flex;gap:12px;align-items:center;text-align:left">{ring(0.4, 46, 5, "38", "", color="#FF8A1F", track="rgba(255,255,255,.15)", fs=15, ink="#fff")}<div class="small">If she can't answer in 60 seconds, the QI Spine central team will take your call.</div></div>
<div style="flex:1"></div><div class="small muted" style="margin-bottom:14px">If pain is severe: stop, rest, and call 108 for an ambulance.</div>
<div class="row" style="gap:18px"><div style="width:64px;height:64px;border-radius:50%;background:rgba(255,255,255,.1);display:grid;place-items:center">{ic("mic", 24)}</div><div style="width:64px;height:64px;border-radius:50%;background:#C62828;display:grid;place-items:center;color:#fff">{ic("x", 26, 2.4)}</div></div></div>''', "dark"))

feel = [("Too easy", "I could do more", "wave"), ("Just right", "Challenging but fine", "check"), ("Too hard", "I struggled", "alert")]
add("P09", G1, "Check-in", "No emojis. Three word cards with simple icons, then pain as a 0 to 10 number line with plain words at each end.",
    screen(f'''<div class="body full">{topbar("How did that feel?", back=True, right=None)}
<div class="stack s10">{"".join(f'<div class="card row" style="padding:16px;{"border:2px solid #FF7800;background:#FFF6EC" if k==1 else ""}"><div class="tile {"" if k==1 else "b"}" style="width:46px;height:46px;border-radius:14px">{ic(i, 22)}</div><div style="flex:1"><div class="h3">{t}</div><div class="small muted">{d}</div></div><div class="tick {"on" if k==1 else ""}" style="border-radius:50%">{ic("check", 15, 3) if k==1 else ""}</div></div>' for k, (t, d, i) in enumerate(feel))}</div>
<div class="h3" style="margin:24px 0 12px">Pain right now</div>
<div class="row" style="gap:5px">{"".join(f'<div style="flex:1;height:44px;border-radius:12px;display:grid;place-items:center;font-weight:700;font-size:15px;{"background:#003F63;color:#fff" if n==3 else "background:#fff;border:1px solid #E2DDD1"}">{n}</div>' for n in range(0, 11))}</div>
<div class="row between tiny muted" style="margin-top:8px;font-weight:600"><span>No pain</span><span>Worst imaginable</span></div>
<div style="flex:1"></div><div class="btn">Save</div></div>''', "light"))

add("P10", G1, "Session summary", "A celebration without clutter: Form Mastery score, a new personal best, streak and the Life Goal stage moving forward.",
    screen(f'''<div class="body full">{topbar(right=f'<div class="iconbtn">{ic("x", 20)}</div>')}
<div style="text-align:center"><div class="eyebrow" style="color:#B84A00">Session complete</div><div class="h1" style="margin-top:6px">Brilliant work, Rahul</div></div>
<div style="display:flex;justify-content:center;margin:22px 0;color:#0B2233">{ring(0.88, 170, 11, "88", "FORM MASTERY", fs=48)}</div>
<div class="g3">{"".join(f'<div class="card" style="padding:12px;text-align:center"><div style="font-size:22px;font-weight:700">{v}</div><div class="tiny muted" style="font-weight:600">{l}</div></div>' for v, l in [("50", "reps"), ("14:20", "minutes"), ("13", "day streak")])}</div>
<div class="card navy row" style="margin-top:12px;padding:14px 16px">{medal("trophy", size=48)}<div><div class="tiny" style="color:#FFB15C;font-weight:700">NEW PERSONAL BEST</div><div class="h3" style="font-size:15px">Bridge hold: 9 seconds</div></div></div>
<div style="flex:1"></div><div class="btn">Done</div></div>''', "light"))

# ---------------- Progress and rewards ----------------
pts = [7, 7, 6, 6, 5, 5, 4, 4, 3, 3, 3, 2]
poly = " ".join(f"{20 + i*30},{100 - v*11}" for i, v in enumerate(pts))
add("P11", G2, "Progress", "Pain and function over time, and the 3D body showing where it's easing (orange fading as pain drops).",
    screen(f'''<div class="body">{topbar("Progress", "Week 3 of 8")}
<div class="seg" style="margin-bottom:14px"><span class="on">Pain</span><span>Function</span><span>Strength</span></div>
<div class="card"><div class="row between"><div><div class="tiny muted" style="font-weight:600">Average pain</div><div style="font-size:34px;font-weight:700;letter-spacing:-.03em">3<span class="small muted">/10</span></div></div><span class="pill g">Down from 7</span></div>
<svg class="chartline" viewBox="0 0 360 110"><polyline points="{poly}" fill="none" stroke="#FF7800" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
{"".join(f'<circle cx="{20+i*30}" cy="{100-v*11}" r="3.5" fill="#fff" stroke="#FF7800" stroke-width="2"/>' for i, v in enumerate(pts))}</svg></div>
<div class="card row" style="margin-top:12px;padding:12px 16px"><div style="width:110px;height:170px;overflow:hidden;display:flex;justify-content:center">{body("lowback", 170)}</div>
<div class="stack s8"><div class="h3">Lower back</div><div class="small muted">Pain is easing. Your back extensors are getting stronger every week.</div><span class="pill o">Function 14/20</span></div></div></div>{nav("Progress")}''', "light"))

add("P12", G2, "Recovery Body", "The realistic 3D body on deep navy: healing areas glow warmer as the patient recovers. Rotates with a finger.",
    screen(f'''<div class="body">{topbar("Recovery Body", back=True, right=None, dark=True)}
<div style="position:relative;height:520px;display:flex;justify-content:center">
<div style="position:absolute;inset:40px 30px;border-radius:50%;background:radial-gradient(closest-side,rgba(255,138,31,.25),transparent)"></div>{body("lowback34", 470, "margin-top:20px;filter:drop-shadow(0 0 24px rgba(255,138,31,.35))")}</div>
<div class="card" style="margin-top:-20px"><div class="row between"><div><div class="tiny" style="color:#FFB15C;font-weight:700">HEALING</div><div class="h3">Lower back · 72% restored</div></div>{ring(0.72, 56, 6, "72", "", color="#FF8A1F", track="rgba(255,255,255,.12)", fs=17, ink="#F7F5EF")}</div></div></div>{nav("Progress", dark=True)}''', "dark"))

badges = [("flame", "7-day streak", False), ("star", "Form 80+", False), ("trophy", "Personal best", False), ("users", "First cheer", False), ("award", "Week 4", True), ("mountain", "Life Goal 4", True)]
add("P13", G2, "Achievements", "Designed medallions, not emojis. Locked ones show what's next. Personal bests and Kin challenges live here.",
    screen(f'''<div class="body full">{topbar("Achievements", back=True, right=None)}
<div class="card navy row" style="padding:16px">{medal("star", size=60)}<div><div class="tiny" style="color:#FFB15C;font-weight:700">FORM MASTERY · SILVER</div><div class="h3">16 points to Gold</div><div class="bar" style="margin-top:8px;background:rgba(255,255,255,.18);width:180px"><i style="width:70%"></i></div></div></div>
<div class="h3" style="margin:20px 0 12px">Badges</div>
<div class="g3">{"".join(f'<div class="card" style="padding:14px 8px;display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center">{medal(i, size=58, locked=l)}<div class="tiny" style="font-weight:600">{t}</div></div>' for i, t, l in badges)}</div>
<div class="h3" style="margin:20px 0 10px">Kin challenge</div>
<div class="card row" style="padding:14px 16px">{person(42, 4)}<div style="flex:1"><div class="h3" style="font-size:15px">Walk 5,000 steps with Asha</div><div class="bar" style="margin-top:8px"><i style="width:55%"></i></div></div><span class="small muted">3 days left</span></div></div>''', "light"))

# Life Goal screens (a) painting and (b) mist
def lg_screen(mode, label, note):
    stage = 3
    return screen(f'''<div class="body full">{topbar("My Life Goal", back=True, right=None)}
<div style="border-radius:24px;overflow:hidden;box-shadow:0 18px 40px -18px rgba(11,34,51,.5)">{scene(stage/5, mode, u="lg" + mode, w=350, h=250)}</div>
<div class="row between" style="margin-top:16px"><div><div class="eyebrow" style="color:#B84A00">Stage {stage} of 5 · {label}</div><div class="h2" style="margin-top:4px">Walk to the temple</div></div>{ring(stage/5, 58, 6, f"{stage}/5", "", fs=16)}</div>
<div class="small muted" style="margin-top:6px">{note}</div>
<div class="card" style="margin-top:14px;padding:4px 16px">{"".join(f'<div class="li"><div class="tick {"on" if k < stage else ""}" style="border-radius:50%;width:26px;height:26px">{ic("check", 14, 3) if k < stage else ""}</div><div style="flex:1" class="small"><b>{t}</b></div><span class="tiny muted">{s}</span></div>' for k, (t, s) in enumerate([("First week done", "Done"), ("Pain below 5", "Done"), ("Form Mastery 80+", "Done"), ("Walk 15 minutes without pain", "4 sessions to go"), ("Walk to the temple", "Your goal")]))}</div></div>''', "light")


add("P14", "Life Goal unlocking", "Life Goal, option (a) Painting", "The goal scene starts as a pencil sketch and fills with colour at each of the 5 stages. Shown at stage 3.",
    lg_screen("paint", "Colour is coming in", "Each milestone paints in more of your scene."))
add("P15", "Life Goal unlocking", "Life Goal, option (b) Mist clearing", "The full scene sits behind mist that clears at each stage. Shown at stage 3.",
    lg_screen("mist", "The mist is lifting", "Each milestone clears more of the mist."))

# ---------------- Care ----------------
team = [("Dr. Anita Rao", "Your physio · Andheri", 1, "On duty"), ("Dr. Vikram Shah", "Spine doctor", 0, "Mon, Thu"), ("Central care team", "8 am to 8 pm, every day", 3, "Online")]
add("P16", G3, "Care", "The care team with placeholder photos (real photos later). Chat, book a video visit, or get urgent help.",
    screen(f'''<div class="body">{topbar("Care")}
<div class="g2"><div class="card warm" style="padding:16px"><div class="tile">{ic("chat", 22)}</div><div class="h3" style="margin-top:10px">Chat</div><div class="tiny muted">Replies in minutes</div></div>
<div class="card" style="padding:16px"><div class="tile b">{ic("video", 22)}</div><div class="h3" style="margin-top:10px">Video visit</div><div class="tiny muted">2 left this month</div></div></div>
<div class="h3" style="margin:18px 0 8px">Your care team</div>
<div class="card" style="padding:4px 16px">{"".join(f'<div class="li">{person(48, i)}<div style="flex:1"><div class="h3" style="font-size:15.5px">{n}</div><div class="small muted">{r}</div></div><span class="pill {"g" if s in ("On duty","Online") else ""}">{s}</span></div>' for n, r, i, s in team)}</div>
<div class="card row" style="margin-top:12px;padding:14px 16px;border-color:#F3C7C7"><div class="tile" style="background:#FBE1E1;color:#C62828">{ic("alert", 22)}</div><div style="flex:1"><div class="h3" style="font-size:15px">Urgent help</div><div class="tiny muted">Severe pain or a new symptom</div></div>{ic("chev", 18)}</div></div>{nav("Care")}''', "light"))

add("P17", G3, "Chat", "Simple chat with the physio: text, voice notes, photos. Video call button in the header.",
    screen(f'''<div class="body full">{topbar(right=f'<div class="iconbtn">{ic("video", 20)}</div>', back=True).replace('<div style="flex:1"></div>', f'<div class="row" style="gap:10px;flex:1">{person(40, 1)}<div><div class="h3" style="font-size:15.5px">Dr. Anita Rao</div><div class="tiny" style="color:#0F7A4F;font-weight:600">Online</div></div></div>', 1)}
<div class="stack" style="margin-top:6px"><div class="tiny muted" style="text-align:center">Today</div>
<div class="bubble">Great session yesterday, Rahul. Your bridge hold is up to 9 seconds.</div>
<div class="bubble me">Thank you! A little stiffness this morning though.</div>
<div class="bubble">That's normal in week 3. Do the cat and camel slowly first. I've moved it to the start of your plan.</div>
<div class="bubble me row" style="gap:10px;width:200px">{ic("play", 16)}<svg width="110" height="22" viewBox="0 0 110 22">{"".join(f'<rect x="{k*5}" y="{11-h/2}" width="3" height="{h}" rx="1.5" fill="#fff" opacity=".8"/>' for k, h in enumerate([6,10,16,8,14,20,12,6,10,18,14,8,12,6,10,16,8,6,4,8,12,6]))}</svg><span class="tiny">0:12</span></div></div>
<div style="flex:1"></div><div class="row"><div class="iconbtn">{ic("plus", 20)}</div><div class="field" style="flex:1;padding:12px 16px"><div class="v ph2" style="font-size:15px">Message</div></div><div style="width:50px;height:50px;border-radius:50%;background:#FF7800;display:grid;place-items:center">{ic("mic", 22)}</div></div></div>''', "light"))

add("P18", G3, "Video visit", "In-app video (100ms). Big controls; the physio can share an exercise demo on screen.",
    screen(f'''<div style="position:absolute;inset:0;background:radial-gradient(70% 60% at 50% 40%,#E9DED2,#C9B8A7)"><div style="position:absolute;left:50%;top:150px;transform:translateX(-50%)">{person(300, 1)}</div></div>
<div class="body full" style="z-index:2"><div class="row between"><div class="glass" style="padding:8px 14px;font-size:13px;font-weight:600">Dr. Anita Rao · 04:12</div>
<div style="width:110px;height:150px;border-radius:20px;overflow:hidden;border:2px solid #fff;background:linear-gradient(160deg,#BFD0DD,#8FA9BF);display:grid;place-items:center">{person(90, 0)}</div></div>
<div style="flex:1"></div><div class="row" style="justify-content:center;gap:16px">{"".join(f'<div class="glass" style="width:62px;height:62px;border-radius:50%;display:grid;place-items:center">{ic(i, 24)}</div>' for i in ["mic", "video", "speaker"])}<div style="width:62px;height:62px;border-radius:50%;background:#C62828;display:grid;place-items:center;color:#fff">{ic("phone", 24)}</div></div></div>''', "dark"))

slots = ["9:00", "9:30", "11:00", "12:30", "4:00", "5:30"]
add("P19", G3, "Book a video visit", "Visits are included in the plan. Pick a day and a time; the physio's photo shows who you'll see.",
    screen(f'''<div class="body full">{topbar("Book a video visit", back=True, right=None)}
<div class="card row" style="padding:14px 16px">{person(46, 1)}<div><div class="h3" style="font-size:15.5px">Dr. Anita Rao</div><div class="small muted">30 min · included in your plan</div></div></div>
<div class="row" style="gap:8px;margin:18px 0 6px">{"".join(f'<div style="flex:1;border-radius:18px;padding:10px 0;text-align:center;{"background:#003F63;color:#fff" if k==1 else "background:#fff;border:1px solid #E2DDD1"}"><div class="tiny" style="font-weight:600;opacity:.7">{d}</div><div style="font-size:20px;font-weight:700">{n}</div></div>' for k, (d, n) in enumerate([("Tue", 8), ("Wed", 9), ("Thu", 10), ("Fri", 11), ("Sat", 12)]))}</div>
<div class="h3" style="margin:14px 0 10px">Wednesday, 9 December</div>
<div class="g3">{"".join(f'<div class="chip {"on" if k==3 else ""}" style="justify-content:center">{t}</div>' for k, t in enumerate(slots))}</div>
<div style="flex:1"></div><div class="btn">Book 12:30 pm</div></div>''', "light"))

# ---------------- Kin ----------------
add("P20", G4, "Kin", "Family who support the patient. Each Kin shows what they can see; challenges and cheers live here.",
    screen(f'''<div class="body">{topbar("Kynex Kin")}
<div class="card warm" style="padding:18px"><div class="row" style="gap:-8px">{person(46, 4, "#fff")}{person(46, 2, "#fff")}<div style="margin-left:8px"><div class="h3">2 people cheering you on</div><div class="small muted">You decide what they can see</div></div></div></div>
<div class="card" style="margin-top:12px;padding:4px 16px">
<div class="li">{person(46, 4)}<div style="flex:1"><div class="h3" style="font-size:15.5px">Asha Mehta</div><div class="small muted">Wife · sees streak and sessions</div></div>{ic("chev", 18)}</div>
<div class="li">{person(46, 2)}<div style="flex:1"><div class="h3" style="font-size:15.5px">Kabir Mehta</div><div class="small muted">Son · sees streak only</div></div>{ic("chev", 18)}</div>
<div class="li"><div class="tile" style="width:46px;height:46px;border-radius:50%">{ic("clock", 20)}</div><div style="flex:1"><div class="h3" style="font-size:15.5px">Ravi Mehta</div><div class="small muted">Brother · waiting for your approval</div></div><span class="pill o">Review</span></div></div>
<div class="h3" style="margin:18px 0 8px">Latest cheer</div>
<div class="card row" style="padding:14px 16px">{person(42, 4)}<div style="flex:1" class="small"><b>Asha</b> sent a video message: "So proud of you!"</div><div class="iconbtn" style="width:40px;height:40px">{ic("play", 16)}</div></div>
<div class="btn sec" style="margin-top:14px">{ic("plus", 18)} Invite family</div></div>{nav("Kin")}''', "light"))

add("P21", G4, "Approve a Kin member", "Back arrow added (v1 had none). Security step: the patient sees who entered the code and decides what they may see, or denies.",
    screen(f'''<div class="body full">{topbar("Approve Kin", back=True, right=None)}
<div style="text-align:center;margin-top:8px">{person(96, 5)}<div class="h2" style="margin-top:12px">Ravi Mehta wants to join</div><div class="small muted" style="margin-top:4px">Entered your code from +91 98190 ••• 21, today at 9:12 am</div></div>
<div class="h3" style="margin:22px 0 10px">What Ravi can see</div>
<div class="card" style="padding:4px 16px">{"".join(f'<div class="li"><div style="flex:1" class="small"><b>{t}</b></div><div style="width:48px;height:28px;border-radius:14px;background:{"#FF7800" if on else "#DCD7CB"};position:relative"><i style="position:absolute;top:3px;{"right:3px" if on else "left:3px"};width:22px;height:22px;border-radius:50%;background:#fff"></i></div></div>' for t, on in [("Streak and sessions done", True), ("Life Goal progress", True), ("Pain scores", False), ("Session videos", False)])}</div>
<div style="flex:1"></div><div class="btn">Approve Ravi</div><div class="btn ghost" style="color:#C62828">Deny</div></div>''', "light"))

add("P22", G4, "Kin viewer (simple)", "What a family member sees: much simpler than the patient app. Done today or not, streak, goal, and two ways to cheer.",
    screen(f'''<div class="body full">{topbar("Rahul's recovery", "You're Rahul's Kin", right=f'<div class="acct">{person(40, 4)}</div>')}
<div class="card navy" style="padding:22px;text-align:center"><div class="tile" style="margin:0 auto;background:rgba(126,226,174,.18);color:#7EE2AE;width:58px;height:58px;border-radius:50%">{ic("check", 28, 2.6)}</div>
<div class="h2" style="margin-top:12px">Today's session done</div><div class="small muted" style="margin-top:4px">Finished at 7:42 am</div></div>
<div class="g2" style="margin-top:12px"><div class="card" style="padding:16px"><div class="tiny muted" style="font-weight:600">Streak</div><div style="font-size:30px;font-weight:700">13 <span class="small muted">days</span></div></div>
<div class="card" style="padding:16px"><div class="tiny muted" style="font-weight:600">Life Goal</div><div style="font-size:30px;font-weight:700">3<span class="small muted">/5</span></div></div></div>
<div style="flex:1"></div><div class="btn">{ic("heart", 18)} Send a cheer</div><div class="btn sec" style="margin-top:10px">{ic("video", 18)} Record a video message</div></div>''', "light"))

# ---------------- Learn and account ----------------
add("P23", G5, "Learn", "Short reads and every exercise explained in the patient's language. Search at the top.",
    screen(f'''<div class="body">{topbar("Learn")}
<div class="field" style="padding:12px 16px"><div class="v ph2" style="font-size:15px">{ic("search", 18)} Search exercises and articles</div></div>
<div class="card navy" style="margin-top:14px;padding:0;overflow:hidden"><div class="row" style="padding:18px;gap:14px"><div style="flex:1"><div class="tiny" style="color:#FFB15C;font-weight:700">READ · 3 MIN</div><div class="h3" style="margin-top:4px">Why your back feels stiff in the morning</div></div><div style="width:84px;height:110px;overflow:hidden">{body("lowback_zoom", 110)}</div></div></div>
<div class="h3" style="margin:18px 0 8px">Your exercises</div>
<div class="card" style="padding:4px 14px">{"".join(f'<div class="li"><div style="width:48px;height:56px;border-radius:14px;background:#F4EFE6;overflow:hidden;display:flex;justify-content:center">{body(b, 112, "margin-top:-6px")}</div><div style="flex:1"><div class="h3" style="font-size:15px">{n}</div><div class="tiny muted">{d}</div></div>{ic("chev", 18)}</div>' for n, d, b in exs[:4])}</div></div>{nav("Learn")}''', "light"))

add("P24", G5, "Exercise info", "Back arrow added. Demo video, muscles worked on the 3D body, steps, common mistakes and patient questions.",
    screen(f'''<div class="body full">{topbar("Pelvic tilt", back=True, right=None)}
<div style="height:190px;border-radius:22px;overflow:hidden;position:relative;background:linear-gradient(160deg,#F4EAE0,#E3D2C1)"><div style="position:absolute;left:30px;bottom:-30px">{body("clay_34", 240)}</div>
<div style="position:absolute;right:16px;bottom:16px;width:54px;height:54px;border-radius:50%;background:rgba(255,255,255,.92);display:grid;place-items:center">{ic("play", 22)}</div><span class="pill" style="position:absolute;left:12px;top:12px;background:rgba(255,255,255,.85)">Demo · 0:24</span></div>
<div class="row" style="margin-top:14px;gap:14px"><div style="width:76px;height:130px;display:flex;justify-content:center">{body("core", 130)}</div>
<div class="stack s8"><div class="h3">Works</div><div class="chips"><span class="pill o">Abdominals</span><span class="pill o">Glutes</span><span class="pill">Lower back</span></div><div class="small muted">10 reps · 2 sets · Beginner</div></div></div>
<div class="h3" style="margin:12px 0 6px">Steps</div>
<div class="stack s8 small">{"".join(f'<div class="row top" style="gap:10px"><b style="width:22px;height:22px;border-radius:50%;background:#FFE6CC;color:#A33F00;display:grid;place-items:center;font-size:12px;flex:none">{k+1}</b><span>{t}</span></div>' for k, t in enumerate(["Lie on your back, knees bent, feet flat.", "Breathe out and gently flatten your lower back to the floor.", "Hold for 3 seconds, then relax."]))}</div></div>''', "light"))

add("P25", G5, "Recovery certificate", "Back arrow and share added. Certificate from QI Spine when the plan is complete.",
    screen(f'''<div class="body full">{topbar("Certificate", back=True, right=f'<div class="iconbtn">{ic("send", 18)}</div>')}
<div class="card" style="padding:0;overflow:hidden;border:none;box-shadow:0 24px 50px -20px rgba(11,34,51,.45)"><div style="padding:26px 22px;text-align:center;background:radial-gradient(90% 60% at 50% 0%,#FFE9D2,#fff 70%);border:8px solid #fff;outline:1.5px solid #E8D7C2;outline-offset:-14px">
<div class="row" style="justify-content:center;gap:8px"><div style="width:30px;height:30px;border-radius:9px;background:linear-gradient(135deg,#FFB15C,#FF7800);display:grid;place-items:center;font-weight:800;color:#0B2233">K</div><b>Kynex by QI Spine</b></div>
<div class="eyebrow" style="margin-top:22px;color:#B84A00">Certificate of recovery</div><div style="font-size:30px;font-weight:700;letter-spacing:-.03em;margin:10px 0 4px">Rahul Mehta</div>
<div class="small muted">completed an 8-week lower back programme<br>with 48 sessions and Form Mastery 91</div>
<div style="margin:20px auto 6px;display:flex;justify-content:center">{medal("award", size=74)}</div>
<div class="row between tiny muted" style="margin-top:16px"><span>Dr. Anita Rao<br><b style="color:#0B2233">Physiotherapist</b></span><span>2 February 2027<br><b style="color:#0B2233">QI Spine Andheri</b></span></div></div></div>
<div style="flex:1"></div><div class="btn">{ic("send", 18)} Share</div><div class="btn ghost">Download PDF</div></div>''', "light"))

add("P26", G5, "Account", "Opened from the photo at top right on every main screen (missing on mobile in v1).",
    screen(f'''<div class="body full">{topbar("Account", back=True, right=None)}
<div class="row" style="gap:14px">{person(72, 0, "#FF7800")}<div><div class="h2">Rahul Mehta</div><div class="small muted">+91 98200 41173 · 41 years · Varanasi</div></div></div>
<div class="card" style="margin-top:18px;padding:4px 16px">{"".join(f'<div class="li"><div class="tile b" style="width:40px;height:40px;border-radius:12px">{ic(i, 19)}</div><div style="flex:1"><div class="h3" style="font-size:15px">{t}</div><div class="tiny muted">{d}</div></div>{ic("chev", 18)}</div>' for i, t, d in [("user", "Profile", "Name, birthday, city, email"), ("globe", "Language", "English"), ("moon", "Appearance", "Light · Dark · Automatic"), ("bell", "Reminders", "7:00 am every day"), ("lock", "PIN and fingerprint", "PIN on · fingerprint on"), ("cam", "App permissions", "Camera, microphone, notifications on · contacts off"), ("shield", "Privacy and consent", "Consents given 2 Dec 2026"), ("play", "Watch the tutorial again", "1 min 30 s"), ("card", "Plan and billing", "8-week back plan")])}</div>
<div style="flex:1"></div><div class="btn ghost" style="color:#C62828">{ic("logout", 18)} Sign out</div></div>''', "light"))

add("P27", G5, "Privacy and consent", "All three consents given at sign-up, with dates. Download or delete data; Kin access.",
    screen(f'''<div class="body full">{topbar("Privacy and consent", back=True, right=None)}
<div class="card" style="padding:4px 16px">{"".join(f'<div class="li"><div style="flex:1"><div class="h3" style="font-size:15px">{t}</div><div class="tiny muted">{d}</div></div>{tg}</div>' for t, d, tg in [("Terms and privacy", "Accepted 2 Dec 2026 · version 1.0", '<span class="small" style="font-weight:600;color:#B84A00">View</span>'), ("AI consent", "Given 2 Dec 2026", '<span class="small" style="font-weight:600;color:#B84A00">View</span>')])}</div>
<div class="card" style="margin-top:12px;padding:4px 16px">{"".join(f'<div class="li">{ic(i, 20)}<div style="flex:1" class="h3" >{t}</div>{ic("chev", 18)}</div>' for i, t in [("doc", "Download my data"), ("kin", "Manage Kin access"), ("eye", "Who has viewed my data")])}</div>
<div style="flex:1"></div><div class="btn sec" style="color:#C62828;border-color:#F0C9C9">Delete my account</div></div>''', "light"))

add("P28", G5, "Direct patient: plan and trial", "For people who come without a centre: an AI-suggested plan from the questionnaire, a free trial, then a call with the team.",
    screen(f'''<div class="body full">{topbar(back=True, right=None)}
<div class="eyebrow" style="color:#B84A00">Your suggested plan</div><div class="h1" style="margin:6px 0 8px">8-week lower back programme</div>
<div class="small muted">Built from your answers and 15 years of QI Spine outcomes. A physio reviews it before you start.</div>
<div class="card" style="margin-top:16px;padding:4px 16px">{"".join(f'<div class="li">{ic("check", 20, 2.4, style="color:#0F7A4F")}<div class="small" style="flex:1"><b>{t}</b></div></div>' for t in ["Daily guided sessions with camera feedback", "Your own physio, chat replies in minutes", "Video visits included", "Pain alerts answered within 60 seconds"])}</div>
<div class="card navy" style="margin-top:14px;padding:18px"><div class="row between"><div><div class="tiny" style="color:#FFB15C;font-weight:700">START FREE</div><div class="h2">7-day trial</div></div><span class="pill" style="background:rgba(255,255,255,.14);color:#fff">Price to be set</span></div></div>
<div style="flex:1"></div><div class="btn">Start my free week</div><div class="btn ghost">{ic("phone", 17)} Talk to the team first</div></div>''', "light"))
