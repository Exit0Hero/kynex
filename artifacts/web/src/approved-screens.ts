/**
 * Every approved screen of the patient app (next look, version 3.3, D-082, and the changes of 12 Dec, D-098),
 * and where it lives. The project head, 12 Dec 2026: "With every update, I need to make sure that all the screens
 * are there." approved-screens.test.ts, part of `pnpm check`, fails when one of them disappears.
 *
 * Removing or replacing a screen needs the project head's yes first; then change this list with it.
 * The voice screens (D-085, D-097) are checked in lib/assistant/approved.test.ts.
 *
 * `in` names files (from src/) and, for each, things that must still be in them: the words on the screen, or the
 * line that puts the screen in the app.
 */
/** Fork (29 Dec 2026 upstream sync): upstream's approved camera screens are not in this fork, because the fork keeps the camera
 * screens validated in the seven-day sprint (docs/camera-evidence/2026-12-29_upstream-camera-overlap.md). They stay listed and run as
 * TODO until the project head decides; they are not deleted and do not pass silently. */
export const CAMERA_SCREENS_KEPT = "fork keeps the sprint-validated camera screens; upstream's approved version awaits the project head's decision";

export interface ApprovedScreen {
  /** Set only for an approved screen this fork does not have yet, with the reason. The test reports it as TODO. */
  forkPending?: string;
  screen: string;
  in: Record<string, string[]>;
}

export const APPROVED_SCREENS: ApprovedScreen[] = [
  // Start-up
  { screen: "Welcome", in: { "components/next/Welcome.tsx": ["Let us begin", "Coming from a QI Spine clinic?"], "pages/SignIn.tsx": ["<WelcomeIntro"] } },
  { screen: "What you get: your physio", in: { "components/next/Welcome.tsx": ["Your own physio, with you every day"] } },
  { screen: "What you get: the camera", in: { "components/next/Welcome.tsx": ["The camera counts and corrects"] } },
  { screen: "What you get: Kynex", in: { "components/next/Welcome.tsx": ["Just talk to Kynex"] } },
  // Fork: the WelcomeBack "go Home or restart" screen is open testing and is not in this fork (CLAUDE.md); the start-up
  // plays again after a test account's own "Start again" in Account.
  { screen: "Start-up again after Start again (test accounts)", in: { "App.tsx": ["introDue()", "<WelcomeIntro"], "pages/patient/V2Screens.tsx": ["replayIntro(true)"] } },

  // Sign-up questions
  // THE SIGN-UP PEOPLE SEE (approved and switched on 23 Dec 2026, version 4 drawings): the project head's 12 questions,
  // by talking or by tapping. KYNEX_NEW_SIGNUP=off on the server brings back the sign-up of before.
  { screen: "The 12: the first screen, talk or tap", in: { "pages/patient/QuestionnaireTwelve.tsx": ["How would you like to take the assessment?", "Talk to Kynex", "Answer on the screen", "You can change at any time. Your answers are kept."] } },
  // THE ORDER (drawings of 28 Dec 2026, approved the same day): details, place and visit without any voice, then the choice every time.
  { screen: "The 12: the order, basic details, where they live, the visit, and only then talk or tap, asked every time", in: { "pages/patient/QuestionnaireTwelve.tsx": ["const SILENT", "useState<Way | null>(null)", "const choosing"], "components/centres/LocationStep.tsx": ["!signup && <KynexAI"], "components/centres/CentreVisit.tsx": ["!signup && <KynexAI"] } },
  { screen: "The 12: coming back later, how far they got", in: { "pages/patient/QuestionnaireTwelve.tsx": ["WELCOME_BACK.title(", "WELCOME_BACK.sub("], "lib/signup12/words.ts": ["Welcome back, ${name}. How would you like to carry on?", "Talk to me, or tap your answers."] } },
  { screen: "The 12: the microphone pop-up, only after Talk to Kynex", in: { "pages/patient/QuestionnaireTwelve.tsx": ["<PermissionFlow", 'only="microphone"', "micFirst("] } },
  { screen: "The 12: Can you hear me, only the first time on each phone", in: { "pages/patient/QuestionnaireTwelve.tsx": ["VOLUME.ask[lang]", "heardBefore()", "VOLUME.again[lang]"], "lib/signup12/words.ts": ["Can you hear me?", "If my voice is too soft, please turn up the volume", "Yes, I can hear you", "Say it again"] } },
  { screen: "The 12: talking, the answers in sight, what was said ticked, and a tap works too", in: { "pages/patient/QuestionnaireTwelve.tsx": ["function PlacesTalk", "{talk && card}", "two={!!card"], "lib/signup12/words.ts": ["Say one, or tap it.", "Say all that apply, or tap them."] } },
  { screen: "The 12: does it go down your leg, which leg and how far, talking and tapping (wording to be checked by a physio)", in: { "pages/patient/QuestionnaireTwelve.tsx": ["function LegChoice", 'at === "leg"', "setLegOpen(true)"], "lib/signup12/words.ts": ["Does it go down your leg?", "Which leg?", "How far down?", "It does not", "To the buttock", "Below the knee"] } },
  // WHERE DO YOU LIVE, AND THE CENTRES NEAR YOU (drawings approved 26 Dec 2026, with the project head's changes).
  { screen: "Where do you live: a city, an area or a PIN code, after the basic details, before talk or tap", in: { "pages/patient/QuestionnaireTwelve.tsx": ["<LocationStep", 's.placeDone ? orHeld(s, s.next ?? "alone") : "place"'], "components/centres/LocationStep.tsx": ["L.where[lang]", "CITIES.map"], "lib/centres/words.ts": ["Where do you live?", "City, area or PIN code"] } },
  { screen: "Where do you live: a city with centres, then the nearest", in: { "components/centres/LocationStep.tsx": ["goodNews(r, lang)", "L.find[lang]"], "lib/centres/words.ts": ["Good news. We have", "Find my nearest"] } },
  { screen: "Where do you live: the nearest centre first, with Check another location and nothing about work", in: { "components/centres/LocationStep.tsx": ["listTitle(", "L.another[lang]", "L.visit[lang]", "L.directions[lang]"], "lib/centres/words.ts": ["Closest to you", "Check another location", "I’d like to visit", "Is there any other location you'd like to check out as well?"] } },
  { screen: "Where do you live: no centre there, continue with the app", in: { "components/centres/LocationStep.tsx": ["noneIn(page.place, lang)", "L.plan[lang]", "L.carryOn[lang]"], "lib/centres/words.ts": ["A plan set by a QI Spine specialist doctor", "Continue with the app", "See our centres in other cities"] } },
  { screen: "Where do you live: every centre, city by city", in: { "components/centres/LocationStep.tsx": ["L.ours[lang]", "all.data?.regions.map"] } },
  { screen: "Where do you live: by talking, read back when unsure", in: { "components/centres/LocationStep.tsx": ["signupVoice.current = {", "L.right[lang]"], "lib/centres/words.ts": ["Have I got this right?"] } },
  { screen: "Booking calendar: a day, then a time, not-free ones in sight but grey", in: { "App.tsx": ["<CentreVisitPage"], "components/centres/LocationStep.tsx": ["<CentreVisit "], "components/centres/CentreVisit.tsx": ["nx-vcal", "nx-vtabs", "nx-vslots", "bookButton("], "lib/centres/visit-words.ts": ["When would you like to visit?", "Not free", "Choose a time"] } },
  { screen: "Booking calendar: booked, with Directions, Change the time, Cancel and the Test booking line", in: { "components/centres/CentreVisit.tsx": ["nx-vok", "V.test[lang]", "V.change[lang]", "V.cancel[lang]"], "lib/centres/visit-words.ts": ["Your visit is booked.", "Test booking. The centre has not been told yet."] } },
  { screen: "Booking calendar: change, cancel asked once, and a time someone else took first", in: { "components/centres/CentreVisit.tsx": ["nowLine(", "moveButton(", "V.keep[lang]", "V.yesCancel[lang]", "whyNot("], "lib/centres/visit-words.ts": ["Your visit now:", "Cancel this visit?", "has just been taken. Please choose another time."] } },
  // Kept from the sign-up of before at the project head's word (screen recording, 23 Dec 2026), and not counted.
  { screen: "The 12: gender, before question 1, not counted", in: { "pages/patient/QuestionnaireTwelve.tsx": ['at === "gender"', "GENDER_Q", "Before we begin"], "lib/signup12/words.ts": ["Prefer not to say"] } },
  // Changed by the owner, 29 Dec 2026: age comes from the date of birth (no age ruler), and each height or weight ruler starts
  // unanswered, with "I don't know" (lib/body-measures.ts). D-055 mockups shown 30 Dec 2026.
  { screen: "The 12: height and weight on the rulers, each set or \"I don't know\" (age from the date of birth)", in: { "pages/patient/QuestionnaireTwelve.tsx": ["<BodyPage", "Number: height", "Number: weight"], "pages/patient/QuestionnaireClassic.tsx": ["export function BodyPage", "<MeasureRuler"], "components/next/MeasureRuler.tsx": ["<Ruler", "I don't know", "Not set yet"] } },
  // "The QI Spine way" was taken out of the 12 by the project head on 29 Dec 2026.
  { screen: "The 12: You are not alone, between question 12 and the summary", in: { "pages/patient/QuestionnaireTwelve.tsx": ['"alone"', "You are not alone"], "pages/patient/QuestionnaireClassic.tsx": ["You are not alone"] } },
  { screen: "The 12: the front and back body figure for question 1, with the nine places", in: { "pages/patient/QuestionnaireTwelve.tsx": ["<BodyFigure", "only={PLACES", "Touch the body where it hurts."], "components/next/BodyFigure.tsx": ["only?: string[]"] } },
  { screen: "Every sign-up page: the main button in sight without scrolling, and Save and finish later at the top", in: { "components/signup12/parts.tsx": ["export function Page12", "nx-s12-foot"], "components/FinishLater.tsx": ["Save and finish later"], "pages/patient/QuestionnaireTwelve.tsx": ["<FinishLater", "useTapPause("], "pages/patient/QuestionnaireClassic.tsx": ["<FinishLater", "useTapPause(", "moveOnFrom("] } },
  { screen: "The 12: one question at a time, counted 1 of 10 (1 of 12 with the safety check on), tap the answer", in: { "pages/patient/QuestionnaireTwelve.tsx": ["<Bar12", "<ChooseOne", "<Many", "<Places", "countOf(n, total, en)"], "components/signup12/parts.tsx": ["export function ChooseOne", "export function ChooseAll", "length: total"] } },
  { screen: "The 12: question 1, the place, the exact spot and how bad it is", in: { "pages/patient/QuestionnaireTwelve.tsx": ["function Places", "where exactly?", "how bad is it?"], "lib/signup12/words.ts": ["Low: some discomfort", "Some things are hard to do", "I can't do my regular activities", "I am in bed and can't move"] } },
  // Switched off by the project head on 29 Dec 2026 (KYNEX_SAFETY_CHECK=on brings them back); the screens are kept.
  { screen: "The 12: the safety check is not asked, and the summary says so", in: { "lib/signup12/words.ts": ["Not asked", "state.notAsked"], "pages/care/ClinicPatientsPage.tsx": ["Safety check: not asked"] } },
  { screen: "The 12: the safety questions, answered on the screen and never from what was said", in: { "pages/patient/QuestionnaireTwelve.tsx": ["function SafetyQuestion", "Kynex is asking", "None of the others", "<ConfirmStop", "This is a safety question."], "lib/signup12/words.ts": ["Safety check"] } },
  { screen: "The 12: after a worrying answer, Please call your clinic", in: { "pages/patient/QuestionnaireTwelve.tsx": ["<StopScreen"], "pages/patient/QuestionnaireConversation.tsx": ["export function StopScreen", "Please call your clinic"] } },
  { screen: "The 12: the round style (24 Dec drawings, approved 26 Dec): one pill, round marks, no squares", in: { "components/signup12/parts.tsx": ["<OneRow", "<ManyRow", "<ElseRow", 'round ? "nx-round" : ""'], "lib/signup12/words.ts": ["Choose one", "Choose all that apply", "Something else"] } },
  { screen: "The 12: the first screen's two round choices", in: { "pages/patient/QuestionnaireTwelve.tsx": ["In your own words", "Tap your answers"] } },
  { screen: "The 12: the long safety question in two parts that count as one", in: { "lib/signup12/words.ts": ["export function safetyParts", "And any of these?"], "pages/patient/QuestionnaireTwelve.tsx": ["safetyParts(q)"] } },
  { screen: "The 12: talking, several answers kept, and anything else", in: { "lib/signup12/words.ts": ["Is there anything else that makes it worse?", "is not on the list, so I kept your own words."], "pages/patient/QuestionnaireTwelve.tsx": ["moreAsk(", "ownKept("] } },
  { screen: "The 12: talking, two answers where only one fits", in: { "lib/signup12/words.ts": ["For the pain you have now, which is closer?"], "pages/patient/QuestionnaireTwelve.tsx": ["I heard two answers. Say one, or tap it.", "Your own words are kept too."] } },
  { screen: "The tour of Home never opens over the plan, the detailed assessment or the movement test after sign-up", in: { "components/onboarding/SecuritySteps.tsx": ['["/plan", "/questionnaire/detailed", "/movement-tests"]', "AFTER_SIGN_UP.some("] } },
  { screen: "The 12: talking, Kynex asks and listens, and does not ask again", in: { "pages/patient/QuestionnaireTwelve.tsx": ["signupVoice.current = {", "You said", "Kynex is listening", "said12("], "lib/signup12/words.ts": ["export function spokenFor", "export function sayHint"] } },
  { screen: "The 12: changing from one way to the other, answers kept", in: { "pages/patient/QuestionnaireTwelve.tsx": ["<SwitchWay", "Your answers so far are kept."], "components/signup12/parts.tsx": ["export function SwitchWay"], "lib/signup12/words.ts": ["Talk to Kynex instead", "Answer on the screen instead"] } },
  { screen: "The 12: if the microphone is refused, the screen way starts", in: { "pages/patient/QuestionnaireTwelve.tsx": ['ai.state === "nomic"', "We will use the screen.", "How to turn the microphone on"] } },
  { screen: "The 12: Here's what I understood", in: { "pages/patient/QuestionnaireTwelve.tsx": ["Here’s what I understood", "Yes, that’s right", "Tap any line to change just that answer.", "What Kynex knows so far"], "lib/signup12/words.ts": ["export function summaryOf", "Down the leg", "Told by a doctor"] } },
  { screen: "The 12: the first picture, only what the patient said", in: { "pages/patient/QuestionnaireTwelve.tsx": ["Here is your first picture.", "Start the detailed assessment", "4 short parts. Stop at any time, your answers are kept.", "Later"], "lib/signup12/words.ts": ["export function pictureOf"] } },
  // THE DETAILED ASSESSMENT after sign-up (approved 26 Dec 2026, "Build as drawn"), in the round style (D-194).
  { screen: "Detailed assessment: the four parts", in: { "App.tsx": ['path="/questionnaire/detailed"', "<DetailedPage"], "pages/patient/DetailedAssessment.tsx": ["partRows", "T.fourParts"], "lib/detailed/words.ts": ["Your detailed assessment", "Your pain", "Your day and night", "Your health", "Your life and goals", "Four short parts. Stop after any question, your answers are kept."] } },
  { screen: "Detailed assessment: choose one, choose all that apply, something else, all round", in: { "pages/patient/DetailedAssessment.tsx": ["function Ask", "<OneRow", "<ManyRow", "<ElseRow", "<PainSlider", "<FinishLater"], "components/detailed/parts.tsx": ["export function RoundBar", "export function OneRow", "export function ManyRow", "export function ElseRow"], "lib/detailed/words.ts": ["Choose one", "Choose all that apply.", "You already told me about"] } },
  { screen: "Pain is one slider everywhere, 0 No pain to 10 Worst imaginable, nothing chosen until it is touched; never number buttons (26 Dec 2026)", in: { "components/next/PainSlider.tsx": ["Slide to choose", "No pain", "Worst imaginable", "Not chosen yet"], "components/ui.tsx": ["<PainSlider"], "pages/patient/DetailedAssessment.tsx": ["<PainSlider"], "components/signup12/LaterQuestion.tsx": ["<PainSlider"], "pages/patient/SessionPlayer.tsx": ["<PainSlider", "<PainScale"], "pages/TalkPage.tsx": ["<PainScale"] } },
  { screen: "Detailed assessment: the safety question, answered on the screen and never from what was said", in: { "pages/patient/DetailedAssessment.tsx": ["function Safety", "Kynex is asking", "None of the others", "This is a safety question."], "lib/detailed/words.ts": ["I ask everyone."] } },
  { screen: "Detailed assessment: a part is done, carry on or finish later", in: { "pages/patient/DetailedAssessment.tsx": ["breakAt", "T.finishLater"], "lib/detailed/words.ts": ["is done. Thank you.", "Carry on now, or finish later. Your answers are kept."] } },
  { screen: "Detailed assessment: talking, the answers kept are shown and not asked again", in: { "pages/patient/DetailedAssessment.tsx": ["signupVoice.current = {", "You said", "keptLine("], "lib/detailed/words.ts": ["will not ask them again"] } },
  { screen: "Detailed assessment: adding a report after scans and tests", in: { "pages/patient/DetailedAssessment.tsx": ["function Reports", "<ScanSheets"], "components/Scans.tsx": ["export function ScanSheets"] } },
  { screen: "Detailed assessment: what happens next, for a centre patient and for an app-only patient", in: { "pages/patient/DetailedAssessment.tsx": ["function End", "That is everything.", "Book my visit", "Do the movement test", "A video call with your physio"] } },
  { screen: "Detailed assessment on Home until it is done", in: { "components/Scans.tsx": ["<DetailedCard"], "components/detailed/HomeCard.tsx": ["4 short parts for your physio", "Start now", "Continue", "parts done"], "components/signup12/LaterQuestion.tsx": ["Today’s question", "<DetailedSlim"] } },
  { screen: "The 12 in everyday Hinglish (D-100)", in: { "lib/signup12/words.ts": ["export const HI", "दर्द कहाँ है, और वहाँ कितना है?", "इनमें से कोई नहीं"] } },
  { screen: "Later, on Home: one question from Kynex, at most one a day", in: { "pages/PatientHome.tsx": ["<KynexAsks"], "components/Scans.tsx": ["<LaterQuestion"], "components/signup12/LaterQuestion.tsx": ["A question from Kynex", "Kynex is asking", "Not now", "Thank you. That is saved.", "I will ask again another day.", "laterQuestion.current ="] } },

  // The sign-up of before (KYNEX_NEW_SIGNUP=off): one question at a time from the published sheet.
  { screen: "One switch chooses the sign-up: the 12 unless it is off", in: { "pages/patient/QuestionnairePage.tsx": ["<QuestionnaireTwelve", "<QuestionnaireClassic", "<QuestionnaireConversation", "fetchMode"], "lib/signup/api.ts": ["/questionnaire/mode"] } },
  { screen: "About you: gender (today's sign-up)", in: { "components/questionnaire/QuestionInput.tsx": ['options.includes("Male")', "nx-tiles"], "pages/patient/QuestionnaireClassic.tsx": ["Hey Kynex"] } },
  { screen: "Sign-up questions in Hindi, D-100 (today's sign-up)", in: { "pages/patient/QuestionnaireClassic.tsx": ["questionText(", "optionText("], "lib/questions-hi.ts": ["QUESTIONS_HI"] } },
  { screen: "Age, height and weight (today's sign-up)", in: { "pages/patient/QuestionnaireClassic.tsx": ["<BodyPage", "Your age, height and weight", "<Ruler"] } },
  { screen: "The QI Spine way (today's sign-up)", in: { "pages/patient/QuestionnaireClassic.tsx": ['info: "way"', "With QI Spine and Kynex"] } },
  { screen: "You are not alone (today's sign-up)", in: { "pages/patient/QuestionnaireClassic.tsx": ['info: "stats"', "You are not alone"] } },
  { screen: "Do not lose heart (today's sign-up)", in: { "pages/patient/QuestionnaireClassic.tsx": ['info: "tried"', "You have already tried. That takes effort."] } },
  { screen: "Summary for the physio (today's sign-up)", in: { "pages/patient/QuestionnaireClassic.tsx": ["This is what your physio will see"] } },
  { screen: "Preparing your Kynex (today's sign-up)", in: { "pages/patient/QuestionnaireClassic.tsx": ["<Preparing", "Preparing your Kynex"] } },
  { screen: "Thank you for trusting us (today's sign-up)", in: { "pages/patient/QuestionnaireClassic.tsx": ["<Ready", "Thank you for trusting us"] } },

  // The earlier conversation (version 2 drawings, 23 Dec 2026), replaced by the 12 before any patient saw it. It is
  // reachable only with KYNEX_NEW_SIGNUP=conversation and is kept so its checks keep running.

  { screen: "Conversation: one answer fills many things (\"You said\", \"Also understood, and put where it belongs\")", in: { "pages/patient/QuestionnaireConversation.tsx": ["<Conversation", "stepsFor("], "components/signup/Conversation.tsx": ["You said", "You typed", "Also understood, and put where it belongs", "Hey Kynex"], "lib/signup/api.ts": ["/questionnaire/understand"] } },
  { screen: "Conversation: Kynex does not ask again", in: { "components/signup/Conversation.tsx": ["Already answered, so Kynex does not ask"] } },
  { screen: "Conversation: the sentence with blanks, voice and touch on the same screen", in: { "components/signup/parts.tsx": ["nx-sent", "nx-bl", "export function Picker", "export function TypeBox", "Or type it in your own words"], "lib/signup/moments.ts": ["My {2.1} has hurt for {2.3}.", "{2.1} में दर्द है। कब से: {2.3}।"] } },
  { screen: "Conversation: one follow-up (which leg)", in: { "lib/signup/moments.ts": ["Which leg?", "x.side"] } },
  { screen: "The profile Kynex builds (\"What Kynex knows so far\")", in: { "components/signup/Pages.tsx": ["What Kynex knows so far", "Kynex is not sure", "Still to ask", "Kynex will remember"] } },
  { screen: "How it is used", in: { "components/signup/Pages.tsx": ["What you told Kynex shapes what comes next", "Your physio decides the plan. Kynex only suggests.", "Coming soon"] } },
  { screen: "Safety check: asked directly, one by one", in: { "pages/patient/QuestionnaireConversation.tsx": ["<SafetyCheck", "<ConfirmStop"], "components/signup/Pages.tsx": ["I ask everyone, and I ask each one directly.", "Kynex is asking", "None of these"] } },
  { screen: "Here's what I understood", in: { "pages/patient/QuestionnaireConversation.tsx": ["<Understood"], "components/signup/Pages.tsx": ["Here’s what I understood", "Yes, that’s right", "Change something"] } },
  { screen: "Here is your first picture", in: { "pages/patient/QuestionnaireConversation.tsx": ["<FirstPicture"], "components/signup/Pages.tsx": ["Here is your first picture.", "Do the short movement test", "Later"] } },
  { screen: "Movement test (a sample until the physio confirms the list)", in: { "App.tsx": ["<MovementTestsPage"], "pages/patient/MovementTests.tsx": ["Stop, it hurts", "How is your pain now?", "Sample test"], "lib/signup/tests.ts": ["NOT CONFIRMED BY A PHYSIO"] } },
  { screen: "After \"Stop, it hurts\"", in: { "pages/patient/MovementTests.tsx": ["We have stopped.", "Your physio has been told", "Tell your physio more", "call 112"] } },
  { screen: "The round Kynex button on the conversation screens, bottom right (as drawn)", in: { "components/signup/Conversation.tsx": ["<KynexAI"], "components/signup/Pages.tsx": ["<KynexAI"], "components/signup/parts.tsx": ["Or tap the button below and say it."] } },
  { screen: "About you: gender", in: { "components/questionnaire/QuestionInput.tsx": ['options.includes("Male")', "nx-tiles"] } },
  { screen: "Sign-up questions in Hindi (D-100)", in: { "components/signup/parts.tsx": ["hintOf(", "phrase("], "lib/signup/moments.ts": ["questionText(", "optionText("], "lib/questions-hi.ts": ["QUESTIONS_HI"] } },
  { screen: "Age, height and weight", in: { "components/signup/parts.tsx": ["<Scale", "<Ruler"] } },
  { screen: "The QI Spine way", in: { "pages/patient/QuestionnaireConversation.tsx": ['info: "way"', "With QI Spine and Kynex"] } },
  { screen: "Where it hurts (body picture)", in: { "components/questionnaire/QuestionInput.tsx": ['type === "Body map"', "<BodyFigure"], "components/next/BodyFigure.tsx": ["export function BodyMark"] } },
  { screen: "You are not alone", in: { "pages/patient/QuestionnaireConversation.tsx": ['info: "stats"', "You are not alone"] } },
  { screen: "Do not lose heart", in: { "pages/patient/QuestionnaireConversation.tsx": ['info: "tried"', "You have already tried. That takes effort."] } },
  { screen: "Preparing your Kynex", in: { "pages/patient/QuestionnaireConversation.tsx": ["<Preparing", "Preparing your Kynex"] } },

  // Home
  { screen: "Home: plan week, today's session, pain level", in: { "pages/PatientHome.tsx": ["Your recovery plan", "Start session", "Your pain level"] } },
  { screen: "Home: after the session", in: { "pages/PatientHome.tsx": ["See result", "book a session with your physio"] } },
  // Adding scan reports (drawings approved by the project head on 24 Dec 2026).
  { screen: "Scan reports: the offer on Home, and Not now", in: { "pages/PatientHome.tsx": ["<KynexAsks"], "components/Scans.tsx": ["Add a report", "Your physio can then read them before your next session.", "You can add a report at any time from Care."], "lib/scans.ts": ["Would you like to add your"] } },
  { screen: "Scan reports: before the first one", in: { "components/Scans.tsx": ["Before you add a report", "Only you and your care team can see it.", "You can remove it at any time.", "I agree. Continue"] } },
  { screen: "Scan reports: which report, photo or file, added", in: { "components/Scans.tsx": ["Which report is this?", "Take a photo", "Choose a file", "Add another report", "Done"] } },
  { screen: "Scan reports: the list, removing and opening one", in: { "components/Scans.tsx": ["Your reports", "Add another", "It will be taken away for you and for your care team.", "Keep it", "Open the PDF"], "pages/patient/V2Screens.tsx": ["<CareScans", "Scan reports"] } },
  { screen: "Talk to your physio", in: { "pages/PatientHome.tsx": ["<PhysioSheet", "How would you like to reach your physio?"] } },
  { screen: "Pick a day, pick a time, Booked", in: { "pages/PatientHome.tsx": ["<QuickBook"], "components/next/QuickBook.tsx": ["Which day suits you?", "What time suits you?", "Booked"] } },
  { screen: "Report extreme pain, and Sent", in: { "pages/PatientHome.tsx": ["<ExtremePainSheet", "Shall I send this alert to your physio now?", "Sent to your physio"] } },

  // The session
  { screen: "Session start: pain, four small things, exercises", forkPending: CAMERA_SCREENS_KEPT, in: { "pages/patient/SessionPlayer.tsx": ["How is your pain right now?", "<FourThings"], "components/next/FourThings.tsx": ["Good light", "Wipe the lens", "Phone on the floor", "Face the phone"] } },
  { screen: "Lining up the phone (level)", forkPending: CAMERA_SCREENS_KEPT, in: { "components/ExerciseRun.tsx": ["useLevel(", "nx-lvl", "nx-fog", "Lean the phone back a little"] } },
  { screen: "Lined up", forkPending: CAMERA_SCREENS_KEPT, in: { "components/ExerciseRun.tsx": ["Perfect. Stay there."] } },
  { screen: "Counting on the camera", forkPending: CAMERA_SCREENS_KEPT, in: { "components/ExerciseRun.tsx": ["nx-cnt", "object-contain", "drawHighlight("] } },
  { screen: "Going wrong: card and red part", forkPending: CAMERA_SCREENS_KEPT, in: { "components/ExerciseRun.tsx": ["nx-wrong", "snapHighlight("] } },
  { screen: "Camera and tutorial side by side, tap to swap", forkPending: CAMERA_SCREENS_KEPT, in: { "components/ExerciseRun.tsx": ["nx-lay", "Watch the exercise large", "Show my camera large"] } },
  { screen: "A rep with a slip still counts (\"need a correction\")", forkPending: CAMERA_SCREENS_KEPT, in: { "components/ExerciseRun.tsx": ["need a correction", "That one counts. One small tip: "] } },
  { screen: "A turn each way is one rep (two halves)", forkPending: CAMERA_SCREENS_KEPT, in: { "components/ExerciseRun.tsx": ["nx-ring2", "nx-halves", "bothWays(", "Now turn slowly to your"], "lib/guidance.ts": ["Turn to your left first, then to your right."] } },
  { screen: "Rest", forkPending: CAMERA_SCREENS_KEPT, in: { "components/ExerciseRun.tsx": ["nx-restbar", "set by your physio"] } },
  { screen: "Video exercise", in: { "components/ExerciseRun.tsx": ["<VideoStage"], "components/next/VideoStage.tsx": ["nx-swap", "nx-restbar"] } },
  { screen: "Exercise complete", forkPending: CAMERA_SCREENS_KEPT, in: { "pages/patient/SessionPlayer.tsx": ["Exercise complete", "How did it feel?", "Up next", "<ExtremePainSheet"] } },
  { screen: "Exercise complete: reps done and what needs a correction", forkPending: CAMERA_SCREENS_KEPT, in: { "pages/patient/SessionPlayer.tsx": ["nx-sum", "need a correction", "What to work on"] } },
  { screen: "Session complete", in: { "pages/patient/SessionPlayer.tsx": ["Session complete", "How is your pain now?"] } },

  // Notifications and offers (drawings approved by the project head on 26 Dec 2026). They took the daily reminder page
  // out of the sign-up. Nothing of this shows while KYNEX_PUSH is not "on" on the server.
  { screen: "Notifications: Kynex asks first, on Home after the first finished session", in: { "pages/PatientHome.tsx": ["<AskReminders", "askDue("], "components/notify/AskReminders.tsx": ["Shall I remind you each day?", "Yes, remind me", "Not now"], "components/notify/parts.tsx": ["Another time"] } },
  { screen: "Notifications: on an iPhone, put Kynex on the Home Screen first", in: { "components/notify/AskReminders.tsx": ["<HomeScreenSteps"], "components/notify/parts.tsx": ["First, put Kynex on your Home Screen", "Add to Home Screen", "Open Kynex from its new icon"] } },
  { screen: "Notifications: the bell with its count", in: { "components/Shell.tsx": ["<Bell"], "components/notify/Bell.tsx": ["nt-n"] } },
  { screen: "Notifications: the list", in: { "App.tsx": ["<NotificationsPage"], "pages/patient/NotificationPages.tsx": ["Today", "This week", "nt-dot"] } },
  { screen: "Notifications: settings, with care and offers as separate switches", in: { "App.tsx": ["<NotificationSettingsPage"], "pages/patient/NotificationPages.tsx": ["Care reminders", "My exercise time", "Quiet hours", "Offers from QI Spine"], "pages/patient/V2Screens.tsx": ['href="/account/notifications"'] } },
  { screen: "App updates: a switch of its own in Notifications, on to begin with (approved 28 Dec 2026)", in: { "pages/patient/NotificationPages.tsx": ["App updates", "When something new is in Kynex", "ऐप अपडेट"] } },
  { screen: "What is new in Kynex: the pop-up on Home, once per person, 3 to 5 points and OK (approved 28 Dec 2026)", in: { "pages/PatientHome.tsx": ["useWhatsNewOnHome({", "<WhatsNewPopUp"], "components/notify/WhatsNewPopUp.tsx": ["What is new in Kynex", "Kynex में नया क्या है", "OK", "ठीक है"] } },
  { screen: "Offers: the invitation, one offer, and the offer opened, at the foot of Care only", in: { "pages/patient/V2Screens.tsx": ["<Offers"], "components/notify/Offers.tsx": ["Hear about services and products?", "Turn on offers", "No, thanks", "Hide", "See more", "Choose a time", "Turn off offers"] } },

  // The rest of the app
  { screen: "Progress", in: { "App.tsx": ["<ProgressPage"], "pages/patient/V2Screens.tsx": ["Pain before each session", "Recovery body", "Session reports"] } },
  { screen: "Care, with Learn inside", in: { "App.tsx": ["<CarePage"], "pages/patient/V2Screens.tsx": ["Report a symptom", "Urgent help", "How Kynex works"] } },
  { screen: "Call my physio (a Call button on Care; the number is one setting, lib/clinic.ts)", in: { "pages/patient/V2Screens.tsx": ["<CallSheet"], "components/next/CallSheet.tsx": ["Call your physio?", "tel:", "coming soon"], "lib/clinic.ts": ["CLINIC_PHONE"] } },
  { screen: "Try it: practice with the camera, nothing counted or saved (D-135)", forkPending: CAMERA_SCREENS_KEPT, in: { "App.tsx": ["<TryItPage slug={p.slug} patient />"], "pages/ExercisePage.tsx": ["Try it with the camera"], "pages/TryItPage.tsx": ["<ExerciseRun", "practice", "Nice practice"], "components/ExerciseRun.tsx": ["Practice · not saved", "nx-key"] } },
  // Fork: Kin holds only the people the patient adds (names, relationships and numbers they enter; nothing seeded, sharing
  // off), so upstream's six fixed people and their sample video messages (public/family-cheer/) are not here.
  { screen: "Kin: your family (people the patient adds)", in: { "App.tsx": ["<KinPage"], "pages/patient/KinPages.tsx": ["Your family, with you in your recovery", "From your family", "Your family sees only what you allow"] } },
  { screen: "Kin: one person (access and what they can do)", in: { "App.tsx": ["<KinMemberPage"], "pages/patient/KinPages.tsx": ["Follows my recovery", "Give access", "Stop access", "Allow", "Not now", "<SoonRow", "Watch me live", "See what ${member.name} sees"], "components/next/KinParts.tsx": ["See my progress", "See my session reports", "Send me messages"] } },
  { screen: "Kin: what one person sees, opened by the patient", in: { "App.tsx": ["<KinViewPage"], "pages/patient/KinView.tsx": ["This is what ${member.name} sees", "<Follow", "looking="], "pages/family/FamilyHome.tsx": ["See it in my Kin"] } },
  { screen: "Family: what a family member sees", in: { "App.tsx": ["<FamilyHome"], "pages/family/FamilyHome.tsx": ["You see only what", "Session reports", "Messages are off", "Request sent", "<SoonRow", "Watch live"] } },
  { screen: "Account", in: { "App.tsx": ["<AccountPage"], "pages/patient/V2Screens.tsx": ["Larger text", "Kynex greets me", "Privacy and consent", "My answers"] } },

  // The shop, the physio's suggestion and the plan (drawings approved by the project head on 26 Dec 2026).
  { screen: "Shop: last on Care, below everything medical", in: { "pages/patient/V2Screens.tsx": ["<CareShop"], "components/shop/Rows.tsx": ['href="/care/shop"'], "lib/shop/words.ts": ["For your home", "Cushions, bands and more"] } },
  { screen: "Shop: the products, one product, the basket", in: { "App.tsx": ["<ShopPage", "<ProductPage", "<BasketPage"], "pages/patient/ShopPages.tsx": ["function ProductCard", "T.add[lang]", "T.keepLooking"], "lib/shop/words.ts": ["Sample price", "Sample picture", "Add to basket", "Your basket is empty"] } },
  { screen: "Shop: address, check, placed, always marked as a test", in: { "App.tsx": ["<CheckoutPage", "<PlacedPage"], "pages/patient/ShopPages.tsx": ["<Steps at={0}", "<Steps at={1}", "<TestNote", "<PaymentRefused"], "lib/shop/words.ts": ["Where should it go?", "Check your order", "Place test order", "Order placed", "The payment did not go through"] } },
  { screen: "Shop: my orders, one order, cancelling", in: { "App.tsx": ["<OrdersPage", "<OrderPage"], "components/shop/Rows.tsx": ["/care/shop/orders"], "lib/shop/words.ts": ["My orders", "Cancel this order?", "Keep my order"] } },
  { screen: "Report: suggested by your physio, always optional", in: { "pages/care/SessionPage.tsx": ["<SuggestedCards"], "components/shop/SuggestedCard.tsx": ["T.yourChoice", "T.notNow"], "lib/shop/words.ts": ["Suggested by your physio", "Buying is your choice. Your treatment stays the same.", "That is fine. Your treatment stays the same."] } },
  { screen: "Physio: suggest a product, beside Mark as reviewed", in: { "pages/care/SessionPage.tsx": ["<SuggestProduct"], "components/shop/SuggestProduct.tsx": ["Suggest a product", "Add to the report", "You are not told whether they buy it."] } },
  { screen: "Plan: offered once after the first picture, only with no centre near, with Not now", in: { "App.tsx": ["<PlanOffer"], "pages/patient/QuestionnaireTwelve.tsx": ["leave(PLAN_FIRST)"], "pages/patient/PlanPages.tsx": ["planOffered()", "T.notNow", "DETAILED_PATH"], "lib/shop/words.ts": ["Your therapy plan,", "Video calls with your physio"] } },
  { screen: "Plan: choose, check, started (a test, no money)", in: { "App.tsx": ["<PlanChoose", "<PlanCheck", "<PlanStarted"], "pages/patient/PlanPages.tsx": ["<TestNote"], "lib/shop/words.ts": ["How would you like to pay?", "Check your plan", "Start test plan", "You are all set"] } },
  { screen: "Account: my plan, cancelling in plain sight", in: { "App.tsx": ["<MyPlanPage"], "components/shop/Rows.tsx": ['href="/account/plan"'], "pages/patient/V2Screens.tsx": ["<AccountShopRows"], "lib/shop/words.ts": ["Cancel your plan?", "Keep my plan", "No more payments will be taken."] } },
  { screen: "An address and a payment are touch only: Kynex closes the microphone", in: { "lib/assistant/screen.ts": ["export const touchOnlyPage", "/care/shop/checkout", "/plan/check"], "components/next/Assistant.tsx": ["touchOnlyPage(path)) stop()"] } },
];

/** Drawn in the approved design and not in the app yet, so that nobody takes them as done. */
export const NOT_BUILT: { screen: string; why: string }[] = [
  { screen: "A family member's page, and cheers and video messages from family", why: "Family cannot be added yet: the server has no family accounts." },
  { screen: "Dark look", why: "Not approved." },
];
