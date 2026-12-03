"""2 Dec final flow, mobile: signup lands on the dashboard (no sparkle) -> questionnaire (direct customers only, format F3,
chapter bar P5) -> permissions (camera, microphone, contacts, notifications) -> PIN -> guided tour."""
from base import *  # noqa: F401,F403
from screens_common import add, today
import q_render as R

G = "Onboarding"


def over_dash(sheet):
    return today().replace("</nav>", "</nav>" + f'<div class="scrim"></div><div class="sheet"><div class="grab"></div>{sheet}</div>')


# f. Lands on the dashboard
add("O10", G, "f · Straight to the dashboard", "Signup ends on the dashboard, with no sparkle. Direct customers see this sheet to build their plan. Centre patients skip it (their physio already has these details) and go straight to permissions.",
    over_dash(f'''<div class="tile" style="width:54px;height:54px;border-radius:17px">{ic("list", 26)}</div>
<div class="h2" style="margin:14px 0 6px">Let's build your plan</div><div class="small muted">A few questions so your physio can plan exactly what you need. About 9 minutes; you can stop and come back.</div>
<div class="btn" style="margin-top:20px">Start</div><div class="btn ghost" style="margin-top:4px">Remind me later</div>'''))

# g. Questionnaire, format F3 (small groups), progress = chapter bar
QSHOW = [(["2.1"], "Where it hurts", "The 3D muscle model; tap every spot. Front, back and side."),
         (["2.5", "2.6"], "Pain now and at its worst", "Two related questions share one screen (format F3)."),
         (["3.1", "3.2", "3.3"], "Safety check", "Yes / No on each row. A Yes to any of these stops the flow and a physio calls urgently."),
         (["4.1", "4.2", "4.3", "4.4", "4.5"], "Daily life", "Five activities on one screen, each rated 0 to 4."),
         (["5.1", "5.2"], "Your body", "Height and weight on rulers (cm or ft in, kg or lb). BMI is for the physio only."),
         (["6.4"], "Health story", "Major surgery and conditions as quick chips."),
         (["7.1"], "Your goal", "Six Life Goals for the patient's age group, plus 'Write my own'.")]
add("Q0", G, "g · Questionnaire, how to answer", "Tap through (default), talk to Kynex, or get a call from the team. A 'Talk instead' button stays on every screen.", R.start_choice())
for k, (ids, t, note) in enumerate(QSHOW):
    add(f"Q{k + 1}", G, f"g · Questionnaire, {t}", note + " The chapter bar fills as they go: 'Question n of 64 · about m min left'.", R.f3_screen(ids))
add("Q8", G, "g · Questionnaire done", "Short and calm, no celebration. Questions and answer types come from the Questions Google Sheet, so they can change without an app update. All screens are in the separate F3 PDF.", R.finish())


# h. Permissions: one small pop-up per permission, each explaining why, before the phone's own prompt
PERMS = [("cam", "Camera", "Kynex needs your camera", "To watch your form and count your reps while you exercise.", "Without it, exercise sessions can&rsquo;t start."),
         ("mic", "Microphone", "Kynex needs your microphone", "So you can talk to Kynex, answer by voice and join video visits with your physio.", "Without it, voice answers and video visits won&rsquo;t work."),
         ("users", "Contacts", "Kynex would like your contacts", "So you can pick family members from your contacts and add them to Kin.", "Without it, picking family from your contacts won&rsquo;t work."),
         ("bell", "Notifications", "Kynex would like to send notifications", "For session reminders and messages from your physio.", "Without it, you won&rsquo;t get reminders or message alerts.")]


def dots(k, n):
    return ('<div class="row" style="gap:6px;justify-content:center;margin-top:16px">' +
            "".join(f'<span style="width:{18 if j == k else 7}px;height:7px;border-radius:4px;background:{"#FF7800" if j == k else "#E2DDD1"}"></span>' for j in range(n)) + '</div>')


def perm_card(k, dot_html=None):
    i, _, title, why, off = PERMS[k]
    return (f'<div style="display:flex;justify-content:center"><div class="tile b" style="width:64px;height:64px;border-radius:20px">{ic(i, 30)}</div></div>'
            f'{dot_html if dot_html is not None else dots(k, 4)}'
            f'<div class="h2" style="margin:14px 0 8px;font-size:21px">{title}</div><div class="small" style="color:#33475A">{why}</div>'
            f'<div class="tiny muted" style="margin-top:10px">{off}</div>'
            '<div class="btn" style="margin-top:20px">Continue</div><div class="btn ghost" style="margin-top:2px;color:#5B6B78">Not now</div>')


def popup(k):
    return today().replace("</nav>", "</nav>" + '<div class="scrim"></div><div style="position:absolute;left:22px;right:22px;top:200px;z-index:60;background:#fff;border-radius:28px;'
                           f'padding:26px 22px 14px;box-shadow:0 20px 60px rgba(0,0,0,.3);text-align:center;color:#0B2233">{perm_card(k)}</div>')


def os_dialog(left=28, right=28, top=300):
    return (f'<div class="scrim"></div><div style="position:absolute;left:{left}px;right:{right}px;top:{top}px;z-index:60;background:#fff;border-radius:26px;padding:24px 22px;box-shadow:0 20px 60px rgba(0,0,0,.3)">'
            f'<div style="display:flex;justify-content:center;color:#003F63">{ic("cam", 28)}</div><div class="h3" style="text-align:center;margin:12px 0 18px;font-size:16.5px;color:#0B2233">Allow Kynex to take pictures and record video?</div>'
            '<div class="stack s8">' + "".join(f'<div style="height:46px;border-radius:23px;background:{"#D9E6F2" if k == 0 else "#EEF2F6"};display:grid;place-items:center;font-weight:600;color:#0B2233;font-size:14.5px">{t}</div>'
                                              for k, t in enumerate(["While using the app", "Only this time", "Don&rsquo;t allow"])) + '</div></div>')


NO_CAM_TITLE = "Your camera is off"
NO_CAM_TEXT = "Kynex needs the camera to watch your form and count your reps. Sessions can&rsquo;t start without it."

add("PM1", G, "h · Permission 1 of 4: camera", "After the questionnaire (centre patients: after signup), one small pop-up per permission, each saying why. Continue: the phone asks. Not now: that feature stays off.", popup(0))
add("PM2", G, "h · The phone asks", "Only after Continue does the phone's own prompt appear (Android shown; iPhone looks similar). Then the next pop-up.", today().replace("</nav>", "</nav>" + os_dialog()))
add("PM3", G, "h · Permission 2 of 4: microphone", "Same small pop-up: icon, why, what won't work without it.", popup(1))
add("PM4", G, "h · Permission 3 of 4: contacts", "Phones and tablets only (computers have no contact list).", popup(2))
add("PM5", G, "h · Permission 4 of 4: notifications", "Last one; then the PIN. No SMS permission is asked: sign-in codes fill in automatically.", popup(3))
add("PM6", G, "h · A feature without permission", "No way round it. If Not now was chosen, the same pop-up shows again when they try the feature. If the phone's prompt was refused, this screen with Open Settings. Account > App permissions shows all four.",
    screen(f'''<div class="body full">{topbar("Today's session", back=True, right=None)}<div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center">
<div style="width:96px;height:96px;border-radius:30px;background:#FBE1E1;color:#C62828;display:grid;place-items:center">{ic("cam", 42)}</div>
<div class="h1" style="font-size:26px;margin-top:22px">{NO_CAM_TITLE}</div><div class="muted" style="margin-top:10px">{NO_CAM_TEXT}</div></div>
<div class="btn">Open Settings</div><div class="tiny muted" style="text-align:center;margin-top:10px">Settings &gt; Apps &gt; Kynex &gt; Permissions &gt; Camera</div></div>''', "light"))
