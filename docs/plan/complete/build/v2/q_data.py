"""Direct-customer self-evaluation questionnaire (2 Dec 2026): v1 questionnaire (02-QUESTIONNAIRE.md) merged with the
22 'Your body' questions chosen on 2 Dec. Name, age, gender and language now come from the profile, so they are not re-asked.
Duplicates merged: pregnancy (3.10 = Q29), medicines (5.6 = Q34), major surgery (5.4), activity (1.5 = Q7).

Each question: (id, chapter, Kynex text, type, options, selected, note)
types: chips, multi, cards, body, scale (0-10), yesno, stepper, height, weight, text, time, func (5-point), link"""

CHAPTERS = ["Hello", "Where it hurts", "Safety check", "Daily life", "Your body", "Health story", "Your goal"]
MINUTES = [0.3, 1.5, 0.7, 1.4, 2.2, 1.0, 1.2]   # rough time per chapter, for "about N min left"

FN = ["No difficulty", "A little hard", "Quite hard", "Very hard", "I can't do it"]
FREQ = ["Not at all", "Several days", "More than half the days", "Nearly every day"]

Q = [
    # 1 Hello
    ("1.1", 0, "Hi Rahul, I'm Kynex. What brings you to us today?", "chips", ["Back pain", "Neck pain", "Knee pain", "Shoulder", "Hip", "After surgery", "Something else"], [0], ""),
    # 2 Where it hurts
    ("2.1", 1, "Show me where it hurts. Tap every spot.", "body", ["Lower back", "Right buttock"], [0, 1], "Front and back views; rotate with a finger."),
    ("2.2", 1, "Which one bothers you the most?", "cards", ["Lower back", "Right buttock"], [0], "Sets the main area and the questions that follow."),
    ("2.3", 1, "How long has it been troubling you?", "chips", ["Less than 2 weeks", "2 to 6 weeks", "6 weeks to 3 months", "3 to 12 months", "More than a year"], [2], ""),
    ("2.4", 1, "How did it start?", "chips", ["Suddenly, after lifting or bending", "After a fall or accident", "Slowly, by itself", "After surgery", "During or after pregnancy", "I'm not sure"], [0], ""),
    ("2.5", 1, "How much does it hurt right now?", "scale", ["No pain", "Worst imaginable"], 6, ""),
    ("2.6", 1, "And at its worst in the last week?", "scale", ["No pain", "Worst imaginable"], 8, ""),
    ("2.7", 1, "Does the pain travel anywhere?", "chips", ["Stays in one place", "Goes down my leg", "Goes down my arm", "Spreads across my back"], [1], "Spine areas only."),
    ("2.8", 1, "Any tingling, numbness or pins and needles?", "multi", ["No", "In my leg or foot", "In my arm or hand", "In both legs", "Around my private parts or inner thighs"], [1], "The last two raise a safety alert."),
    ("2.9", 1, "What makes it worse?", "multi", ["Sitting long", "Standing long", "Bending forward", "Bending backward", "Walking", "Lifting", "Getting out of bed", "Coughing or sneezing", "Stairs"], [0, 2, 6], ""),
    ("2.10", 1, "What makes it better?", "multi", ["Rest", "Moving around", "Lying down", "Heat", "Medicines", "Nothing helps"], [1, 3], ""),
    ("2.11", 1, "When is it worst?", "chips", ["Morning, stiff", "Through the day", "Evening", "At night", "No pattern"], [0], ""),
    # 3 Safety check
    ("3.1", 2, "Have you recently had trouble controlling your bladder or bowels?", "yesno", [], 0, "Yes stops the flow: urgent call."),
    ("3.2", 2, "Numbness around your private parts, buttocks or inner thighs?", "yesno", [], 0, "Yes stops the flow: urgent call."),
    ("3.3", 2, "Is weakness in your legs getting worse, or are you tripping or dropping your foot?", "yesno", [], 0, "Yes stops the flow: urgent call."),
    ("3.4", 2, "Did this start after a serious fall, accident or injury?", "yesno", [], 0, "Yes: physio reviews before exercise."),
    ("3.5", 2, "Have you ever had cancer, or lost weight without trying recently?", "yesno", [], 0, "Yes: physio reviews before exercise."),
    ("3.6", 2, "Do you have a fever or feel generally unwell along with the pain?", "yesno", [], 0, ""),
    ("3.7", 2, "Is the pain constant at night, even when you lie still?", "yesno", [], 0, ""),
    ("3.8", 2, "Any chest pain, breathlessness, or pain in the jaw or left arm?", "yesno", [], 0, "Yes: call 112 now."),
    ("3.9", 2, "Have you had surgery in the last 3 months?", "yesno", [], 0, ""),
    ("3.10", 2, "Are you pregnant, or have you had a baby in the last 12 months?", "yesno", [], 0, "Women only."),
    # 4 Daily life
    ("4.1", 3, "Sitting for 30 minutes", "func", FN, 2, "Kynex Function Check, 5 activities for the main area."),
    ("4.2", 3, "Bending to pick something off the floor", "func", FN, 3, ""),
    ("4.3", 3, "Getting out of bed", "func", FN, 1, ""),
    ("4.4", 3, "Walking for 15 minutes", "func", FN, 1, ""),
    ("4.5", 3, "Lifting a bucket of water", "func", FN, 3, ""),
    ("4.6", 3, "How has pain affected your work in the last week?", "chips", ["Not at all", "A little", "I've missed hours", "I've missed days", "I can't work now"], [1], ""),
    ("4.7", 3, "How is your sleep?", "chips", ["Fine", "Pain wakes me sometimes", "Pain wakes me most nights"], [1], ""),
    ("4.8", 3, "Over the last 2 weeks, how often have you had little interest or pleasure in doing things?", "chips", FREQ, [0], "Mood check (PHQ-2)."),
    ("4.9", 3, "... felt down, depressed or hopeless?", "chips", FREQ, [0], ""),
    ("4.10", 3, "... felt nervous, anxious or on edge?", "chips", FREQ, [1], "Anxiety check (GAD-2)."),
    ("4.11", 3, "... not been able to stop or control worrying?", "chips", FREQ, [0], ""),
    # 5 Your body (new, 2 Dec)
    ("5.1", 4, "How tall are you?", "height", [], 172, ""),
    ("5.2", 4, "How much do you weigh?", "weight", [], 74, "BMI is worked out for the physio only."),
    ("5.3", 4, "How active are you most days?", "chips", ["Mostly sitting", "On my feet a lot", "Heavy physical work"], [0], ""),
    ("5.4", 4, "What kind of work do you do?", "cards", ["Desk", "Field work", "Driving", "Manual work", "Homemaker", "Student", "Retired"], [0], ""),
    ("5.5", 4, "How many hours do you sit in a day?", "chips", ["Under 4", "4 to 8", "Over 8"], [2], ""),
    ("5.6", 4, "Do you lift or carry heavy things often?", "multi", ["Children", "Water or gas cylinders", "At work", "No"], [1], ""),
    ("5.7", 4, "How many days a week do you exercise?", "chips", ["None", "1 to 2", "3 to 4", "5 or more"], [1], ""),
    ("5.8", 4, "How many steps do you walk a day?", "link", ["Link Google Fit", "Link Apple Health", "Enter a number"], [], "Or type a rough number."),
    ("5.9", 4, "Can you walk for 15 minutes without stopping?", "chips", ["Yes", "With difficulty", "No"], [1], ""),
    ("5.10", 4, "How many hours do you sleep a night?", "chips", ["Under 5", "5 to 7", "Over 7"], [1], ""),
    ("5.11", 4, "Do you smoke or use tobacco, including gutka?", "chips", ["No", "Yes", "I quit"], [0], ""),
    ("5.12", 4, "Do you drink alcohol?", "chips", ["Never", "Sometimes", "Often"], [1], ""),
    ("5.13", 4, "How stressed do you feel these days?", "scale", ["Not at all", "Extremely"], 6, ""),
    ("5.14", 4, "Are you afraid that moving will make your pain worse?", "scale", ["Not at all", "Very afraid"], 5, ""),
    ("5.15", 4, "Have you gone through menopause?", "chips", ["No", "Yes", "Not sure"], [], "Women over 45 only."),
    ("5.16", 4, "Any falls in the last 12 months, or trouble with balance?", "chips", ["No", "One fall", "Two or more", "I feel unsteady"], [0], ""),
    ("5.17", 4, "Do you use a walking aid?", "chips", ["No", "A stick", "A walker"], [0], ""),
    ("5.18", 4, "Can you get down to the floor and back up?", "chips", ["Yes", "With help", "No"], [0], ""),
    ("5.19", 4, "What do you have at home?", "multi", ["A chair", "A mat", "Resistance band", "Weights", "Stairs", "None of these"], [0, 1], "The plan only uses what you have."),
    # 6 Health story
    ("6.1", 5, "Have you had any scans for this?", "multi", ["X-ray", "MRI", "CT", "None"], [1], "Optional: add a photo of the report."),
    ("6.2", 5, "Has a doctor suggested surgery or an injection for this?", "chips", ["No", "Injection", "Surgery", "Both"], [2], ""),
    ("6.3", 5, "How likely do you think it is that you'll need surgery in the next year?", "scale", ["Not likely", "Certain"], 4, "Surgery intent: re-asked every 4 weeks."),
    ("6.4", 5, "Have you had any major surgery, or do you have any of these?", "multi", ["Major surgery", "Joint replacement", "Diabetes", "High BP", "Heart condition", "Osteoporosis", "Arthritis", "Thyroid", "None"], [3], "Major surgery opens a short follow-up: what and when."),
    ("6.5", 5, "What have you already tried?", "multi", ["Painkillers", "Physiotherapy", "Yoga", "Massage", "Injections", "Ayurveda", "Rest", "Nothing yet"], [0, 6], ""),
    ("6.6", 5, "Do you take any regular medicines?", "multi", ["Painkillers", "Blood thinners", "Steroids", "Other", "None"], [0], "Other: type or speak the name."),
    # 7 Your goal
    ("7.1", 6, "Now the best part. What's one thing you want to do again without pain?", "goal", [], [0], "Six goals for the patient's age group, plus 'Write my own'."),
    ("7.2", 6, "Name up to 3 activities that are hard for you right now.", "text3", ["Sitting through office meetings", "Picking up my son", "Riding my scooter"], [6, 7, 5], "Each rated 0 to 10; re-asked every 4 weeks."),
    ("7.3", 6, "How many days a week can you exercise?", "chips", ["2", "3 (recommended)", "4", "5", "Every day"], [1], ""),
    ("7.4", 6, "What time suits you best?", "time", ["Morning", "Afternoon", "Evening"], [0], "Sets the reminder."),
    ("7.5", 6, "Do you have a little space and something to stand your phone on?", "yesno", [], 0, "If no: a 10-second tip on using books or a chair."),
    ("7.6", 6, "How confident do you feel about exercising at home?", "scale", ["Not at all", "Very confident"], 6, ""),
]

NQ = len(Q)


def chapter_of(i):
    return Q[i][1]


def minutes_left(i):
    """rough minutes left before question i (0-based)."""
    total = sum(MINUTES)
    done = 0.0
    for c in range(7):
        n = sum(1 for q in Q if q[1] == c)
        k = sum(1 for q in Q[:i] if q[1] == c)
        done += MINUTES[c] * k / n
    return max(1, round(total - done))


# F3: which questions share a screen
GROUPS = [["1.1"], ["2.1"], ["2.2", "2.3"], ["2.4", "2.7"], ["2.5", "2.6"], ["2.8"], ["2.9", "2.10"], ["2.11"],
          ["3.1", "3.2", "3.3"], ["3.4", "3.5", "3.6"], ["3.7", "3.8", "3.9", "3.10"],
          ["4.1", "4.2", "4.3", "4.4", "4.5"], ["4.6", "4.7"], ["4.8", "4.9"], ["4.10", "4.11"],
          ["5.1", "5.2"], ["5.3", "5.4", "5.5"], ["5.6", "5.7"], ["5.8", "5.9"], ["5.10", "5.11", "5.12"], ["5.13", "5.14"], ["5.15"],
          ["5.16", "5.17", "5.18"], ["5.19"],
          ["6.1", "6.2"], ["6.3"], ["6.4"], ["6.5", "6.6"],
          ["7.1"], ["7.2"], ["7.3", "7.4"], ["7.5", "7.6"]]

# F5: chapters asked as a chat with Kynex (the rest are cards)
CHAT_CHAPTERS = {0, 1, 5, 6}
