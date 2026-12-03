"""Patient app screens. Each entry: (id, eyebrow, title, content_html, shell kwargs, what[], decisions[])."""
from mock_base import ic, ring

S = []


def add(sid, title, content, what, why, **kw):
    S.append((sid, title, content, kw, what, why))


# ---------------------------------------------------------------- onboarding
add("P01", "Welcome (from the invite link)", f'''
<div class="wrap stack" style="height:100%;justify-content:space-between">
  <div class="row between"><div class="brand" style="padding:0"><span class="mark">K</span><b>Kynex</b><em>by QI Spine</em></div><span class="chip" style="padding:7px 12px">{ic("speaker",16)} English ▾</span></div>
  <div class="card hero" style="height:330px;display:flex;align-items:flex-end;padding:24px;border:none">
    <div style="position:absolute;right:-40px;top:-30px;width:260px;height:260px;border-radius:50%;background:radial-gradient(circle,rgba(255,120,0,.35),transparent 65%)"></div>
    <div style="position:absolute;left:50%;top:40px;transform:translateX(-50%);width:120px;height:200px;border-radius:60px 60px 20px 20px;background:linear-gradient(180deg,rgba(0,63,99,.12),rgba(0,63,99,.02));border:1.5px dashed rgba(0,63,99,.25)"></div>
    <div><span class="pill o">Invited by QI Spine Andheri</span><div class="h1" style="margin-top:10px">Move better.<br>Live without pain.</div></div>
  </div>
  <div class="stack"><p class="muted">Your personal recovery programme, guided by your physio and a camera coach that talks you through every move.</p>
  <div class="btn">Get started {ic("chev",18)}</div><div class="btn sec">I already have an account</div>
  <p class="tiny muted" style="text-align:center">{ic("lock",13)} Your data stays in India and is encrypted.</p></div>
</div>''', ["Opens from the SMS/WhatsApp invite link (or the store app).", "Shows which centre invited the patient.", "Language can be switched from the first second, with a speaker icon to hear it."],
    ["Warm cream with a soft orange glow: QI Spine's colours with Oura's calm premium feel.", "One primary button; orange with dark text (passes contrast).", "Trust line about data at the bottom."], chrome="full")

add("P02", "Sign in with mobile number", f'''
<div class="wrap stack" style="gap:22px">
  <div class="iconbtn">{ic("back",18)}</div>
  <div><div class="h1">Enter your mobile number</div><p class="muted" style="margin-top:6px">We'll send you a 6-digit code.</p></div>
  <div class="card row" style="padding:14px 16px;font-size:20px;font-weight:600"><span>🇮🇳 +91</span><span style="color:var(--line)">|</span><span>98200 12345</span></div>
  <div class="card stack" style="gap:10px"><div class="small muted">Enter the code sent to +91 98200 12345</div>
    <div class="row" style="gap:10px">{"".join(f'<div style="flex:1;height:58px;border-radius:14px;border:1.5px solid {"var(--orange)" if k==4 else "var(--line)"};display:grid;place-items:center;font-size:24px;font-weight:600">{d}</div>' for k,d in enumerate("4821  "))}</div>
    <div class="tiny muted">Resend code in 24s</div></div>
  <div class="btn">Verify</div>
  <p class="tiny muted" style="text-align:center">The code fills in automatically on most phones.</p>
</div>''', ["Patients sign in with mobile + one-time code; no password to forget.", "Staff use email + a second step (see the clinic screens)."],
    ["Big digit boxes, auto-fill from SMS.", "Lock-out and timers protect against guessing."], chrome="full")

add("P03", "Consent: two separate tick boxes", f'''
<div class="wrap stack" style="gap:16px">
  <div class="prog"><i class="on"></i><i></i><i></i><i></i></div>
  <div><div class="h1">Before we begin</div><p class="muted" style="margin-top:6px">Please read and agree. You can change your choices any time in Settings.</p></div>
  <div class="card stack" style="gap:14px">
    <div class="row" style="align-items:flex-start"><span style="width:28px;height:28px;border-radius:8px;background:var(--orange);display:grid;place-items:center;color:#0B2233;flex:none">{ic("check",18,2.6)}</span>
      <div><b>Terms and conditions</b> <span class="pill r" style="margin-left:4px">Required</span><p class="small muted" style="margin-top:4px">I accept the <u>Terms and Conditions</u> and <u>Privacy Policy</u>, including recording of my exercise sessions for my physio.</p></div></div>
    <div style="height:1px;background:var(--line)"></div>
    <div class="row" style="align-items:flex-start"><span style="width:28px;height:28px;border-radius:8px;border:2px solid var(--line);flex:none"></span>
      <div><b>AI training consent</b> <span class="pill" style="margin-left:4px">Optional</span><p class="small muted" style="margin-top:4px">I allow my anonymised exercise videos and data to be used to improve Kynex's AI.</p></div></div>
  </div>
  <div class="card row small" style="background:var(--sky);border:none">{ic("lock",18)}<span>Stored in India · encrypted · deleted when you ask. <u>Read the full terms</u></span></div>
  <div class="btn">Continue</div>
</div>''', ["Required: Terms & Privacy (covers session recording).", "Optional, separate: AI training consent, as DPDP requires consent to be specific and free.", "Each consent is stored with the time and the wording version."],
    ["Big tick boxes and plain words; full legal text one tap away.", "Placeholder wording until QI Spine Legal finalises it."], chrome="full")

# ---------------------------------------------------------------- questionnaire
add("P04", "Questionnaire: a conversation, not a form", f'''
<div class="wrap stack" style="gap:14px;height:100%">
  <div class="row between"><div class="iconbtn">{ic("back",18)}</div><span class="small muted"><b style="color:var(--ink)">Step 2 of 6</b> · about 3 min left</span><div class="iconbtn">{ic("speaker",18)}</div></div>
  <div class="prog"><i class="on"></i><i class="on"></i><i></i><i></i><i></i><i></i></div>
  <div class="stack" style="gap:10px;margin-top:6px">
    <div class="kyn"><span class="kav"></span><div class="bubble">Got it: your lower back hurts most. 💛</div></div>
    <div class="kyn"><span class="kav" style="visibility:hidden"></span><div class="bubble"><b>How long has it been troubling you?</b></div></div>
  </div>
  <div class="stack" style="gap:10px;margin-top:auto">
    {"".join(f'<div class="chip {"on" if o=="6 weeks – 3 months" else ""}" style="justify-content:space-between;padding:16px 18px;font-size:16px;border-radius:18px">{o}<span>{ic("check",18) if o=="6 weeks – 3 months" else ""}</span></div>' for o in ["Less than 2 weeks","2 – 6 weeks","6 weeks – 3 months","3 – 12 months","More than a year"])}
  </div>
  <div class="row small muted" style="justify-content:center">{ic("mic",16)} You can also answer by speaking</div>
</div>''', ["Kynex, the guide, asks one question at a time and replies warmly.", "6 short chapters; a progress path and time left keep it feeling quick.", "Read-aloud and voice answers for elderly users."],
    ["Large tap chips (min 56 px), never a scrolling form.", "Adaptive: only questions for the patient's main area appear.", "Target: under 5 minutes for a 60+ patient."], chrome="full")

BODY = '''<svg viewBox="0 0 120 240" width="{w}" height="{h}"><g fill="var(--bg2)" stroke="var(--line)" stroke-width="1.5">
<circle cx="60" cy="22" r="15"/><rect x="40" y="40" width="40" height="78" rx="16"/><rect x="22" y="44" width="15" height="70" rx="7"/><rect x="83" y="44" width="15" height="70" rx="7"/>
<rect x="42" y="114" width="16" height="96" rx="8"/><rect x="62" y="114" width="16" height="96" rx="8"/></g>{glow}</svg>'''


def body(w, h, glow=""):
    return BODY.format(w=w, h=h, glow=glow)


GL = '<circle cx="60" cy="98" r="16" fill="url(#gr)"/><defs><radialGradient id="gr"><stop offset="0" stop-color="#FF7800" stop-opacity=".95"/><stop offset="1" stop-color="#FF7800" stop-opacity="0"/></radialGradient></defs>'
add("P05", "Questionnaire: tap where it hurts", f'''
<div class="wrap stack" style="gap:12px">
  <div class="row between"><div class="iconbtn">{ic("back",18)}</div><span class="small muted"><b style="color:var(--ink)">Step 2 of 6</b></span><div class="iconbtn">{ic("speaker",18)}</div></div>
  <div class="kyn"><span class="kav"></span><div class="bubble"><b>Show me where it hurts.</b> Tap every spot.</div></div>
  <div class="card" style="display:flex;justify-content:space-around;padding:16px 8px">
    <div style="text-align:center">{body(120,240,GL + '<circle cx="51" cy="160" r="9" fill="#FF7800" opacity=".55"/>')}<div class="tiny muted">Back</div></div>
    <div style="text-align:center">{body(120,240)}<div class="tiny muted">Front</div></div>
  </div>
  <div class="chips"><span class="chip on">Lower back ✕</span><span class="chip on">Left thigh ✕</span></div>
  <div class="btn">Done</div>
</div>''', ["Front and back body map; tap to add, tap again to remove.", "Next screen asks which spot bothers them most, which sets the main area."],
    ["Glowing orange marks echo the Recovery Body used later, so the journey starts here.", "Selections also shown as chips for clarity and screen readers."], chrome="full")

FACES = ["😌", "🙂", "😐", "😣", "😖", "😫"]
add("P06", "Questionnaire: pain slider with faces", f'''
<div class="wrap stack" style="gap:16px">
  <div class="row between"><div class="iconbtn">{ic("back",18)}</div><span class="small muted"><b style="color:var(--ink)">Step 2 of 6</b></span><div class="iconbtn">{ic("speaker",18)}</div></div>
  <div class="kyn"><span class="kav"></span><div class="bubble"><b>How much does it hurt right now?</b></div></div>
  <div class="card stack" style="align-items:center;padding:26px 18px;gap:12px">
    <div style="font-size:64px;line-height:1">😣</div><div class="big">6<span class="muted" style="font-size:22px"> /10</span></div><div class="pill w">Moderate</div>
    <div style="width:100%;height:14px;border-radius:10px;background:linear-gradient(90deg,#0F7A4F,#E0B000 50%,#C62828);position:relative;margin-top:10px">
      <span style="position:absolute;left:60%;top:50%;transform:translate(-50%,-50%);width:30px;height:30px;border-radius:50%;background:#fff;border:3px solid #0B2233;box-shadow:0 2px 8px rgba(0,0,0,.25)"></span></div>
    <div class="row between tiny muted" style="width:100%"><span>No pain</span><span>Worst imaginable</span></div>
  </div>
  <div class="kyn"><span class="kav" style="visibility:hidden"></span><div class="bubble small">That sounds tiring. We'll work on it together.</div></div>
  <div class="btn">Next</div>
</div>''', ["0–10 pain scale with faces and colour; the same control is used in every check-in.", "Kynex reacts kindly to the answer."],
    ["Faces + number + word, so nobody has to understand a scale.", "Big drag handle; tapping a face also works."], chrome="full")

add("P07", "Safety check: a red-flag answer", f'''
<div class="wrap stack" style="gap:16px">
  <div class="card stack" style="border:2px solid var(--alert);gap:14px;padding:22px">
    <div class="row"><span style="width:46px;height:46px;border-radius:50%;background:color-mix(in srgb,var(--alert) 14%,transparent);display:grid;place-items:center;color:var(--alert)">{ic("alert",24)}</span><div class="h2">Thank you for telling me</div></div>
    <p>Trouble controlling your bladder or bowels needs a doctor <b>today</b>. Please don't start the exercises yet.</p>
    <div class="card row" style="background:var(--sky);border:none;box-shadow:none">{ic("phone",20)}<div><b>Our team is calling you now</b><div class="small muted">Dr. Anita Rao · QI Spine Andheri</div></div></div>
  </div>
  <div class="btn danger">{ic("phone",18)} Call the clinic</div>
  <div class="btn sec">{ic("phone",18)} Call 112 (emergency)</div>
  <p class="small muted">If it gets worse, stop, rest, and call the emergency helpline 112, an ambulance on 108, or go to the nearest hospital.</p>
</div>''', ["Urgent answers stop the questionnaire at once.", "The clinic is alerted immediately (centre physio, then central team after 60 s).", "'Hold' answers lock exercises until a physio reviews."],
    ["Calm, not alarming: clear red border, plain words, two big call buttons.", "Emergency numbers are always visible."], chrome="full")

add("P08", "Your Life Goal", f'''
<div class="wrap stack" style="gap:14px">
  <div class="row between"><div class="iconbtn">{ic("back",18)}</div><span class="small muted"><b style="color:var(--ink)">Step 6 of 6</b></span><div class="iconbtn">{ic("speaker",18)}</div></div>
  <div class="kyn"><span class="kav"></span><div class="bubble"><b>Now the best part.</b> What's one thing you want to do again without pain?</div></div>
  <div class="grid g2" style="grid-template-columns:1fr 1fr;gap:10px">
    {"".join(f'<div class="card" style="padding:14px;{"border:2px solid var(--orange)" if k==0 else ""}"><div style="font-size:26px">{e}</div><b class="small">{t}</b></div>' for k,(e,t) in enumerate([("👵","Play with my grandchildren"),("✈️","Sit through a long journey"),("🛕","Walk to the temple"),("🏏","Play my sport"),("💼","Work a full day"),("🌙","Sleep through the night")]))}
  </div>
  <div class="card row muted">{ic("mic",18)} Or say it in your own words…</div>
  <div class="btn">This is my goal</div>
</div>''', ["The goal is turned by AI into an illustrated scene behind a door that opens as they recover.", "Free text or voice for any goal."],
    ["Emotional, personal: the reason to keep going.", "Picture cards in a 2-column grid; 3 columns on desktop."], chrome="full")

add("P09", "Questionnaire done", f'''
<div class="wrap stack" style="gap:16px;align-items:stretch">
  <div class="card navyhero" style="height:300px;display:flex;flex-direction:column;justify-content:flex-end;padding:22px;position:relative;overflow:hidden">
    <div style="position:absolute;left:50%;top:26px;transform:translateX(-50%);width:120px;height:180px;border-radius:10px 10px 0 0;background:linear-gradient(180deg,#6b4a2e,#3d2a1a);box-shadow:0 0 60px 14px rgba(255,150,40,.55), inset 0 0 0 4px #2a1c10"></div>
    <div style="position:absolute;left:calc(50% + 40px);top:110px;width:8px;height:8px;border-radius:50%;background:#FFB15C"></div>
    <div><span class="pill o" style="background:rgba(255,138,31,.2);color:#FFB15C">Your Life Goal</span><div class="h2" style="margin-top:8px">Play with my grandchildren</div><p class="small muted">This door opens as you get better.</p></div>
  </div>
  <div class="card stack" style="gap:10px"><div class="row">{ic("check",22,2.4)}<b>All done, Priya!</b></div>
  <p class="muted">Dr. Anita Rao will build your plan. You'll get a message when it's ready, usually within a few hours.</p></div>
  <div class="btn">Set up my camera space</div><div class="btn sec">Go to home</div>
</div>''', ["Celebration + the Life Goal scene appears for the first time (door closed, light glowing through).", "Centre patients wait for the physio's plan; direct patients see a starter plan (see P34)."],
    ["Navy 'premium' card with warm glow: the Oura moment.", "Useful next step: set up the camera space while waiting."], chrome="full")

# ---------------------------------------------------------------- home
def today(theme):
    return f'''
<div class="stack" style="gap:16px">
  <div class="row between"><div><div class="eyebrow">Tuesday, 15 December</div><div class="h1" style="margin-top:4px">Good morning, Priya</div></div><div class="row"><div class="iconbtn">{ic("bell",19)}</div><span class="av d-only" style="background:linear-gradient(135deg,#FFD9B5,#FF7800)"></span></div></div>
  <div class="grid g21">
    <div class="card hero stack" style="gap:14px;padding:22px">
      <div class="row between"><span class="pill o">{ic("play",12,2.4)} Today's session</span><span class="small muted">Chapter 2 · Move freely</span></div>
      <div class="row" style="gap:18px;align-items:center">{ring(.0,104,7,"0/6","EXERCISES",fs=22)}<div><div class="h2">Lower back · Level 2</div><div class="muted small">6 exercises · about 15 min</div><div class="row small" style="margin-top:6px;gap:6px">{ic("cam",15)} Camera coach on</div></div></div>
      <div class="btn">{ic("play",16,2.4)} Start session</div>
    </div>
    <div class="grid" style="gap:14px">
      <div class="card row" style="gap:16px">{ring(.66,74,6,"2/3",fs=17)}<div><b>Weekly goal</b><div class="small muted">One more this week</div><div class="row tiny" style="gap:4px;margin-top:6px">{"".join(f'<span style="width:22px;height:22px;border-radius:50%;display:grid;place-items:center;font-weight:700;background:{"var(--orange)" if d in "MW" else "var(--bg2)"};color:{"#0B2233" if d in "MW" else "var(--muted)"}">{d}</span>' for d in "MTWTFSS")}</div></div></div>
      <div class="grid g2" style="grid-template-columns:1fr 1fr;gap:14px">
        <div class="card"><div class="row" style="gap:6px;color:var(--orangeInk)">{ic("flame",18)}<b>4</b></div><div class="small muted">week streak</div></div>
        <div class="card"><div class="row" style="gap:6px;color:var(--good)">{ic("drop",18)}<b>9</b></div><div class="small muted">pain-free days</div></div>
      </div>
    </div>
  </div>
  <div class="grid g3">
    <div class="card row"><span class="av" style="background:linear-gradient(135deg,#DFEDF8,#003F63)"></span><div style="flex:1"><b>Dr. Anita Rao</b><div class="small muted"><i class="dot on"></i> Online now</div></div><div class="iconbtn">{ic("chat",18)}</div><div class="iconbtn">{ic("video",18)}</div></div>
    <div class="card row"><span class="thumb">{ic("door",22)}</span><div><b>Life Goal 40%</b><div class="small muted">The door is opening</div></div></div>
    <div class="card row d-only"><span class="thumb">{ic("kin",22)}</span><div><b>Rahul cheered you 👏</b><div class="small muted">Son · 2 h ago</div></div></div>
  </div>
</div>'''


add("P10", "Today (light)", today("light"), ["One main action: start today's session.", "Weekly goal (3 a week), week streak and pain-free days.", "Physio one tap away: chat or video.", "Life Goal progress and Kin cheers."],
    ["Oura-style thin rings and light numbers; Hinge-style single clear CTA.", "Desktop/tablet: side navigation and a 2-column grid; phone: bottom tabs."], tab="Today")
add("P11", "Today (dark)", today("dark"), ["Same screen in dark mode (automatic at night, or chosen in Settings)."],
    ["Deep navy-black with a warm orange glow: the premium Oura look management liked.", "Orange shifts to a lighter tone in dark mode to stay readable."], tab="Today", theme="dark")

EXS = [("Pelvic tilt", "2 × 10 · hold 3 s", "Floor · side-on"), ("Cat–cow", "2 × 10", "Floor · side-on"), ("Glute bridge", "2 × 10", "Floor · side-on"),
       ("Bird dog", "2 × 6 each side", "Floor · side-on"), ("Standing back extension", "2 × 8", "Standing · side-on"), ("Belly breathing", "2 min", "Sitting · front")]
add("P12", "Today's session plan", f'''
<div class="stack" style="gap:14px">
  <div class="row"><div class="iconbtn">{ic("back",18)}</div><div><div class="h2">Lower back · Level 2</div><div class="small muted">6 exercises · 15 min · set by Dr. Anita Rao</div></div></div>
  <div class="grid g21">
    <div class="card" style="padding:8px 16px">{"".join(f'<div class="li"><span class="thumb" style="font-weight:800">{k+1}</span><div style="flex:1"><b>{n}</b><div class="small muted">{d} · {p}</div></div><span class="muted">{ic("info",18)}</span></div>' for k,(n,d,p) in enumerate(EXS))}</div>
    <div class="stack">
      <div class="card stack" style="gap:8px"><b>You'll need</b><div class="chips"><span class="chip">Yoga mat</span><span class="chip">Phone stand or books</span><span class="chip">2 m of space</span></div></div>
      <div class="card row between"><div><b>Camera coach</b><div class="small muted">Counts reps and checks form</div></div><span style="width:46px;height:28px;border-radius:20px;background:var(--orange);position:relative"><i style="position:absolute;right:3px;top:3px;width:22px;height:22px;border-radius:50%;background:#fff"></i></span></div>
      <div class="card row between"><div><b>Let Kin watch live</b><div class="small muted">Rahul (son)</div></div><span style="width:46px;height:28px;border-radius:20px;background:var(--line);position:relative"><i style="position:absolute;left:3px;top:3px;width:22px;height:22px;border-radius:50%;background:#fff"></i></span></div>
      <div class="btn">{ic("play",16,2.4)} Start</div>
    </div>
  </div>
</div>''', ["Every exercise, its dose and position before starting; tap ⓘ for the exercise info sheet (P31).", "Camera on/off and live-watch for Kin are set per session."],
    ["Equipment as chips, so patients prepare once.", "Floor exercises grouped so they don't get up and down."], tab="Today")

# ---------------------------------------------------------------- camera
add("P13", "Camera setup: placement, tilt and volume", f'''
<div class="cam"></div>
<div style="position:absolute;inset:0;display:flex;flex-direction:column;padding:56px 20px 28px;color:#F7F5EF">
  <div class="row between"><div class="iconbtn" style="background:rgba(255,255,255,.12);border:none;color:#fff">{ic("x",18)}</div><span class="glass" style="padding:8px 14px;font-weight:700;font-size:14px">Step 2 of 3 · Place your phone</span><div class="iconbtn" style="background:rgba(255,255,255,.12);border:none;color:#fff">{ic("speaker",18)}</div></div>
  <div style="flex:1;position:relative">
    <div style="position:absolute;left:50%;top:6%;transform:translateX(-50%);width:44%;max-width:300px;height:84%;border:3px dashed rgba(76,195,138,.9);border-radius:120px 120px 24px 24px"></div>
    <svg viewBox="0 0 100 100" style="position:absolute;left:50%;top:12%;transform:translateX(-50%);height:72%" preserveAspectRatio="xMidYMid meet"><g stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round"><circle cx="50" cy="10" r="6"/><path d="M50 16v34M50 50l-9 44M50 50l9 44M50 24l-14 18M50 24l14 18"/></g></svg>
  </div>
  <div class="glass stack" style="padding:18px;gap:12px">
    <div class="row" style="gap:14px"><span style="width:52px;height:52px;border-radius:50%;background:#0F7A4F;display:grid;place-items:center">{ic("check",28,3)}</span><div><b style="font-size:18px">Perfect, you're in place</b><div class="small" style="opacity:.8">Tilt ✓ · Whole body ✓ · Volume ✓</div></div></div>
    <div class="row small" style="opacity:.85;gap:6px">{ic("info",15)} Phone on the floor against books, about 2 m away. Side-on for this exercise.</div>
    <div class="btn">Begin</div>
  </div>
</div>''', ["3 quick checks: phone tilt (uses the phone's tilt sensor), the placement box, and a volume test.", "The box matches the exercise: whole body, upper body only, or floor side-on."],
    ["Voice explains everything, so the patient never needs to read from 2 m away.", "Green dashed box turns solid green when they're in place."], chrome="full", theme="dark")

add("P14", "Live session: giant cues, voice first", f'''
<div class="cam"></div>
<div style="position:absolute;inset:0;box-shadow:inset 0 0 0 10px rgba(76,195,138,.85), inset 0 0 120px rgba(76,195,138,.35)"></div>
<svg viewBox="0 0 100 100" style="position:absolute;left:0;right:0;top:34%;height:46%;width:100%;opacity:.85" preserveAspectRatio="xMidYMid meet"><g stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round"><path d="M28 70h44"/><circle cx="30" cy="60" r="4"/><path d="M34 62l22 4 10 -14 6 18"/></g><g fill="#7FD1C2"><circle cx="34" cy="62" r="1.8"/><circle cx="56" cy="66" r="1.8"/><circle cx="66" cy="52" r="1.8"/><circle cx="72" cy="70" r="1.8"/></g></svg>
<div style="position:absolute;inset:0;display:flex;flex-direction:column;padding:52px 18px 24px;color:#F7F5EF">
  <div class="row between"><span class="glass" style="padding:8px 14px;font-weight:700">Glute bridge · Set 1 of 2</span><div class="iconbtn" style="background:rgba(255,255,255,.12);border:none;color:#fff">{ic("pause",18)}</div></div>
  <div style="flex:1;display:flex;align-items:flex-start;justify-content:center;padding-top:8px"><div style="text-align:center"><div style="font-size:150px;font-weight:200;line-height:1;text-shadow:0 6px 30px rgba(0,0,0,.45)">7</div><div style="font-size:15px;font-weight:700;opacity:.8;letter-spacing:.1em">OF 10</div></div></div>
  <div class="glass row" style="padding:14px 18px;gap:12px;border-color:rgba(76,195,138,.6)"><span style="width:40px;height:40px;border-radius:50%;background:#0F7A4F;display:grid;place-items:center">{ic("star",20)}</span><b style="font-size:17px">Strong bridge, great line.</b></div>
  <div class="row" style="gap:10px;margin-top:12px"><div class="btn sec" style="flex:1;color:#fff;border-color:rgba(255,255,255,.3)">Tap to count</div><div class="btn danger" style="flex:1">It hurts</div></div>
</div>''', ["The rep number fills the screen; the whole edge glows green for a good rep and orange for 'fix this'.", "Praise for good form (not only corrections), spoken and shown.", "'It hurts' and 'Tap to count' always available."],
    ["Readable from 2 m: one number, one colour, one short line.", "Frosted-glass panels over the camera (premium finish)."], chrome="full", theme="dark")

add("P15", "Pain noticed: 'Alert my clinic?'", f'''
<div class="cam" style="filter:blur(2px)"></div><div style="position:absolute;inset:0;background:rgba(10,26,38,.55)"></div>
<div style="position:absolute;inset:0;box-shadow:inset 0 0 0 10px rgba(255,138,31,.9), inset 0 0 140px rgba(255,138,31,.35)"></div>
<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:24px">
  <div class="card stack" style="max-width:460px;width:100%;padding:26px;gap:14px;background:#13293A;color:#EDEBE7;border:1px solid rgba(255,255,255,.1)">
    <span style="width:56px;height:56px;border-radius:50%;background:rgba(255,138,31,.18);display:grid;place-items:center;color:#FFB15C">{ic("care",28)}</span>
    <div class="h2">Looks like that hurt</div>
    <p style="opacity:.85">I noticed you held your lower back and stopped mid-rep. Do you want me to alert your clinic? A physio will call you right away.</p>
    <div class="btn">Yes, alert my clinic</div>
    <div class="btn sec" style="color:#EDEBE7;border-color:rgba(255,255,255,.2)">I'm okay, continue</div>
    <p class="tiny" style="opacity:.7">Severe pain? Stop, rest, and call 112 or an ambulance on 108.</p>
  </div>
</div>''', ["Triggered by: a hand to the sore area and holding it, a sudden stop mid-rep, reps getting much smaller, shaking, the 'It hurts' button, or saying 'pain'.", "The session pauses; the patient decides."],
    ["The screen edge glows orange; the camera view blurs so the message stands out.", "Also spoken aloud (voice line V24)."], chrome="full", theme="dark")

add("P16", "Connecting to a physio", f'''
<div class="stack" style="height:100%;align-items:center;justify-content:center;gap:18px;text-align:center">
  <div style="position:relative;width:170px;height:170px;display:grid;place-items:center">
    <span style="position:absolute;inset:0;border-radius:50%;border:2px solid rgba(255,138,31,.35)"></span><span style="position:absolute;inset:18px;border-radius:50%;border:2px solid rgba(255,138,31,.55)"></span>
    <span class="av" style="width:100px;height:100px;background:linear-gradient(135deg,#DFEDF8,#003F63)"></span></div>
  <div><div class="h2">Connecting you to Dr. Anita Rao</div><p class="muted" style="margin-top:6px">QI Spine Andheri · video call</p></div>
  <div class="card small stack" style="text-align:left;gap:8px;width:100%;max-width:440px">
    <div class="row">{ic("check",16,2.6)} Alert sent to your centre physio</div>
    <div class="row muted">{ic("users",16)} If she can't answer in 60 s, our central team will</div>
    <div class="row muted">{ic("phone",16)} If video doesn't connect, we'll call your phone</div>
  </div>
  <p class="small muted">Please stop and rest while you wait.</p>
  <div class="btn sec" style="width:100%;max-width:440px">Cancel</div>
</div>''', ["Escalation: centre physio first → central team after 60 s → in-app video call → normal phone call if no answer.", "Outside 8am–8pm: shows the emergency message instead."],
    ["Shows the patient exactly what happens next, which reduces anxiety.", "Pulsing rings = calm waiting animation."], chrome="full", theme="dark")

add("P17", "Check-in after the session", f'''
<div class="wrap stack" style="gap:16px">
  <div class="h1">How did that feel?</div>
  <div class="grid g2" style="grid-template-columns:1fr 1fr;gap:10px">
    {"".join(f'<div class="card" style="text-align:center;padding:18px;{"border:2px solid var(--orange)" if t=="Just right" else ""}"><div style="font-size:34px">{e}</div><b>{t}</b></div>' for e,t in [("😌","Too easy"),("🙂","Just right"),("😓","Too hard"),("😣","Painful")])}
  </div>
  <div class="card stack" style="gap:10px"><b>Pain right now</b>
    <div class="row" style="gap:6px">{"".join(f'<span style="flex:1;height:44px;border-radius:12px;display:grid;place-items:center;font-weight:700;background:{"var(--orange)" if n==3 else "var(--bg2)"};color:{"#0B2233" if n==3 else "var(--muted)"}">{n}</span>' for n in range(0,11))}</div>
    <div class="row between tiny muted"><span>No pain</span><span>Worst</span></div></div>
  <div class="card row small" style="background:var(--sky);border:none">{ic("chart",18)} Before the session you said 5. <b>Now 3: down 2.</b></div>
  <div class="btn">See my summary</div>
</div>''', ["One-tap difficulty rating and pain now; these move the patient between levels.", "Shows the change from before the session."],
    ["4 big face cards; no typing.", "A positive comparison line when pain drops."], chrome="full")

add("P18", "Session summary: Form Mastery & personal best", f'''
<div class="wrap stack" style="gap:14px">
  <div class="card navyhero stack" style="gap:12px;padding:22px;text-align:center;align-items:center">
    <div class="eyebrow" style="color:#FFB15C">Session complete</div>{ring(1,120,8,"6/6","EXERCISES",color="#FF8A1F",track="rgba(255,255,255,.15)",fs=28,ink="#F7F5EF")}
    <div class="h2">Great work, Priya!</div><div class="small muted">15 min · 112 reps · pain 5 → 3</div></div>
  <div class="card stack" style="gap:10px"><div class="row between"><b>{ic("award",18)} Form Mastery</b><span class="pill o">Level up!</span></div>
    {"".join(f'<div class="row between small"><span>{n}</span><span class="row" style="gap:4px">{"".join(f"<i style={chr(39)}width:16px;height:16px;border-radius:50%;display:inline-block;background:{c}{chr(39)}></i>" for c in cs)} <b style="margin-left:4px">{lv}</b></span></div>' for n,cs,lv in [("Glute bridge",["#CD7F32","#C0C0C0","var(--line)"],"Silver"),("Cat–cow",["#CD7F32","#C0C0C0","#E5B53A"],"Gold"),("Bird dog",["#CD7F32","var(--line)","var(--line)"],"Bronze")])}</div>
  <div class="card row" style="gap:14px"><span class="thumb" style="background:linear-gradient(135deg,#FFD9B5,#FF7800);color:#0B2233">{ic("star",22)}</span><div><b>New personal best</b><div class="small muted">Your forward bend is 12° deeper than week 1</div></div></div>
  <div class="btn">Done</div>
</div>''', ["Celebrates first, then shows Form Mastery (bronze → silver → gold per exercise, from camera form quality) and personal bests.", "The physio sees the same summary."],
    ["Navy premium ring with orange fill; medals in real metal tones.", "Short, scannable, no charts here."], chrome="full")

# ---------------------------------------------------------------- progress
add("P19", "Progress: chapters, pain trend, pain-free days", f'''
<div class="stack" style="gap:14px">
  <div class="row between"><div class="h1">Your recovery</div><div class="seg d-only" style="width:260px"><span class="on">Weeks</span><span>Months</span></div></div>
  <div class="card stack" style="gap:12px"><div class="row between"><b>Chapter 2 of 4 · Move freely</b><span class="small muted">Week 3 of 8</span></div>
    <div class="row" style="gap:6px">{"".join(f'<div style="flex:1"><div class="bar"><i style="width:{w}%"></i></div><div class="tiny muted" style="margin-top:5px">{n}</div></div>' for n,w in [("Calm the pain",100),("Move freely",45),("Get strong",0),("Stay strong",0)])}</div></div>
  <div class="grid g21">
    <div class="card"><div class="row between"><b>Pain</b><span class="pill g">↓ 4 points</span></div>
      <svg viewBox="0 0 300 120" width="100%" height="140"><g stroke="var(--line)"><line x1="0" y1="20" x2="300" y2="20"/><line x1="0" y1="60" x2="300" y2="60"/><line x1="0" y1="100" x2="300" y2="100"/></g>
      <polyline points="10,28 50,36 90,44 130,58 170,62 210,74 250,82 290,88" fill="none" stroke="var(--orange)" stroke-width="3" stroke-linejoin="round"/>{"".join(f'<circle cx="{x}" cy="{y}" r="4.5" fill="var(--card)" stroke="var(--orange)" stroke-width="2.5"/>' for x,y in [(10,28),(130,58),(290,88)])}</svg>
      <div class="row between tiny muted"><span>Week 1 · 7/10</span><span>Today · 3/10</span></div></div>
    <div class="grid" style="gap:14px">
      <div class="card row" style="gap:14px"><span class="big" style="font-size:44px;color:var(--good)">9</span><div><b>Pain-free days</b><div class="small muted">Only ever goes up</div></div></div>
      <div class="card row" style="gap:14px">{ring(.72,64,6,"72",fs=16)}<div><b>Function score</b><div class="small muted">Up from 40 in week 1</div></div></div>
    </div>
  </div>
  <div class="grid g2"><div class="card row"><span class="thumb">{ic("body",22)}</span><div style="flex:1"><b>Recovery Body</b><div class="small muted">Lower back is cooling down</div></div>{ic("chev",18)}</div>
  <div class="card row"><span class="thumb">{ic("door",22)}</span><div style="flex:1"><b>Life Goal · 40%</b><div class="small muted">The door is half open</div></div>{ic("chev",18)}</div></div>
</div>''', ["QI Spine's programme as 4 chapters: Calm the pain → Move freely → Get strong → Stay strong.", "Pain trend since joining, pain-free days, function score."],
    ["One trend chart, three numbers: Oura's clarity.", "Positive framing: counters that only go up."], tab="Progress")

RB = '''<svg viewBox="0 0 160 300" width="{w}" height="{h}"><defs>
<radialGradient id="g1"><stop offset="0" stop-color="#FFE7A3"/><stop offset=".5" stop-color="#FFB15C" stop-opacity=".7"/><stop offset="1" stop-color="#FFB15C" stop-opacity="0"/></radialGradient>
<radialGradient id="g2"><stop offset="0" stop-color="#FF7A3D"/><stop offset="1" stop-color="#FF4D2E" stop-opacity="0"/></radialGradient>
<linearGradient id="bd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF3D6" stop-opacity=".95"/><stop offset="1" stop-color="#FFD27A" stop-opacity=".6"/></linearGradient></defs>
<ellipse cx="80" cy="150" rx="78" ry="150" fill="url(#g1)" opacity=".35"/>
<g fill="url(#bd)"><circle cx="80" cy="30" r="19"/><rect x="54" y="54" width="52" height="98" rx="22"/><rect x="31" y="58" width="19" height="90" rx="9.5"/><rect x="110" y="58" width="19" height="90" rx="9.5"/><rect x="57" y="146" width="21" height="124" rx="10.5"/><rect x="82" y="146" width="21" height="124" rx="10.5"/></g>
<circle cx="80" cy="126" r="26" fill="url(#g2)" opacity=".8"/>{sp}</svg>'''
SP = "".join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#FFF6D8"/>' for x, y, r in [(30, 40, 1.6), (130, 70, 2), (20, 160, 1.4), (140, 200, 1.8), (110, 20, 1.3), (45, 250, 1.6)])
add("P20", "Recovery Body", f'''
<div class="stack" style="gap:14px;height:100%">
  <div class="row"><div class="iconbtn" style="background:rgba(255,255,255,.08);border:none">{ic("back",18)}</div><div class="h2">Recovery Body</div></div>
  <div class="grid g12" style="flex:1">
    <div class="card navyhero stack" style="align-items:center;justify-content:center;padding:20px">{RB.format(w=180,h=330,sp=SP)}</div>
    <div class="stack">
      <div class="card"><div class="row between"><b>Lower back</b><span class="pill o">Cooling · stage 3 of 5</span></div><div class="bar" style="margin-top:12px;background:linear-gradient(90deg,#FF4D2E,#FFB15C,#FFE7A3)"><i style="width:60%;background:transparent;box-shadow:inset -3px 0 0 #fff"></i></div><div class="row between tiny muted" style="margin-top:6px"><span>Painful</span><span>Radiant</span></div></div>
      <div class="card small muted">As your pain scores improve, the glow cools from red through amber to gold, and finally your whole body radiates light.</div>
    </div>
  </div>
</div>''', ["The body glows red-orange where it hurts and slowly turns radiant gold as pain improves (from check-in scores).", "Each painful area has 5 stages."],
    ["'Royal and radiant' finish: soft light, sparkles, halo.", "Final renders by a designer from the brief in the prompts document."], tab="Progress", theme="dark")

add("P21", "Life Goal unlocking", f'''
<div class="stack" style="gap:14px">
  <div class="row"><div class="iconbtn">{ic("back",18)}</div><div class="h2">Your Life Goal</div></div>
  <div class="grid g21">
    <div class="card" style="height:360px;padding:0;overflow:hidden;position:relative;background:linear-gradient(180deg,#FFE3C2,#F6C38E 60%,#E79A55)">
      <div style="position:absolute;inset:0;background:radial-gradient(60% 50% at 60% 45%,rgba(255,255,255,.75),transparent 70%)"></div>
      <div style="position:absolute;left:18%;top:10%;width:46%;height:80%;background:linear-gradient(180deg,#7a5434,#4a3220);transform:perspective(500px) rotateY(-48deg);transform-origin:left;box-shadow:inset 0 0 0 5px #3a2614"></div>
      <div style="position:absolute;right:12%;bottom:18%;width:90px;height:110px;border-radius:45px 45px 10px 10px;background:rgba(0,63,99,.35)"></div><div style="position:absolute;right:30%;bottom:18%;width:50px;height:70px;border-radius:25px 25px 8px 8px;background:rgba(0,63,99,.3)"></div>
      <span class="pill o" style="position:absolute;left:16px;top:16px;background:rgba(255,255,255,.85)">AI scene · stage 3 of 5</span>
    </div>
    <div class="stack"><div class="card stack" style="gap:8px"><div class="eyebrow">Your goal</div><div class="h2">Play with my grandchildren</div><div class="bar"><i style="width:40%"></i></div><div class="small muted">40% · the door is half open</div></div>
      <div class="card small stack" style="gap:8px"><b>What opens the door</b><div class="row">{ic("check",16,2.6)} Sessions done (12 of 24)</div><div class="row">{ic("check",16,2.6)} Pain down 4 points</div><div class="row muted">{ic("lock",16)} Physio confirms you can sit on the floor</div></div></div>
  </div>
</div>''', ["The AI turns the patient's own goal into an illustrated scene behind a door.", "5 stages; sessions, pain improvement and the physio's confirmation open it."],
    ["Warm painterly style in QI Spine tones; faces never shown.", "The final stage is shared with Kin and on the certificate."], tab="Progress")

add("P22", "Achievements & badges", f'''
<div class="stack" style="gap:14px">
  <div class="h1">Achievements</div>
  <div class="grid g3">
    {"".join(f'<div class="card stack" style="align-items:center;text-align:center;gap:8px;{"" if on else "opacity:.45"}"><span style="width:64px;height:64px;border-radius:50%;display:grid;place-items:center;background:{bg};color:#0B2233">{ic(i,30)}</span><b class="small">{t}</b><span class="tiny muted">{d}</span></div>' for i,t,d,bg,on in [("play","First session","Done on 1 Dec","linear-gradient(135deg,#FFD9B5,#FF7800)",1),("flame","4-week streak","Keep it going","linear-gradient(135deg,#FFE7A3,#FF8A1F)",1),("star","100 reps","Done","linear-gradient(135deg,#DFEDF8,#7FB2D6)",1),("award","First gold form","Cat–cow","linear-gradient(135deg,#FFF0B3,#E5B53A)",1),("drop","10 pain-free days","1 to go","var(--bg2)",0),("kin","Kin challenge won","With Rahul","linear-gradient(135deg,#DFF4E8,#4CC38A)",1)])}
  </div>
  <div class="card row between"><div><b>Kin challenge</b><div class="small muted">Rahul: "3 sessions this week and I'll cook your favourite dinner 🍲"</div></div><span class="pill o">2 / 3</span></div>
</div>''', ["Badges for real effort: first session, streaks, reps, gold form, pain-free days, Kin challenges."],
    ["Colourful medal tokens; locked ones faded, never hidden.", "Kin challenges add a personal, family reward."], tab="Progress")

# ---------------------------------------------------------------- care
add("P23", "Care: your team, chats and visits", f'''
<div class="stack" style="gap:14px">
  <div class="row between"><div class="h1">Your care team</div><span class="pill g"><i class="dot on"></i> Physios online 8am–8pm</span></div>
  <div class="grid g2">
    {"".join(f'<div class="card stack" style="gap:12px"><div class="row"><span class="av" style="width:52px;height:52px;background:{g}"></span><div><b>{n}</b><div class="small muted">{r}</div></div></div><div class="row" style="gap:8px"><div class="btn sec sm" style="flex:1">{ic("chat",16)} Message</div><div class="btn sm" style="flex:1">{ic("video",16)} Video call</div></div></div>' for n,r,g in [("Dr. Anita Rao","Your physio · QI Spine Andheri","linear-gradient(135deg,#DFEDF8,#003F63)"),("Kynex care team","Central physio team · replies in minutes","linear-gradient(135deg,#FFD9B5,#FF7800)")])}
  </div>
  <div class="grid g2">
    <div class="card"><b>Upcoming</b><div class="li"><span class="thumb">{ic("video",20)}</span><div style="flex:1"><b>Review video visit</b><div class="small muted">Fri 18 Dec · 11:00 · 30 min</div></div><span class="pill">Included</span></div></div>
    <div class="card"><b>Recent messages</b><div class="li"><span class="av" style="background:linear-gradient(135deg,#DFEDF8,#003F63)"></span><div style="flex:1"><b class="small">Dr. Anita Rao</b><div class="small muted">Lovely bridges today! I've moved you to…</div></div><span class="tiny muted">9:42</span></div></div>
  </div>
</div>''', ["The centre physio and the central Kynex team, each one tap from chat or video.", "Visits included in the plan are shown as 'Included'."],
    ["Online hours stated clearly; replies in minutes, not days.", "Human faces make the care feel real."], tab="Care")

add("P24", "Chat with the physio", f'''
<div class="stack" style="height:100%;gap:10px">
  <div class="row" style="padding-bottom:10px;border-bottom:1px solid var(--line)"><div class="iconbtn p-only">{ic("back",18)}</div><span class="av" style="background:linear-gradient(135deg,#DFEDF8,#003F63)"></span><div style="flex:1"><b>Dr. Anita Rao</b><div class="tiny muted"><i class="dot on"></i> Online · usually replies in 3 min</div></div><div class="iconbtn">{ic("video",18)}</div></div>
  <div class="stack" style="gap:10px;flex:1">
    <div class="bubble">Lovely bridges today, Priya! Your hips were level on every rep. 👏</div>
    <div class="bubble me">Thank you! The bird dog still feels wobbly on the left.</div>
    <div class="bubble">That's normal. I've made it easier: legs only this week. Watch the 20-second tip 👇</div>
    <div class="card row small" style="max-width:82%;padding:10px"><span class="thumb" style="width:44px;height:44px">{ic("play",18)}</span><div><b>Bird dog: legs only</b><div class="tiny muted">Plan updated · 0:20</div></div></div>
  </div>
  <div class="row" style="gap:8px"><div class="card row muted small" style="flex:1;padding:12px 16px;border-radius:999px">Type a message…</div><div class="iconbtn">{ic("mic",18)}</div><div class="iconbtn" style="background:var(--orange);border:none;color:#0B2233">{ic("send",18)}</div></div>
</div>''', ["Real-time chat with photos, videos, voice notes; the physio can attach a plan change.", "Expected reply time shown up front."],
    ["Navy bubbles for the patient, white for the physio.", "Voice-note button for elderly users."], tab="Care")

add("P25", "Video visit (in the app)", f'''
<div style="position:absolute;inset:0;background:linear-gradient(160deg,#2e4656,#14222c)"></div>
<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center"><span class="av" style="width:150px;height:150px;background:linear-gradient(135deg,#DFEDF8,#003F63);opacity:.9"></span></div>
<div style="position:absolute;right:18px;top:60px;width:110px;height:150px;border-radius:16px;background:linear-gradient(160deg,#5b4a3e,#2b221c);border:2px solid rgba(255,255,255,.3)"></div>
<div style="position:absolute;left:18px;top:60px;color:#fff" class="glass"><div style="padding:10px 14px"><b>Dr. Anita Rao</b><div class="tiny" style="opacity:.8">Review visit · 12:41</div></div></div>
<div style="position:absolute;left:0;right:0;bottom:30px;display:flex;justify-content:center;gap:14px">{"".join(f'<span style="width:58px;height:58px;border-radius:50%;display:grid;place-items:center;background:{b};color:#fff">{ic(i,24)}</span>' for i,b in [("mic","rgba(255,255,255,.18)"),("cam","rgba(255,255,255,.18)"),("chat","rgba(255,255,255,.18)"),("phone","#C62828")])}</div>''',
    ["In-app video through a ready-made video service (data kept in India); no Meet/Zoom links.", "Physio can ask the patient to show a movement; notes are saved after the call."],
    ["Full-bleed video, frosted name tag, large round controls."], chrome="full", theme="dark")

add("P26", "Book a video visit", f'''
<div class="wrap stack" style="gap:14px">
  <div class="row"><div class="iconbtn">{ic("back",18)}</div><div class="h2">Book a video visit</div></div>
  <div class="card stack" style="gap:6px;background:var(--sky);border:none"><b>Included in your plan</b><div class="small muted">2 of 4 review visits left · 30 minutes each</div></div>
  <div class="row" style="gap:8px">{"".join(f'<div class="card" style="flex:1;text-align:center;padding:10px 0;{"background:#003F63;color:#F7F5EF;border:none" if d=="17" else ""}"><div class="tiny" style="opacity:.7">{w}</div><b style="font-size:18px">{d}</b></div>' for w,d in [("MON","14"),("TUE","15"),("WED","16"),("THU","17"),("FRI","18")])}</div>
  <div class="grid g3" style="grid-template-columns:1fr 1fr 1fr;gap:8px">{"".join(f'<div class="chip {"on" if t=="11:00" else ""}" style="justify-content:center;padding:14px 0">{t}</div>' for t in ["9:00","10:00","11:00","12:30","4:00","6:30"])}</div>
  <div class="btn">Book Thu 17 Dec · 11:00</div>
  <p class="tiny muted" style="text-align:center">Reminders by WhatsApp and the app.</p>
</div>''', ["Visits included in the plan; patient chooses a slot with their physio (or the central team)."],
    ["Navy selected day, orange selected time: one choice at a time."], chrome="full")

# ---------------------------------------------------------------- kin
add("P27", "Kynex Kin: your family circle", f'''
<div class="stack" style="gap:14px">
  <div class="row between"><div><div class="h1">Kynex Kin</div><div class="muted small">People who cheer you on. You decide what they see.</div></div><div class="btn sm d-only">{ic("plus",16)} Add family member</div></div>
  <div class="grid g2">
    {"".join(f'<div class="card stack" style="gap:10px"><div class="row"><span class="av" style="width:48px;height:48px;background:{g}"></span><div style="flex:1"><b>{n}</b><div class="small muted">{r}</div></div><span class="pill {pc}">{st}</span></div><div class="small muted">{d}</div></div>' for n,r,g,st,pc,d in [("Rahul","Son","linear-gradient(135deg,#DFEDF8,#7FB2D6)","Can view","g","Sees progress and summaries · can watch live when you allow"),("Meera","Daughter-in-law","linear-gradient(135deg,#FFD9B5,#FF8A1F)","Waiting for you","o","Entered her code · approve to give access")])}
  </div>
  <div class="card stack" style="gap:8px"><b>What Kin can see</b>{"".join(f'<div class="row between small"><span>{t}</span><span style="width:42px;height:26px;border-radius:20px;background:{"var(--orange)" if on else "var(--line)"};position:relative"><i style="position:absolute;{"right" if on else "left"}:3px;top:3px;width:20px;height:20px;border-radius:50%;background:#fff"></i></span></div>' for t,on in [("Progress & streaks",1),("Session summaries",1),("Watch live (ask each session)",1),("Pain scores",0)])}</div>
  <div class="btn p-only">{ic("plus",16)} Add family member</div>
</div>''', ["Patient adds kin → kin enters an OTP → the patient approves (the extra security layer) → access can be removed any time.", "Patient chooses exactly what Kin can see."],
    ["Status pills make the approval step obvious.", "Name 'Kynex Kin' is a working name."], tab="Kin")

add("P28", "Approve a Kin member", f'''
<div class="wrap stack" style="gap:16px">
  <div class="card stack" style="align-items:center;text-align:center;gap:12px;padding:26px"><span class="av" style="width:84px;height:84px;background:linear-gradient(135deg,#FFD9B5,#FF8A1F)"></span>
    <div class="h2">Allow Meera (daughter-in-law) to see your progress?</div>
    <p class="small muted">She entered the code sent to +91 98xxx x4410 at 10:24 today.</p></div>
  <div class="card small stack" style="gap:8px"><div class="row">{ic("check",16,2.6)} Progress, streaks and summaries</div><div class="row">{ic("check",16,2.6)} Watch live when you allow</div><div class="row muted">{ic("x",16)} Not your pain scores or chats</div></div>
  <div class="btn">Allow</div><div class="btn sec">Don't allow</div>
  <p class="tiny muted" style="text-align:center">Sent by mistake? Tap 'Don't allow' and nothing is shared.</p>
</div>''', ["The final security step: even with the right code, nothing is shared until the patient taps Allow."],
    ["Shows exactly what will and won't be shared."], chrome="full")

add("P29", "Kin viewer mode (what family sees)", f'''
<div class="stack" style="gap:14px">
  <div class="row between"><div><div class="eyebrow">Viewing as Rahul</div><div class="h1">Mum's recovery</div></div><span class="pill r" style="font-size:13px">● LIVE</span></div>
  <div class="grid g21">
    <div class="card" style="height:300px;padding:0;overflow:hidden;position:relative"><div class="cam"></div>
      <div style="position:absolute;left:14px;top:14px" class="glass"><div style="padding:8px 12px;font-size:13px"><b>Glute bridge</b> · rep 7 of 10</div></div>
      <div style="position:absolute;left:0;right:0;bottom:14px;display:flex;justify-content:center;gap:10px">{"".join(f'<span class="glass" style="padding:10px 16px;font-size:20px">{e}</span>' for e in ["👏","💪","❤️","🔥"])}</div></div>
    <div class="stack">
      <div class="card row" style="gap:14px">{ring(.66,70,6,"2/3",fs=16)}<div><b>Weekly goal</b><div class="small muted">4-week streak 🔥</div></div></div>
      <div class="card stack" style="gap:8px"><b>Kin challenge</b><div class="small muted">3 sessions this week → your favourite dinner 🍲</div><div class="bar"><i style="width:66%"></i></div></div>
      <div class="btn">{ic("video",16)} Send a video message</div>
    </div>
  </div>
</div>''', ["Family see progress, can cheer live with one tap, send video messages and set Kin challenges.", "Live view only when the patient switched it on for that session."],
    ["Reactions float onto the patient's screen during the session.", "Same app, simple 'viewer' mode."], tab="Kin")

# ---------------------------------------------------------------- learn & info
add("P30", "Learn", f'''
<div class="stack" style="gap:14px">
  <div class="h1">Learn</div>
  <div class="chips"><span class="chip on">For you</span><span class="chip">Lower back</span><span class="chip">Sleep</span><span class="chip">Posture</span><span class="chip d-only">Breathing</span></div>
  <div class="grid g21">
    <div class="card" style="padding:0;overflow:hidden"><div style="height:170px;background:linear-gradient(135deg,#FFD9B5,#DFEDF8)"></div><div style="padding:16px"><span class="pill">5 min read</span><div class="h2" style="margin-top:8px">Why does my back hurt?</div><div class="small muted">What's really going on, and why movement helps.</div></div></div>
    <div class="card" style="padding:6px 16px">{"".join(f'<div class="li"><span class="thumb">{ic(i,20)}</span><div><b class="small">{t}</b><div class="tiny muted">{m}</div></div></div>' for i,t,m in [("play","What happens if I do the wrong form?","Video · 2 min"),("book","Sitting at work with back pain","Article · 4 min"),("drop","Belly breathing for flare-ups","Audio · 3 min"),("book","Sleeping positions that help","Article · 3 min")])}</div>
  </div>
</div>''', ["Articles, short videos and audio for the patient's condition; assigned with the plan.", "AI-drafted, physio-checked, in all 8 languages."],
    ["Editorial card + compact list: Hinge-style simplicity."], tab="Learn")

add("P31", "Exercise info sheet", f'''
<div class="wrap stack" style="gap:12px">
  <div class="card" style="height:220px;padding:0;overflow:hidden;position:relative;background:linear-gradient(135deg,#ECEADF,#DFEDF8)"><span class="pill o" style="position:absolute;left:14px;top:14px">{ic("play",12,2.4)} Demo video</span></div>
  <div><div class="h2">Glute bridge</div><div class="small muted">Strengthens the buttocks that support your back</div></div>
  <div class="card small stack" style="gap:6px">{"".join(f'<div class="row" style="align-items:flex-start"><b style="color:var(--orangeInk);width:18px">{k}</b><span>{s}</span></div>' for k,s in enumerate(["Lie on your back, knees bent, feet flat.","Squeeze your buttocks and lift your hips.","Make a straight line from knees to shoulders.","Lower slowly."],1))}</div>
  <div class="card small stack" style="gap:6px"><b>{ic("x",14)} Avoid</b><span class="muted">Arching your back · knees falling apart · lifting too low</span></div>
  <div class="card small stack" style="gap:6px"><b>Questions</b><span class="muted">"My hamstrings cramp." Bring your feet closer to your buttocks.</span></div>
</div>''', ["Everything from the exercise sheet: video, steps, what to avoid (with wrong-form clips), common questions."],
    ["All text comes from the master sheet, so it's identical to what the voice says."], chrome="full")

add("P32", "Recovery certificate", f'''
<div class="wrap stack" style="gap:14px">
  <div class="card" style="padding:28px;text-align:center;background:radial-gradient(80% 60% at 50% 0%,rgba(255,120,0,.18),transparent 70%),#FFFDF8;border:2px solid #E5B53A">
    <div class="brand" style="justify-content:center;padding:0 0 12px"><span class="mark">K</span><b>Kynex</b><em>by QI Spine</em></div>
    <div class="eyebrow" style="color:#B45309">Certificate of recovery</div><div class="h1" style="margin:10px 0">Priya Sharma</div>
    <p class="muted small">completed the 8-week lower back programme</p>
    <div class="row" style="justify-content:center;gap:24px;margin:18px 0">{"".join(f'<div><div class="big" style="font-size:34px">{v}</div><div class="tiny muted">{l}</div></div>' for v,l in [("7→2","pain"),("31","sessions"),("24","pain-free days")])}</div>
    <div class="small"><b>Life Goal reached:</b> Play with my grandchildren 🎉</div><div class="tiny muted" style="margin-top:14px">Dr. Anita Rao · QI Spine Andheri · 9 Feb 2027</div></div>
  <div class="row" style="gap:10px"><div class="btn" style="flex:1">Share</div><div class="btn sec" style="flex:1">Download</div></div>
</div>''', ["At the end of the programme: a beautiful certificate with real results and the Life Goal.", "Shareable on WhatsApp/social media, which also brings referrals."],
    ["Gold frame, cream paper, navy type: premium and personal."], chrome="full")

add("P33", "Profile & settings", f'''
<div class="stack" style="gap:14px">
  <div class="row"><span class="av" style="width:60px;height:60px;background:linear-gradient(135deg,#FFD9B5,#FF7800)"></span><div><div class="h2">Priya Sharma</div><div class="small muted">+91 98200 12345 · QI Spine Andheri</div></div></div>
  <div class="grid g2">
    <div class="card" style="padding:4px 16px">{"".join(f'<div class="li"><span class="muted">{ic(i,18)}</span><span style="flex:1">{t}</span><span class="small muted">{v}</span>{ic("chev",16)}</div>' for i,t,v in [("speaker","Language","हिंदी"),("gear","Theme","Automatic"),("bell","Reminders","Mon, Wed, Fri · 7:30"),("cam","Camera & voice","On")])}</div>
    <div class="card" style="padding:4px 16px">{"".join(f'<div class="li"><span class="muted">{ic(i,18)}</span><span style="flex:1">{t}</span><span class="small muted">{v}</span>{ic("chev",16)}</div>' for i,t,v in [("lock","Privacy & consent","AI training: off"),("video","My session videos","Kept 90 days"),("kin","Kynex Kin","2 people"),("info","Help & support","")])}</div>
  </div>
  <div class="seg" style="max-width:420px"><span>Light</span><span>Dark</span><span class="on">Automatic</span></div>
  <div class="row small" style="gap:16px"><span style="color:var(--alert);font-weight:700">Delete my account</span><span class="muted">Download my data</span><span class="muted">Sign out</span></div>
</div>''', ["Language (8), theme, reminders, consent switches (AI training can be turned off any time), video retention, Kin, help.", "Delete account and download data in-app (required by Apple and DPDP)."],
    ["Two grouped lists; destructive action in red, never hidden."], tab="Today")

add("P34", "Direct patients: starter plan & trial", f'''
<div class="wrap stack" style="gap:14px">
  <div class="card hero stack" style="gap:10px;padding:22px"><span class="pill o">7-day trial</span><div class="h2">Your starter plan is ready</div><p class="small muted">Built from your answers and QI Spine's experience with thousands of patients like you, and checked by our physio team.</p>
    <div class="row small" style="gap:8px">{ic("check",16,2.6)} Reviewed by Dr. Kiran Mehta · Kynex care team</div></div>
  <div class="card" style="padding:6px 16px">{"".join(f'<div class="li"><span class="thumb" style="font-weight:800">{k+1}</span><div><b class="small">{n}</b><div class="tiny muted">{d}</div></div></div>' for k,(n,d,_) in enumerate(EXS[:4]))}</div>
  <div class="card row" style="gap:12px;background:var(--sky);border:none"><span class="thumb" style="background:#fff">{ic("video",20)}</span><div><b>Your review call · Day 6</b><div class="small muted">A physio explains your progress before you choose a plan</div></div></div>
  <div class="btn">{ic("play",16,2.4)} Start day 1</div>
</div>''', ["For people who don't visit a centre: self-assessment → starter plan (temporary rules now, QI Spine data later) → checked by the Kynex team → trial → review call/video before a paid plan."],
    ["Trust first: shows who checked the plan.", "The review call is part of the journey, not a sales call."], chrome="full")
