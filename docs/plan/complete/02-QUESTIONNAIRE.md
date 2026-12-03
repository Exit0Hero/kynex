# Kynex evaluation questionnaire (v1, our own)

*Kynex by QI Spine · v1 · 1 Dec 2026 · Placeholder until QI Spine's intake questionnaire arrives. Clinical team to approve the red-flag section before launch.*

## 1. How it feels to the patient

It doesn't look like a form. It's a **short conversation with "Kynex"**, the app's guide, which asks one thing at a time and answers warmly.

| Principle | How it shows up |
|---|---|
| One question per screen | Big text, big tap targets, never a scrolling form. |
| Tap, don't type | Answer chips, picture cards, a body map, a face slider, a yes/no swipe. Typing is only for the life goal, and voice input is offered there. |
| Feels quick | A path at the top fills as you go ("Step 3 of 6 · about 3 minutes left"). Six short chapters, not 40 questions. |
| Adaptive | Only relevant questions appear. A neck patient never sees knee questions, and the questions after each answer are chosen by the answer. |
| Warm replies | After key answers Kynex reacts in one line ("That sounds tiring. We'll work on it together."), then moves on. |
| Small rewards | Each finished chapter gives a soft chime and a tick animation. The last screen shows the patient's own goal as an AI image. |
| Read aloud | A speaker button reads every question out in the patient's language, for elderly or low-literacy users. |
| Save and resume | Leaving mid-way keeps answers; the patient continues later from the same question. |
| Safety first | Red-flag answers stop the flow at once with a clear, calm message and alert the clinic (see section 4). |
| Target | Under 5 minutes for a 60+ patient, without help. |

**Answer types used:** `chips` (tap one), `multi-chips` (tap several, then "Done"), `cards` (picture cards), `body-map` (tap areas on a front/back body), `face-slider` (0–10 with faces and colours), `yes-no` (two big buttons), `stepper` (− / +), `time-picker`, `text+voice` (type or speak).

## 2. The six chapters

### Chapter 1 · Hello (about 30 s)

| # | Kynex says | Answer type | Options / notes |
|---|---|---|---|
| 1.1 | "Hi! I'm Kynex, your recovery guide. Which language feels most comfortable?" | cards | English, हिंदी, मराठी, ಕನ್ನಡ, తెలుగు, தமிழ், മലയാളം, العربية. Sets the whole app's language. |
| 1.2 | "What should I call you?" | text+voice | Prefilled from the invite if a centre sent it. |
| 1.3 | "How old are you?" | stepper | Starts at 45. **If under 18:** a parent or guardian must continue (DPDP rule); show "Please hand the phone to your parent or guardian". |
| 1.4 | "You are…" | chips | Woman · Man · Prefer not to say |
| 1.5 | "Most of your day is spent…" | cards | Sitting at a desk · On my feet · Physical / heavy work · At home · Driving |

### Chapter 2 · Where it hurts (about 1 min)

| # | Kynex says | Answer type | Options / notes |
|---|---|---|---|
| 2.1 | "Show me where it hurts. Tap every spot." | body-map | Front and back views. Areas: neck, upper back, mid back, lower back, tailbone, buttock (L/R), hip (L/R), thigh (L/R), knee (L/R), calf/shin (L/R), foot (L/R), shoulder (L/R), arm (L/R), elbow (L/R), hand/wrist (L/R), head. |
| 2.2 | "Which one bothers you the most?" | cards | Only the areas tapped in 2.1. Sets the **main area** and the questions that follow. |
| 2.3 | "How long has it been troubling you?" | chips | Less than 2 weeks · 2–6 weeks · 6 weeks – 3 months · 3–12 months · More than a year |
| 2.4 | "How did it start?" | chips | Suddenly, after lifting/bending · After a fall or accident · Slowly, by itself · After surgery · During/after pregnancy · I'm not sure |
| 2.5 | "How much does it hurt **right now**?" | face-slider | 0 No pain … 10 Worst imaginable. |
| 2.6 | "And at its **worst** in the last week?" | face-slider | 0–10 |
| 2.7 | "Does the pain travel anywhere?" | chips | Stays in one place · Goes down my leg · Goes down my arm · Spreads across my back. *(Spine areas only.)* |
| 2.8 | "Any tingling, numbness or pins and needles?" | multi-chips | No · In my leg/foot · In my arm/hand · In both legs ⚠ · Around my private parts or inner thighs ⚠ |
| 2.9 | "What makes it worse?" | multi-chips | Sitting long · Standing long · Bending forward · Bending backward · Walking · Lifting · Getting out of bed · Coughing/sneezing · Climbing stairs · Lying down |
| 2.10 | "What makes it better?" | multi-chips | Rest · Moving around · Lying down · Heat · Medicines · Nothing helps |
| 2.11 | "When is it worst?" | chips | Morning (stiff) · Through the day · Evening · At night · No pattern |

### Chapter 3 · Safety check (about 30 s; always shown)

Kynex says: *"A few quick safety questions. Most people answer 'no' to all of them."* Each is a yes-no.

| # | Question | If "Yes" |
|---|---|---|
| 3.1 | "Have you recently had trouble controlling your bladder or bowels?" | 🔴 **Stop** (urgent) |
| 3.2 | "Numbness around your private parts, buttocks or inner thighs?" | 🔴 **Stop** (urgent) |
| 3.3 | "Is weakness in your legs getting worse, or are you tripping/dropping your foot?" | 🔴 **Stop** (urgent) |
| 3.4 | "Did this start after a serious fall, accident or injury?" | 🟠 **Hold**: physio must review before exercise |
| 3.5 | "Have you ever had cancer, or lost weight without trying recently?" | 🟠 **Hold** |
| 3.6 | "Do you have a fever or feel generally unwell along with the pain?" | 🟠 **Hold** |
| 3.7 | "Is the pain constant at night, even when you lie still?" | 🟠 **Hold** |
| 3.8 | "Do you have chest pain, breathlessness or pain in the jaw/left arm?" | 🔴 **Stop**: "Please call 112 or go to the nearest hospital now." |
| 3.9 | "Have you had surgery in the last 3 months?" | 🟠 **Hold** (surgery details asked in 5.3) |
| 3.10 | "Are you pregnant or have you had a baby in the last 3 months?" *(women 18–55)* | 🟡 **Flag**: safe exercises only; physio review |

### Chapter 4 · Your daily life (about 1 min)

Adaptive **Kynex Function Check**: five items for the main area, each tapped on a 5-point scale with icons: *No difficulty · A little · Some · A lot · Can't do it* (scored 0–4, total 0–20).

| Main area | The five activities asked |
|---|---|
| Lower back / tailbone / buttock | Sitting for 30 minutes · Bending to pick something off the floor · Getting out of bed · Walking for 15 minutes · Lifting a bucket of water |
| Neck / upper back | Looking over your shoulder (e.g. reversing a car) · Reading or using a phone for 20 minutes · Sleeping through the night · Carrying a bag on your shoulder · Working at a desk for an hour |
| Hip | Putting on socks · Climbing stairs · Getting in/out of a car · Walking for 15 minutes · Sitting cross-legged or on the floor |
| Knee | Climbing stairs · Squatting or sitting on the floor · Getting up from a chair · Walking for 15 minutes · Kneeling for prayer or puja |
| Shoulder | Reaching an overhead shelf · Combing your hair · Fastening something behind your back · Sleeping on that side · Carrying shopping |

Then:

| # | Kynex says | Answer type | Options / notes |
|---|---|---|---|
| 4.6 | "How has pain affected your work in the last week?" | chips | Not at all · A little · I've missed hours · I've missed days · I can't work now |
| 4.7 | "How is your sleep?" | chips | Fine · Pain wakes me sometimes · Pain wakes me most nights |
| 4.8 | "Over the last 2 weeks, how often have you felt **little interest or pleasure in doing things**?" | chips | Not at all · Several days · More than half the days · Nearly every day *(PHQ-2 item 1, free to use)* |
| 4.9 | "…felt **down, depressed or hopeless**?" | chips | same *(PHQ-2 item 2)* |
| 4.10 | "…felt **nervous, anxious or on edge**?" | chips | same *(GAD-2 item 1)* |
| 4.11 | "…not been able to **stop or control worrying**?" | chips | same *(GAD-2 item 2)*. If PHQ-2 ≥ 3 or GAD-2 ≥ 3, flag 🟡 for the physio and show a kind support line. |

### Chapter 5 · Your health story (about 1 min)

| # | Kynex says | Answer type | Options / notes |
|---|---|---|---|
| 5.1 | "Have you had any scans for this?" | multi-chips | X-ray · MRI · CT · None. Optional: "Add a photo of the report" (camera / gallery). |
| 5.2 | "Has a doctor suggested surgery or an injection for this?" | chips | No · Injection · Surgery · Both |
| 5.3 | "How likely do you think it is that you'll need surgery in the next year?" | face-slider (0–10) | **Surgery intent**: QI Spine's key outcome, re-asked every 4 weeks. |
| 5.4 | "Any of these?" | multi-chips | Diabetes · High BP · Heart condition · Osteoporosis · Arthritis · Thyroid · Previous spine surgery · Joint replacement · None |
| 5.5 | "What have you already tried?" | multi-chips | Painkillers · Physiotherapy · Yoga · Massage · Injections · Ayurveda · Rest · Nothing yet |
| 5.6 | "Are you taking any regular medicines?" | text+voice (optional) | "Skip" allowed. |

### Chapter 6 · Your goal & your plan (about 1 min)

| # | Kynex says | Answer type | Options / notes |
|---|---|---|---|
| 6.1 | "Now the best part. What's one thing you want to do again without pain?" | cards + text+voice | Play with my grandchildren · Sit through a long journey · Walk to the temple/park · Play my sport · Work a full day · Sleep through the night · Travel · **Something else** (type or speak). Becomes the **Life Goal**; the AI makes an animated goal scene from it. |
| 6.2 | "Name up to 3 activities that are hard for you right now." | text+voice ×3 + 0–10 slider each | Patient-specific function score (PSFS style). Re-asked every 4 weeks. |
| 6.3 | "How many days a week can you exercise?" | chips | 2 · 3 (recommended) · 4 · 5 · Every day |
| 6.4 | "What time suits you best?" | time-picker | Sets the reminder. Options: Morning · Afternoon · Evening, then exact time. |
| 6.5 | "Do you have a little space and something to stand your phone on?" | yes-no | If no: show a 10-second tip (books, a chair, a stand); camera setup comes later. |
| 6.6 | "How confident do you feel about exercising at home?" | face-slider | 0–10 |

**Finish screen.**
- Confetti, then the Life Goal scene appears with its door closed: "This door opens as you get better."
- Centre patient: "Your physio will build your plan. You'll get a message when it's ready (usually within a few hours)."
- Direct patient: "Here's your starter plan. Your trial begins today, and our physio team will call you before it ends."

## 3. What the doctor sees (clinic platform)

One-page **evaluation summary**:
- name, age, main area plus other areas on a body thumbnail;
- duration and how it started;
- pain now and at its worst;
- travelling pain and nerve symptoms;
- what makes it worse or better;
- red flags (colour-coded);
- Function Check score (0–20) with each item;
- work, sleep and mood flags;
- scans, plus a photo if added;
- surgery advice and surgery intent;
- conditions and treatments already tried;
- the Life Goal and 3 personal activities;
- days per week and preferred time.

A **suggested plan** (from the temporary rules) sits beside it. The doctor edits it and taps **Approve**.

## 4. Red-flag handling

| Level | Patient sees | Clinic gets |
|---|---|---|
| 🔴 Stop (3.1–3.3) | "Thank you for telling me. These symptoms need a doctor **today**. Please don't start exercises yet. Our team is calling you now." Buttons: *Call the clinic* · *Call 112* | Instant urgent alert: centre physio, then central team after 60 s; call-back required. |
| 🔴 Stop (3.8) | "Please call **112** or go to the nearest hospital now. This may not be related to your back." | Urgent alert logged |
| 🟠 Hold | "Thanks. A physio will look at this before you start, usually within a few hours." | Review task in the queue; exercises locked until approved. |
| 🟡 Flag | Normal flow continues | Flag shown on the evaluation summary |

Outside 8am–8pm, every stop message also says: *"Our team will call you at 8am. If it gets worse, stop, rest, and call the emergency helpline (112), an ambulance (108) or go to the nearest hospital."*

## 5. Scores we store (for tracking recovery)

| Score | From | Repeated |
|---|---|---|
| Pain now / worst (0–10) | 2.5, 2.6 | Every session check-in (pain now) and every 2 weeks (worst) |
| Kynex Function Check (0–20) | Chapter 4 | Every 2 weeks |
| Personal activities (0–10 ×3) | 6.2 | Every 4 weeks |
| Surgery intent (0–10) | 5.3 | Every 4 weeks |
| Mood (PHQ-2 0–6, GAD-2 0–6) | 4.8–4.11 | Every 4 weeks |
| Work impact | 4.6 | Every 4 weeks |
| Confidence (0–10) | 6.6 | Every 4 weeks |
| "Would you recommend Kynex?" (0–10) | — | Week 4 and the end of the programme |

These are the numbers the progress screen, the physio trends and QI Spine's outcome reports use.
