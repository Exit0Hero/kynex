"""Builds the exercise sheet (Excel) and the video & voice prompts document (Word) from exercises_data.py.

Run: python build_content.py
Outputs (in docs/plan/complete):
  Kynex-Exercise-Sheet-v1.xlsx
  Kynex-Video-and-Voice-Prompts-v1.docx
"""
import pathlib

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Pt, RGBColor, Cm
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

from exercises_data import APP_LABELS, EX, GLOBAL_QUESTIONS, VOICE_LINES

OUT = pathlib.Path(__file__).resolve().parent.parent
NAVY, ORANGE, CREAM, PEACH = "003F63", "FF7800", "ECEADF", "FFD9B5"
LANGS = ["Hindi", "Marathi", "Kannada", "Telugu", "Tamil", "Malayalam", "Arabic"]

# ---------------------------------------------------------------- Excel
wb = Workbook()
thin = Side(style="thin", color="D9D6CC")
HEAD = Font(bold=True, color="FFFFFF", name="Calibri", size=10)
HFILL = PatternFill("solid", fgColor=NAVY)
WRAP = Alignment(wrap_text=True, vertical="top")


def sheet(ws, headers, rows, widths, freeze="C2"):
    ws.append(headers)
    for c in ws[1]:
        c.font, c.fill = HEAD, HFILL
        c.alignment = Alignment(wrap_text=True, vertical="center")
    for r in rows:
        ws.append(list(r))
    for row in ws.iter_rows(min_row=2):
        for c in row:
            c.alignment = WRAP
            c.border = Border(bottom=thin)
            c.font = Font(name="Calibri", size=10)
    for i, w in enumerate(widths, 1):
        ws.column_dimensions[get_column_letter(i)].width = w
    ws.row_dimensions[1].height = 32
    ws.freeze_panes = freeze
    ws.auto_filter.ref = ws.dimensions


# README
ws = wb.active
ws.title = "Read me"
readme = [
    ["Kynex by QI Spine · Exercise sheet v1 · 1 Dec 2026"],
    [""],
    ["What this is", "The master list of the 60 launch exercises and every line the app says or shows about them. The app, the camera engine, the voice coach and the video prompts are all built from this sheet."],
    ["Tabs", "Exercises (one row per exercise) · Form faults (one row per wrong-form scenario) · Patient questions · Voice lines (all spoken statements) · App labels (all screen text) · Translations (8 languages)"],
    ["Who edits", "Draft by the Project Head + AI. Physios review each row and fill 'Physio sign-off' (name + date). Nothing goes live without sign-off."],
    ["Camera engine", "'ready' = the exercise is already in the Kynex camera engine. 'new' = the rule must be added (Sprint 2). The 'What the camera checks' column is the rule to encode."],
    ["Languages", "English is the master. Hindi is filled in for voice lines. The other languages are filled by AI translation in Sprint 3 and then checked by a native speaker."],
    ["Video prompts", "The matching AI video and voice prompts are in the separate document: Kynex-Video-and-Voice-Prompts-v1.docx"],
]
for r in readme:
    ws.append(r)
ws["A1"].font = Font(bold=True, size=14, color=NAVY)
for r in range(3, 9):
    ws.cell(r, 1).font = Font(bold=True, color=NAVY)
    ws.cell(r, 2).alignment = WRAP
ws.column_dimensions["A"].width = 18
ws.column_dimensions["B"].width = 120

# Exercises
ws = wb.create_sheet("Exercises")
headers = ["ID", "Exercise (English)", "Exercise (Hindi)", "Body area", "Conditions (QI Spine list)", "Level (1-3)", "Position", "Camera view",
           "Camera framing (placement box)", "Equipment", "Default dose", "Purpose (shown to patient)", "Steps (shown + spoken)",
           "Start voice prompt", "Good-form praise line", "Precautions / when to stop", "Camera engine", "Video file name",
           "Physio sign-off (name, date)", "Notes"]
rows = []
for e in EX:
    (i, n, hi, area, cond, pos, view, frame, eq, dose, lvl, purpose, steps, start, praise, faults, qs, prec, eng) = e
    rows.append([i, n, hi, area, cond, lvl, pos, view, frame, eq, dose, purpose,
                 "\n".join(f"{k}. {s}" for k, s in enumerate(steps, 1)), start, praise, prec or "Stop if pain is sharp, shooting or above 3/10.",
                 eng, f"{i}_{n.lower().replace(' ', '-').replace('(', '').replace(')', '').replace('/', '-').replace('–', '-')}.mp4", "", ""])
sheet(ws, headers, rows, [7, 26, 20, 13, 34, 8, 22, 12, 20, 20, 18, 34, 52, 40, 28, 30, 10, 30, 20, 20])
dv = DataValidation(type="list", formula1='"ready,new"', allow_blank=False)
ws.add_data_validation(dv)
dv.add(f"Q2:Q{len(rows) + 1}")
for r in range(2, len(rows) + 2):
    ws.cell(r, 19).fill = PatternFill("solid", fgColor="FFF4E6")

# Faults
ws = wb.create_sheet("Form faults")
rows = []
for e in EX:
    for k, (f, check, cue) in enumerate(e[15], 1):
        rows.append([f"{e[0]}-F{k}", e[0], e[1], f, check, cue, "Not complete" if k == 1 else "Correction", "Form sound + voice after the rep", ""])
sheet(ws, ["Fault ID", "Exercise ID", "Exercise", "Wrong-form scenario", "What the camera checks (rule to encode)", "Voice correction (English)",
           "Counts the rep?", "When it's said", "Physio sign-off"], rows, [10, 9, 24, 30, 42, 42, 14, 22, 18], "D2")
# Global faults that apply to every exercise
ws.append([])
ws.append(["GLOBAL", "", "All exercises", "Out of the placement box", "Required body points leave the frame or confidence < 0.5", "Step back into the box.", "Paused", "Immediately", ""])
ws.append(["GLOBAL", "", "All exercises", "Moving too fast", "Rep shorter than the minimum time for the exercise", "A little slower, please.", "Correction", "After the rep", ""])
ws.append(["GLOBAL", "", "All exercises", "Signs of pain", "Hand moves to and stays on the sore area · sudden stop mid-rep · range drops by > 40% vs earlier reps · tremor · 'It hurts' button or voice word", "It looks like that hurt. Would you like me to alert your clinic?", "Session paused", "Immediately", ""])

# Patient questions
ws = wb.create_sheet("Patient questions")
rows = [[f"{e[0]}-Q{k}", e[0], e[1], q, a, ""] for e in EX for k, (q, a) in enumerate(e[16], 1)]
rows += [[f"G-Q{k}", "ALL", "All exercises", q, a, ""] for k, (q, a) in enumerate(GLOBAL_QUESTIONS, 1)]
sheet(ws, ["Question ID", "Exercise ID", "Exercise", "Patient question", "Answer (shown and spoken)", "Physio sign-off"], rows, [10, 9, 24, 40, 70, 18], "D2")

# Voice lines
ws = wb.create_sheet("Voice lines")
rows = [[v[0], v[1], v[2], v[3]] + [""] * 6 for v in VOICE_LINES]
sheet(ws, ["Line ID", "When it's used", "English", "Hindi"] + LANGS[1:], rows, [8, 22, 50, 50] + [26] * 6, "C2")

# App labels
ws = wb.create_sheet("App labels")
rows = [[f"L{k:03d}", s, el, en] + [""] * 7 for k, (s, el, en) in enumerate(APP_LABELS, 1)]
sheet(ws, ["Label ID", "Screen", "Element", "English"] + LANGS, rows, [9, 16, 14, 50] + [22] * 7, "E2")

# Translations of exercise-level lines
ws = wb.create_sheet("Translations")
rows = []
for e in EX:
    rows.append([f"{e[0]}-START", e[0], "Start voice prompt", e[13]] + [""] * 7)
    rows.append([f"{e[0]}-PRAISE", e[0], "Praise line", e[14]] + [""] * 7)
    for k, f in enumerate(e[15], 1):
        rows.append([f"{e[0]}-F{k}", e[0], "Correction", f[2]] + [""] * 7)
sheet(ws, ["Text ID", "Exercise ID", "Type", "English"] + LANGS, rows, [14, 9, 16, 48] + [24] * 7, "E2")

xlsx = OUT / "Kynex-Exercise-Sheet-v1.xlsx"
wb.save(xlsx)

# ---------------------------------------------------------------- Word: video & voice prompts
INSTRUCTOR = ("Kynex Coach: an Indian woman physiotherapist in her early 30s, friendly calm expression, hair tied back, "
              "wearing a plain fitted navy-blue (#003F63) t-shirt and dark grey track pants, barefoot or plain white shoes. "
              "Same person, same outfit, same face in every video.")
SET = ("Bright, minimal studio. Warm cream wall (#ECEADF), light natural wood floor, soft diffused daylight from the left, "
       "no shadows on the face. A navy yoga mat for floor exercises; a plain light-wood chair when a chair is needed. "
       "Nothing else in the room. No text, no logos, no music.")
NEG = ("Avoid: extra or missing limbs, distorted hands or feet, sudden jumps, fast movement, camera shake, zooming, cuts, "
       "text on screen, logos, mirrors, other people, gym equipment not listed, dramatic lighting.")

doc = Document()
st = doc.styles["Normal"]
st.font.name = "Calibri"
st.font.size = Pt(10.5)
for s in doc.sections:
    s.left_margin = s.right_margin = Cm(2)
    s.top_margin = s.bottom_margin = Cm(1.8)


def h(text, lvl=1):
    p = doc.add_heading(text, lvl)
    for r in p.runs:
        r.font.color.rgb = RGBColor.from_string(NAVY)
    return p


def para(text, bold_lead=None, size=None, color=None):
    p = doc.add_paragraph()
    if bold_lead:
        r = p.add_run(bold_lead)
        r.bold = True
    r = p.add_run(text)
    if size:
        r.font.size = Pt(size)
    if color:
        r.font.color.rgb = RGBColor.from_string(color)
    return p


def box(text):
    t = doc.add_table(rows=1, cols=1)
    t.style = "Table Grid"
    c = t.cell(0, 0)
    c.text = ""
    r = c.paragraphs[0].add_run(text)
    r.font.size = Pt(9.5)
    r.font.name = "Consolas"
    doc.add_paragraph()


title = doc.add_heading("Kynex by QI Spine · Video & voice prompts v1", 0)
para("For the Project Head's AI video pipeline (for example Google Veo) and the AI voice. Generated from the exercise sheet, so the IDs match. "
     "1 Dec 2026. Every video must be checked by a physio before it is used.", size=10, color="45556C")

h("1. Rules for every video")
for lead, txt in [
    ("Instructor: ", INSTRUCTOR),
    ("Set: ", SET),
    ("Movement: ", "Slow, controlled, textbook form. 2 repetitions per clip (holds: one full hold). About 3 seconds per repetition. Starts and ends in the same position so it can loop seamlessly."),
    ("Camera: ", "Static, on a tripod, at hip height (floor exercises: low, about 40 cm off the floor). The view (side or front) is given for each exercise and matches what the patient's own camera sees."),
    ("Formats: ", "Make each clip twice: 16:9 (tablet/desktop) and 9:16 (phone). 8–10 seconds, 1080p, 24–30 fps."),
    ("Negative prompt: ", NEG),
    ("File names: ", "Use the video file name in the sheet, for example LB01_pelvic-tilt.mp4, plus _9x16 for the phone version."),
    ("Optional wrong-form clips: ", "Section 4 gives a short prompt per form fault, for the 'what not to do' tip in the exercise info screen. Do these after all 60 main videos."),
]:
    para(txt, lead)

h("2. Voice rules")
for lead, txt in [
    ("Voice: ", "Warm, calm, encouraging female voice (matching the instructor), in Indian English. Speaking rate about 0.9×. Smile in the voice; never sound like an alarm."),
    ("Each language: ", "A native voice for Hindi, Marathi, Kannada, Telugu, Tamil, Malayalam and Arabic (Gulf/MSA neutral), with the same warm tone. Numbers are spoken in the patient's language."),
    ("Pauses: ", "A short pause after every sentence. Rep numbers are spoken crisply on their own."),
    ("Files: ", "One audio file per line ID (for example V17_en.mp3, LB01-START_hi.mp3). The IDs come from the 'Voice lines' and 'Translations' tabs of the exercise sheet."),
]:
    para(txt, lead)
para("Prompt to the voice tool (paste before each batch):", None).runs[0].bold = True
box("You are the voice of Kynex, a friendly physiotherapy coach for people in pain. Read each line exactly as written, "
    "warmly and calmly, at a slightly slower than normal pace, with a short pause after each sentence. "
    "Do not add words. Language: {LANGUAGE}. Accent: natural native speaker of {LANGUAGE} from India "
    "(for Arabic: neutral Gulf/MSA).")

h("3. The 60 exercise videos")
for e in EX:
    (i, n, hi, area, cond, pos, view, frame, eq, dose, lvl, purpose, steps, start, praise, faults, qs, prec, eng) = e
    h(f"{i} · {n} ({hi})", 2)
    para(f"{area} · Level {lvl} · {pos} · Camera: {view} · Equipment: {eq}", size=9.5, color="45556C")
    shot = "low camera, about 40 cm off the floor" if "Floor" in frame else "camera at hip height"
    angle = "filmed from the side (profile view)" if view.startswith("Side") else "filmed from the front"
    prompt = (f"{INSTRUCTOR} {SET} The instructor demonstrates the exercise '{n}' for physiotherapy, {angle}, {shot}, "
              f"whole body visible with space around it. Starting position: {pos.lower()}. "
              + " ".join(steps) +
              f" She performs 2 slow, controlled repetitions with perfect form, then returns to the starting position so the clip loops. "
              f"Equipment: {eq.lower()}. Calm, clear, clinical demonstration. 8–10 seconds. {NEG}")
    box(prompt)
    para("Voice lines for this exercise:", None).runs[0].bold = True
    vt = doc.add_table(rows=1, cols=3)
    vt.style = "Light List Accent 1"
    vt.rows[0].cells[0].text, vt.rows[0].cells[1].text, vt.rows[0].cells[2].text = "Line ID", "When", "English text"
    lines = [(f"{i}-START", "Before the exercise", start), (f"{i}-PRAISE", "Good rep / good hold", praise)]
    lines += [(f"{i}-F{k}", f"Fault: {f[0]}", f[2]) for k, f in enumerate(faults, 1)]
    for a, b, c in lines:
        r = vt.add_row().cells
        r[0].text, r[1].text, r[2].text = a, b, c
    doc.add_paragraph()

h("4. Optional wrong-form clips (for the 'what not to do' tip)")
para("Same instructor and set. 4–5 seconds, one repetition, done slightly wrong in the way described, then a natural stop. "
     "These are shown with a red outline and the correction text in the app.", size=10)
for e in EX:
    for k, (f, check, cue) in enumerate(e[15], 1):
        box(f"{e[0]}-F{k}_wrong.mp4 · {INSTRUCTOR} {SET} The instructor does one repetition of '{e[1]}' "
            f"({'side view' if e[7].startswith('Side') else 'front view'}) with this common mistake: {f.lower()}. "
            f"Exaggerate the mistake slightly so it is easy to see, but keep it safe and slow. 4–5 seconds. {NEG}")

h("5. Global voice lines")
vt = doc.add_table(rows=1, cols=4)
vt.style = "Light List Accent 1"
for k, t in enumerate(["Line ID", "When", "English", "Hindi"]):
    vt.rows[0].cells[k].text = t
for v in VOICE_LINES:
    r = vt.add_row().cells
    for k in range(4):
        r[k].text = v[k]
para("Lines with {n}, {s}, {name} and so on are filled in by the app. Record numbers 1–30 separately as V09_{number}_{lang}.mp3.", size=9.5, color="45556C")

h("6. Life Goal scene prompts (images that unlock)")
para("The app turns the patient's Life Goal into an illustrated scene that starts behind a closed door and opens as they recover (0%, 25%, 50%, 75%, 100%). "
     "This is the template the app sends to the image model; {GOAL} is the patient's own words.", size=10)
box("Warm, painterly illustration in soft cream, peach and navy tones with a glowing orange light, gentle and hopeful, no text. "
    "Scene: {GOAL}, shown from a little distance, the person seen from behind or side so no face is recognisable. "
    "Stage {STAGE} of 5: stage 1 a closed wooden door with light glowing through the gaps; stage 2 the door slightly open with "
    "the scene softly blurred; stage 3 door half open, scene clearer; stage 4 door wide open, scene almost sharp; "
    "stage 5 the person fully in the scene, bright and joyful. Same scene and style across all 5 stages.")

h("7. Recovery Body render brief")
para("A calm, semi-abstract human figure (front and back), standing, made of soft light. Painful areas glow deep red-orange with a "
     "gentle pulse. As pain scores improve, the glow cools through amber to a soft gold, and finally the whole body radiates a "
     "warm golden-white light with small sparkles and a soft halo: 'royal and radiant'. Navy background in dark mode, "
     "cream background in light mode. Make 5 stages per body area (neck, upper back, lower back, hip, knee, shoulder) for the designer "
     "to animate between.", size=10)

docx = OUT / "Kynex-Video-and-Voice-Prompts-v1.docx"
doc.save(docx)
print("wrote", xlsx)
print("wrote", docx)
