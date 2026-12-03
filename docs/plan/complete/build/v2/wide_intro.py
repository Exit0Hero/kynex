from wide_base import *  # noqa: F401,F403
from wide_app import TOURGRID, today_w  # noqa: F401

TAG = "Kynex by QI Spine · PC and tablet screens · 2 Dec 2026"


def _html(id_):
    return next(s[4] for s in W if s[0] == id_)


PORT = {"PORT1": [
    ("WP01", "Today", "Columns stack: session first, then this week, then streak, Life Goal and physio. Icon rail on the left.", today_w()),
    ("WP03", "Session plan", "Exercise list on top, the selected exercise under it.", _html("WP03")),
    ("WP11", "Progress", "Chart full width; body card below.", _html("WP11")),
]}


def cover():
    return f'''<section class="page" style="background:radial-gradient(60% 90% at 85% 20%,rgba(255,138,31,.30),transparent 60%),linear-gradient(150deg,#0C1E2C,#081620);color:#F7F5EF;padding:18mm 20mm">
<div style="position:absolute;right:16mm;top:24mm">{frame("pc", today_w(), 0.42)}</div>
<div style="position:relative;z-index:2;max-width:180mm"><div class="row" style="gap:12px"><div style="width:52px;height:52px;border-radius:15px;background:linear-gradient(135deg,#FFB15C,#FF7800);display:grid;place-items:center;font-weight:800;color:#0B2233;font-size:26px">K</div>
<div><div style="font-weight:800;font-size:28px;letter-spacing:-.03em">Kynex</div><div style="font-size:13px;color:#A9B7C3;font-weight:600">by QI Spine</div></div></div>
<div style="font-size:12pt;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:#FFB15C;margin-top:30mm">PC and tablet screens · final draft</div>
<div style="font-size:42pt;font-weight:700;letter-spacing:-.035em;line-height:1.04;margin-top:5mm">The same Kynex,<br>on a bigger screen.</div>
<div style="font-size:13pt;color:#C9D7E2;margin-top:7mm;line-height:1.5;max-width:150mm">Every approved mobile screen laid out for PC and tablet: onboarding, the patient app, and the physio's clinic platform. Each page shows the PC layout next to the tablet layout.</div>
<div style="margin-top:12mm;font-size:10.5pt;color:#A9B7C3">2 December 2026 · final draft for approval · matches the mobile final draft</div></div></section>'''


def rules():
    rows = [("Navigation", "The bottom bar becomes a side menu on the left (Today, Progress, Care, Kin, Learn; Account at the bottom). On tablet it shrinks to an icon rail."),
            ("Layout", "Two columns where the phone had one long scroll: the main action on the left, supporting cards on the right. Nothing new is added; the content is the same as mobile."),
            ("Merged screens", "Care and Chat are one page. Session plan shows the chosen exercise beside the list. Account shows the list and the open section side by side."),
            ("Windows, not sheets", "Bottom sheets on the phone (language, pain noticed, approve Kin, check-in) open as centred windows."),
            ("Camera", "Live sessions go landscape: camera on the left, Coach, reps, Form and 'It hurts' in a column on the right. PC uses the webcam; a phone can be paired as the camera."),
            ("Onboarding", "Split screen: a warm panel with the 3D body and the 4 sign-up steps on the left, the form on the right. Then straight to the dashboard; the questionnaire (direct customers) fills the window with the chapter bar on top; each permission gets a small pop-up saying why before the browser or tablet asks; the PIN opens as a centred window."),
            ("Clinic", "Built for a desk computer first: action queue, patient table, three-pane chats, week calendar. The tablet version hides the less important columns."),
            ("Sizes", "PC drawn at 1440 × 900, tablet landscape at 1180 × 820, tablet portrait at 820 × 1180. Layouts stretch between these sizes."),
            ("Life Goal", "Option (b) Mist clearing, as chosen, everywhere the goal appears.")]
    tr = "".join(f'<tr><td style="width:46mm;font-weight:700;color:#003F63;padding:3mm 4mm;border-bottom:1px solid #E4E1D6">{a}</td><td style="padding:3mm 4mm;border-bottom:1px solid #E4E1D6;color:#33414c">{b}</td></tr>' for a, b in rows)
    return (f'<section class="page"><div class="ph"><div><div class="eb">How the wide layouts work</div><h2>Rules for PC and tablet</h2></div><div class="r"><b>Kynex by QI Spine</b>PC and tablet screens</div></div>'
            f'<table style="border-collapse:collapse;font-size:11pt;width:100%;background:#fff;border-radius:14px;overflow:hidden">{tr}</table><div class="foot"><span>{TAG}</span><span>Page 2</span></div></section>')


def intro_pages():
    return [cover(), rules()]
