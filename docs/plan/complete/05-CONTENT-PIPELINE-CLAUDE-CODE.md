# Kynex content pipeline (Claude Code)

*Kynex by QI Spine · 2 Dec 2026 · How Claude Code makes every exercise video, voice line and translation, with you approving at each gate. Method based on the "Claude video editing" workflow (style notes, storyboard first, stop and wait, self-checks, saved as a skill).*

## 1. The idea in one paragraph

The **Google Sheet is the master**. Claude Code reads it, and for each exercise:
1. writes the prompts;
2. draws still frames for you to approve;
3. turns the approved stills into video with Google Veo;
4. records the voice in 7 Indian languages with Sarvam (Arabic with Google);
5. assembles the final clip with captions;
6. checks its own work;
7. hands it to a physio for sign-off.

You approve; Claude does the rest. Every step shows the cost first and waits for "go".

## 2. What runs where

| Piece | Tool | Cost |
|---|---|---|
| Master data | **Google Sheet** "Kynex Content Master". Tabs: Exercises, Form faults, Voice lines, App labels, Translations, Life Goals, Jobs | Free |
| The worker | **Claude Code** (desktop app, Opus 5.5, high effort) on the project folder | Your Max plan |
| Still images (coach, storyboards, Life Goal scenes) | **Nano Banana** (Gemini image model) via the Gemini API | A few rupees per image |
| Video clips | **Veo 3.1 Fast** (image-to-video) via the Gemini API | About $0.12 per second |
| Translation | **Sarvam Translate** | About ₹2 per 1,000 characters |
| Voice, 7 Indian languages | **Sarvam Bulbul** | About ₹3 per 1,000 characters |
| Voice, Arabic | **Google Text-to-Speech** | Free tier covers it |
| Cutting, joining, captions | **FFmpeg** (free, installed by Claude Code) | Free |
| Self-check of speech | **Whisper** (free, runs on the PC) | Free |
| Final storage | AWS S3 (Mumbai), later bundled into the app | Small |

**Keys:**
- kept in a local `.env` file that is never committed;
- copied to AWS Secrets Manager when production is set up;
- Claude never pastes keys into chat.

## 3. Folder layout (one "editing room" per job)

```
content/
  style/
    kynex-video-style.md      the rule book: coach, set, light, colours, camera, pace, captions
    coach/                    approved Kynex Coach reference images (front, side, back)
    set/                      approved studio set reference images
  jobs/
    LB01-pelvic-tilt/
      input/                  prompts and script pulled from the sheet
      reference/              coach + set references used
      storyboard/             still frames + review page + your comments
      assets/                 video clips, voice files per language
      output/                 final clips per language + QC report
  tools/                      the scripts Claude Code writes and runs
.claude/skills/kynex-content/SKILL.md   the saved workflow
```

## 4. The steps for one exercise (gates in bold)

1. **Pull:** read the exercise row, its form faults and its voice lines from the sheet.
2. **Style check:** load the rule book and the approved coach and set references. Every frame must match them.
3. **Storyboard:**
   - draw the start position, the middle and the end of the movement as stills;
   - draw one still per wrong-form clip;
   - Claude compares its own stills with the rule book and fixes mistakes first.
4. **Gate 1, your review:** a review page opens showing each still with its timing and words. Click any still to leave a comment (like Google Docs). Claude fixes only what you mention and replies under each comment. You type **"storyboard approved"**.
5. **Cost check:** "This exercise will use 26 seconds of Veo Fast, about $3.10. Go?" It waits.
6. **Build:**
   - turn the approved stills into video clips (image-to-video), so the coach never changes;
   - make the demo loop and the wrong-form clips.
7. **Voice:**
   - translate any missing lines with Sarvam (marked "machine" until a reviewer approves);
   - record each line in each language;
   - one fixed voice per language, so the voice is the same in every exercise.
8. **Assemble:** FFmpeg joins the clips, sets the loop, adds captions (Inter font, safe margins) and mixes the voice.
9. **Self-check:**
   - a frame from every cut;
   - no black frames;
   - text away from phone edges;
   - loudness;
   - Whisper transcribes the finished voice and compares it with the script, so a missing word is caught.

   Claude writes a short report: built, fixed, and could not check.
10. **Gate 2, physio check:** the physio watches the final clip (form, safety, tempo) and marks it **Approved** or **Redo + note** in the sheet. Only approved clips go into the app.
11. **Gate 3, language check:** each language reviewer listens to their language and marks it approved in the Translations tab.
12. **Publish:**
    - upload to S3;
    - update the Jobs tab with the status, cost and file links.

## 5. One-time setup (before the first exercise)

| # | Task | Who |
|---|---|---|
| 1 | Create the Sarvam and Google Cloud accounts, switch on the APIs, set a monthly budget alert (for example $300) | You (tell me when done) |
| 2 | Put the keys into `.env` on the PC | You, with Claude's instructions |
| 3 | Move the exercise sheet into Google Sheets and add the Life Goals and Jobs tabs | Claude |
| 4 | Write the rule book `kynex-video-style.md` | Claude drafts, you approve |
| 5 | **Design the Kynex Coach:** Claude makes 3 options with Nano Banana (front, side, back each), you pick one. This reference drives every video. | Claude, then you |
| 6 | **Design the set:** a warm QI Spine studio (cream walls, navy mat, orange accent). 3 options, you pick. | Claude, then you |
| 7 | **Pick the voices:** Claude records the same 3 sentences with 3 or 4 Sarvam voices per language; you pick one per language | Claude, then you |
| 8 | Save the whole workflow as the Claude skill `kynex-content` | Claude |

## 6. Pilot, then batches

- **Pilot (by Wed 9 Dec):** 3 exercises end to end: LB01 Pelvic tilt, KN01 Sit to stand, SH01 Shoulder front raise. Measure:
  - real cost;
  - time;
  - how many retries were needed;
  - the physio's verdict.
- **Decision on 9 Dec:**
  - if the physio approves, run the other 57 in batches of 10, 2 batches per week;
  - if a movement can't be made accurately, those exercises are filmed instead.
- **Batches:** each batch has one storyboard review session (about 30 minutes for you) and one physio review session.
- **Done by Sat 26 Dec:** all 60 exercises, 129 wrong-form clips and 7 + 1 languages.

## 7. Also produced by the same pipeline

- **Onboarding tutorial video** (step h): storyboard first, then the build.
- **Life Goal scenes:** 5 stages per goal for the chosen option (painting or mist).
- **Recovery Body renders.**
- **App voice lines and questionnaire voice** in all languages.
- **Recovery certificate background art.**

## 8. Budget estimate

| Item | Estimate |
|---|---|
| Veo video, all 60 exercises + 129 wrong-form clips, with retakes | about $500 (about ₹42,000) |
| Nano Banana stills (storyboards, coach, Life Goals) | about $50 |
| Sarvam translation + voice, 7 languages, with retakes | about ₹8,000 |
| Google Arabic voice, Places, Sheets | Mostly free tier |
| **Total for launch content** | **about ₹55,000 to ₹60,000** |

## 9. Rules Claude follows (saved in the skill)

- Never spend money without showing the cost and getting "go".
- Never build video before the storyboard is approved.
- Fix only what was commented; leave everything else unchanged.
- Never invent clinical content; every instruction comes from the sheet.
- Every clip passes the self-check, then the physio, before it reaches the app.
- No patient data ever goes to Google, Sarvam or any AI service; only exercise content.
- Keys stay in `.env`; nothing secret is committed or pasted.
