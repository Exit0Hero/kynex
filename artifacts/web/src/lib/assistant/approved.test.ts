import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { closedWhy, voiceBackAt, voiceBackLine, voiceDown } from "./down.ts";
import { kinButtonKind, kinQuestion, matchLabel } from "./screen.ts";
import { leadOf, mayPress } from "./yes-no.ts";
import { LATER_TALK, laterNow, laterOpening, NO_MEDICAL_TALK, NO_VERDICT, type LaterQuestion } from "./later.ts";
import { CHOICE_PRESSED, kindOf, NET_ALREADY, netApplies, netTold, ownEcho, POP_UP_PRESSED, sameWords, sharedWithKynex, safetyPopUp, SAFETY_BY_HAND, SAFETY_PRESSED, safetyPressed, SAFETY_TICKS_BY_HAND, SAFETY_WAIT, SIGNUP_MAX, SIGNUP_NOT_SAVED, SIGNUP_TALK, SIGNUP_WAIT_MS, safetyTapRefusal, signupNow, signupOpening, signupSaid } from "./signup.ts";
import type { SignupHeard, SignupNow, SignupVoice } from "../signup/voice.ts";

/**
 * Things the project head asked for after testing the voice on an iPhone (12 Dec 2026, D-097), checked so that a
 * later change cannot quietly undo them. If one of these must change, ask first, then change the test with it.
 */
const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const css = read("styles.css");
const rule = (selector: string) => {
  const at = css.indexOf(`\n${selector} {`);
  assert.ok(at >= 0, `${selector} is missing from styles.css`);
  return css.slice(at, css.indexOf("}", at));
};

describe("voice: what was approved stays", () => {
  test("the button is still when it is not in use", () => {
    for (const s of [".kx-voice", ".kx-voice::before", ".kx-voice-mark circle"]) assert.doesNotMatch(rule(s), /animation/, s);
  });

  test("listening, hearing, understanding and speaking each look different", () => {
    for (const s of ["is-hearing", "is-thinking", "is-speaking"]) rule(`.kx-voice.${s}`.replace("is-thinking", "is-thinking::before"));
    assert.match(css, /\.kx-voice\.is-listening::after/);
    const box = read("components/next/KynexAI.tsx");
    for (const word of ["listening", "hearing you", "understanding", "speaking"]) assert.ok(box.includes(`"${word}"`), word);
  });

  test("while it talks the bubble is short, so the question stays in view", () => {
    assert.match(css, /\.nx-vb\.brief \.nx-vbq \{[^}]*-webkit-line-clamp: 2/);
  });

  test("the Home greeting is asked aloud, never shown as a silent second greeting", () => {
    assert.match(read("pages/PatientHome.tsx"), /key: "hello",\s+voiceOnly: true,\s+aloud:/);
  });

  test("nothing said is sent to the physio without a yes", () => {
    const tools = read("components/next/Assistant.tsx");
    const note = tools.slice(tools.indexOf('case "note_for_physio"'), tools.indexOf('case "report_extreme_pain"'));
    assert.match(note, /askYes\(/);
    assert.ok(note.indexOf("askYes(") < note.indexOf("reportSymptom("), "the note is sent only from inside the yes");
  });

  test("the voice speaks everyday Hinglish, not formal Hindi (D-100)", () => {
    const line = read("lib/assistant/line.ts");
    const hindi = line.slice(line.indexOf("export const HINDI_SPEECH"), line.indexOf("function instructions"));
    for (const rule of ["की तरफ़", "हाथ", "हिलिए मत", "घुटने", "आप", "Hinglish"]) assert.ok(hindi.includes(rule), rule);
    assert.match(line, /lang === "hi"\s+\? HINDI_SPEECH/);
  });

  test("family access by voice: every give, allow or stop button needs a spoken yes (D-117)", () => {
    const page = read("pages/patient/KinPages.tsx");
    const labels: Array<[string, "give" | "stop" | "allow"]> = [
      ["Allow", "allow"], ["इजाज़त दें", "allow"], ["Give access", "give"], ["पहुँच दें", "give"], ["Stop access", "stop"], ["पहुँच रोकें", "stop"],
      ["Save and give access", "give"], ["सेव करें और पहुँच दें", "give"],
    ];
    for (const [label, kind] of labels) {
      assert.ok(page.includes(`"${label}"`), `${label} is on the family pages`);
      assert.equal(kinButtonKind(label), kind, label);
    }
    // The yes is decided before anything is pressed, and the question is built from the change.
    const screen = read("lib/assistant/screen.ts");
    assert.ok(screen.indexOf("kinChangeOf(found.el") < screen.indexOf("NEEDS_YES.test(found.label)"));
    assert.match(screen, /if \(kin\) return \{ needs_yes: true, label: found\.label, run: press, kin \}/);
    assert.match(read("components/next/Assistant.tsx"), /askYes\(kin \? kinQuestion\(kin, en\)/);
  });

  test("the family question is read back with the person's name, in English and Hindi", () => {
    const cases: Array<[Parameters<typeof kinQuestion>[0], string, string]> = [
      [{ kind: "access", name: "Sunita", on: true }, "give Sunita access", "पहुँच दे दूँ"],
      [{ kind: "access", name: "Arjun", on: false }, "stop Arjun seeing your recovery", "पहुँच बंद कर दूँ"],
      [{ kind: "permission", name: "Meera", on: true, what: "reports" }, "let Meera see your session reports", "रिपोर्ट देखने दूँ"],
      [{ kind: "permission", name: "Ananya", on: false, what: "messages" }, "stop Ananya sending you messages", "संदेश भेजने से रोक दूँ"],
      [{ kind: "allow", name: "Rajesh", on: true }, "let Rajesh see your progress", "प्रगति देखने दूँ"],
    ];
    for (const [change, en, hi] of cases) {
      assert.ok(kinQuestion(change, true).includes(en), kinQuestion(change, true));
      const hindi = kinQuestion(change, false);
      assert.ok(hindi.includes(hi) && hindi.includes(change.name), hindi);
      assert.match(kinQuestion(change, true), /^Shall I /);
    }
  });

  // Fork policy (approved opt-in privacy policy): Hey Kynex stays off until this device saves consent.
  test("Hey Kynex is opt-in, has an Account switch, and has no dot or hint", () => {
    const prefs = read("lib/prefs.ts");
    assert.match(prefs, /export const wakeOn = \(\) => read\(WAKE\) === "on"/);
    assert.match(prefs, /export function setWake/);
    const kynexAI = read("components/next/KynexAI.tsx");
    assert.doesNotMatch(kynexAI, /Say Hey Kynex|Say “Hey Kynex”|wake/i);
  });

  test("Hey Kynex: the quiet microphone closes before the assistant opens its own, and listens only on the phone", () => {
    const assistant = read("components/next/Assistant.tsx");
    // The assistant takes the microphone first.
    assert.ok(assistant.indexOf("wake.current?.mic.stop()") < assistant.indexOf("await a.startMic()"));
    // It runs only while the assistant is off and the app is in front.
    assert.match(assistant, /if \(assistantBusy \|\| document\.visibilityState !== "visible"\) return w\.mic\.stop\(\)/);
    // Deaf while a recorded exercise line plays; off on the voice trial page.
    assert.match(assistant, /if \(isSpeaking\(\) \|\| videoTalking\(\)\) w\.listener\.pause\(\);\s+else w\.listener\.resume\(\);/);
    assert.match(assistant, /path !== "\/talk"/);
    // Hearing its name starts the same conversation the button does, and it is told how it was called.
    assert.match(assistant, /startRef\.current\(undefined, "voice"\)/);
    assert.match(assistant, /called you by saying "Hey Kynex"/);
    // The quiet microphone sends sound only to the on-phone listener: nothing goes to the voice service, and no
    // voice minutes are used, until the name is heard.
    const mic = read("lib/assistant/wake-mic.ts");
    assert.match(mic, /this\.listener\.feed\(e\.data, ctx\.sampleRate\)/);
    assert.doesNotMatch(mic, /fetch\(|WebSocket|XMLHttpRequest|sendBeacon/);
    assert.doesNotMatch(read("lib/assistant/wake.ts"), /fetch\(|WebSocket|XMLHttpRequest|sendBeacon/);
  });

  test("Hey Kynex is switched on for everyone who has said yes to the microphone, and comes back by itself (22 Dec)", () => {
    // Project head, 22 Dec 2026: "Hey Kynex trigger needs to be activated even in the test application for everyone
    // who is using the app." It used to wait for a microphone answer that an iPhone forgets on every opening.
    const assistant = read("components/next/Assistant.tsx");
    const rule = assistant.slice(assistant.indexOf("const sync = () => {"), assistant.indexOf("w.mic.onLost = sync"));
    // The phone is asked by itself only for someone who has already said yes to the microphone for Kynex, and only
    // after a touch; someone who has not said yes is never asked by this.
    // (24 Dec: "said yes" is now kept for each account, and the phone's own state decides; see mic-ask.test.ts.)
    assert.match(rule, /const step = micStep\(phone, \{ saidYes: micUsed \|\| micSaidYes\(me\.id\), putOffToday: micPutOffToday\(me\.id\) \}\);/);
    assert.match(rule, /if \(!\(step === "listen" \|\| \(step === "phone" && \(micUsed \|\| soundAllowed\(\)\)\)\)\) return;/);
    // A no is told once, plainly (the approved "I cannot hear you" bubble), saved, and not asked again by itself.
    assert.match(assistant, /micRefused = true;[^}]*savePermission\("microphone", "off"\);\s+setState\(\(s\) => \(s === "off" \? "nomic" : s\)\)/);
    assert.match(rule, /if \(w\.mic\.running \|\| micRefused\) return;/);
    // Using the Kynex button counts as saying yes.
    assert.match(assistant, /if \(!typedTest\) \{\s+savePermission\("microphone", "on"\);\s+saveMicYes\(me\.id, true\);/);
    // It comes back by itself: checked every few seconds, on coming back to the app, and when the phone takes the
    // microphone away; the listener restarts itself if it breaks.
    assert.match(assistant, /if \(\+\+ticks % 15 === 0\) sync\(\)/);
    assert.match(assistant, /document\.addEventListener\("visibilitychange", sync\)/);
    for (const event of ["pageshow", "focus"]) assert.ok(assistant.includes(`"${event}"`), event);
    assert.match(assistant, /w\.mic\.onLost = sync/);
    const mic = read("lib/assistant/wake-mic.ts");
    assert.match(mic, /addEventListener\("ended"/);
    assert.match(mic, /get stalled\(\): boolean/);
    // The microphone is opened before the sound engine, so it can restart without a touch.
    assert.ok(mic.indexOf("getUserMedia({") < mic.indexOf("new AudioContext()"));
    assert.match(read("lib/assistant/wake.ts"), /this\.retry = setTimeout\(\(\) => this\.start\(\), wait\)/);
    // Only the Account switch ever saves "off" for Hey Kynex, so nobody is off without having chosen it.
    const writers = ["components/next/Assistant.tsx", "components/next/KynexAI.tsx", "lib/assistant/wake.ts", "lib/assistant/wake-mic.ts"];
    for (const file of writers) assert.doesNotMatch(read(file), /setWake\(/, file);
  });

  test("everyone is asked for the microphone by the approved pop-up (22 Dec; the rule for when is in mic-ask.test.ts, 24 Dec)", () => {
    // Project head, 22 Dec 2026: "the app is not asking me for microphone permission, so that needs to be corrected."
    // 24 Dec 2026: "Its not asking me for the mic permission". The once-per-phone rule of 22 Dec was the cause and
    // is gone; who is asked, and when, is now checked in mic-ask.test.ts.
    assert.match(read("lib/permissions.ts"), /id: "microphone",\s+title: "Kynex needs your microphone",\s+why: "So you can talk to Kynex, answer by voice and join video visits with your physio\."/);
    const assistant = read("components/next/Assistant.tsx");
    assert.match(assistant, /const wakeAllowed = available && wakeEnabled && path !== "\/talk";/);
    assert.match(assistant, /<PermissionFlow\s+only="microphone"/);
    // The pop-up alone is the approved one: same words and buttons, only the progress dots are left out. The four
    // pop-ups after the first questions are untouched (no `only`: every step, the dots, the same layer).
    const flow = read("components/permissions/PermissionFlow.tsx");
    assert.match(flow, /const steps = only \? PERMISSIONS\.filter\(\(p\) => p\.id === only\) : permissionsAskedHere\(\);/);
    assert.match(flow, /\{steps\.length > 1 && \(/);
    for (const label of ['"Continue"', '"Not now"', "Account > App permissions"]) assert.ok(flow.includes(label), label);
    assert.match(flow, /\$\{only \? "z-\[60\]" : "z-30"\}/);
    assert.match(read("App.tsx"), /<PermissionFlow onDone=\{\(\) => setDone\(true\)\} \/>/);
  });

  test("when the voice service is not there the patient is told plainly, and can carry on by touch (22 Dec)", () => {
    const assistant = read("components/next/Assistant.tsx");
    // No answer after connecting, or no connection at all: said plainly, never left on "Listening" or "One moment".
    assert.match(assistant, /const NO_REPLY_MS = 8_000;/);
    assert.match(assistant, /timers\.current\.silent = setTimeout\(/);
    assert.match(assistant, /Promise\.race\(\[opening, wait\(CONNECT_MS\)/);
    assert.equal(voiceDown("no-answer", true), "Kynex is not answering right now. Everything still works by touch.");
    assert.equal(voiceDown("no-funds", true), "Kynex's voice is not available right now. Please tell the Kynex team. Everything still works by touch.");
    for (const why of ["no-answer", "no-funds"] as const) assert.match(voiceDown(why, false), /सब कुछ टच से चलता है।$/);
    assert.match(assistant, /setError\(voiceDown\("no-answer", lang === "en"\)\)/);
    assert.match(assistant, /setError\(voiceDown\(why, lang === "en"\)\)/);
    // The service closing the line because its credit has run out is told apart from an ordinary drop.
    assert.equal(closedWhy("Your prepayment credits are depleted. Please go to AI Studio"), "no-funds");
    assert.equal(closedWhy("You exceeded your current quota"), "no-funds");
    assert.equal(closedWhy(""), "other");
    // The service's own technical words are never shown (22 Dec: this exact line reached the screen).
    assert.equal(closedWhy("Live connection closed before setup completed (code 1011): Your prepayment credits are depleted. Please go to AI Studio"), "no-funds");
    const line = read("lib/assistant/line.ts");
    assert.match(line, /\.catch\(\(e: unknown\) => \{\s+throw new LineClosed\(closedWhy\(/);
    assert.match(assistant, /setError\(e instanceof LineClosed \? voiceDown\(e\.why, lang === "en"\)/);
    assert.equal(closedWhy("Deadline expired before operation could complete."), "other");
    // The buttons under every such message: try again, or use touch.
    const box = read("components/next/KynexAI.tsx");
    for (const label of ["Try again", "Use touch for now", "How to turn it on"]) assert.ok(box.includes(`"${label}"`), label);
  });

  test("the daily limit message says when voice is back", () => {
    assert.match(read("components/next/Assistant.tsx"), /Voice has reached today's testing limit\. \$\{back\} Everything still works by touch\./);
    // Midnight world time is 5:30 in the morning in India: 2 pm in India on 22 Dec is 08:30 world time.
    const afternoon = new Date("2026-12-22T08:30:00Z");
    const at = voiceBackAt(afternoon);
    const back = new Date("2026-12-23T00:00:00Z");
    assert.deepEqual(at, { hour: back.getHours(), minute: back.getMinutes(), tomorrow: back.getDate() !== afternoon.getDate() });
    assert.match(voiceBackLine("en", afternoon), /^It will be back (tomorrow )?at \d{1,2}:\d\d (am|pm)\.$/);
    assert.match(voiceBackLine("hi", afternoon), /^आवाज़ (कल )?(सुबह|दोपहर|शाम|रात) \d{1,2}:\d\d बजे वापस आएगी।$/);
    // On a phone set to Indian time the words are exactly these.
    if (new Date("2026-12-22T00:00:00Z").getHours() === 5 && new Date("2026-12-22T00:00:00Z").getMinutes() === 30) {
      assert.equal(voiceBackLine("en", afternoon), "It will be back tomorrow at 5:30 am.");
      assert.equal(voiceBackLine("hi", afternoon), "आवाज़ कल सुबह 5:30 बजे वापस आएगी।");
      assert.equal(voiceBackLine("en", new Date("2026-12-22T20:00:00Z")), "It will be back at 5:30 am.");
    }
  });

  test("sign-up conversation: the voice hands the patient's words over and never works out answers itself (23 Dec)", async () => {
    // Project head, 23 Dec 2026: "Approved" (conversational sign-up). The words are understood in ONE place, the
    // Kynex server, the same step a typed answer goes through; the voice only passes them on and voices the reply.
    const line = read("lib/assistant/line.ts");
    assert.match(line, /fn\("signup_said", "Only while the sign-up conversation is on the screen/);
    assert.match(line, /word for word, in the language they used\. Do not summarise, translate or answer for them\./);
    assert.match(line, /\.\.\.SIGNUP_TALK,/);
    const talk = SIGNUP_TALK.join("\n");
    for (const rule of [
      "You do not work out the answers and you do not press the answer blanks",
      // 23 Dec: for a pain of 7 out of 10 Kynex said "such severe pain". The warm line never grades the pain.
      "say ONE short, warm line that shows you understood (never a list, never a diagnosis, never what a symptom might mean, and never your own grading or description of the pain: no words such as severe, bad, terrible or mild)",
      "Never ask about anything listed in understood or answered.",
      "If not_sure is set, ask that yes or no question first",
      "If next_question is empty, say only a few words.",
      // If the understanding step fails, the patient is told plainly and carries on by touch.
      "If the result says ok is false, nothing was saved.",
      "carry on by touch on the screen",
      // The safety check: as written, a clear yes or no, never worked out from earlier talk.
      "read each line exactly as written",
      "Press Yes or No with tap only when the patient gives a clear yes or no to that line",
      "Never work the answer out from anything said earlier, and do not call signup_said.",
      // A safety line is never put into Kynex's own words (23 Dec: asked what a line meant, it reworded it).
      "do not explain or reword it: read that line once more exactly as written",
    ]) assert.ok(talk.includes(rule), rule);
    // Everywhere else Kynex still answers a question on the screen by pressing it, as approved.
    assert.match(line, /WHEN A QUESTION IS ON THE SCREEN \(sign-up questions, the pain question\), what the patient says is their answer to it\. Call look, then press the matching option with tap/);

    const assistant = read("components/next/Assistant.tsx");
    assert.match(assistant, /case "signup_said":[\s\S]{0,900}return \{ \.\.\.\(await signupSaid\(signupVoice\.current, args\.text, lastSaid\.current\)\) \};/);
    assert.match(assistant, /const signup = signupSeen\(\);[\s\S]{0,260}return \{ \.\.\.look\(\), exercise_running: inExercise\(\), \.\.\.\(signup \? \{ signup \} : \{\}\)/);
    assert.match(assistant, /\(signup\s+\? signupOpening\(signup\)/);
    // A message from the screen never opens the microphone by itself.
    assert.match(assistant, /tell: \(text\) => \{\s+line\.current\?\.say\(text\);\s+\},/);

    const heard: SignupHeard = { ok: true, understood: ["lower back pain for three weeks"], not_sure: null, next_question: "What makes it worse?", note: "" };
    const got: string[] = [];
    const join = (over: Partial<SignupVoice & { safety: boolean }> = {}): SignupVoice => ({
      said: over.said ?? (async (text) => (got.push(text), heard)),
      now: over.now ?? (() => ({ moment: "What's troubling you", question: "What is troubling you?", answered: [], still_to_ask: [], safety: over.safety ?? false })),
    });
    // The words go through unchanged, and so does the answer.
    assert.deepEqual(await signupSaid(join(), "  My lower back has hurt for three weeks  ", "What is troubling you?"), heard);
    assert.deepEqual(got, ["My lower back has hurt for three weeks"]);
    // Not on the sign-up conversation, nothing to pass on, or only Kynex's own voice coming back: nothing is saved.
    assert.equal((await signupSaid(null, "my back", "")).note, "No sign-up conversation is on the screen.");
    for (const [words, last] of [["   ", ""], ["what is troubling you", "Hello. What is troubling you today?"]] as const) {
      const r = await signupSaid(join(), words, last);
      assert.equal(r.ok, false, words);
    }
    // On the safety check the words are never passed on: it is answered by a clear yes or no on the line itself.
    const safety = await signupSaid(join({ safety: true }), "no nothing like that", "");
    assert.equal(safety.ok, false);
    assert.match(safety.note, /safety check/);
    assert.equal(got.length, 1, "only the first answer above reached the sign-up page");
    // A very long answer is cut, not refused.
    await signupSaid(join(), "a".repeat(SIGNUP_MAX + 500), "");
    assert.equal(got[1]?.length, SIGNUP_MAX);
    // The step fails, never answers, or says no without a reason: Kynex is told to say so plainly, and that the
    // patient can say it again or carry on by touch with nothing lost.
    const failing = [
      join({ said: async () => { throw new Error("500"); } }),
      join({ said: () => new Promise<SignupHeard>(() => {}) }),
      join({ said: async () => ({ ...heard, ok: false, note: "" }) }),
    ];
    for (const j of failing) {
      const r = await signupSaid(j, "my back hurts", "", 30);
      assert.equal(r.ok, false);
      assert.equal(r.note, SIGNUP_NOT_SAVED);
    }
    assert.match(SIGNUP_NOT_SAVED, /Nothing was saved.*plainly.*carry on by touch on the screen\. Nothing they answered before is lost\./);
    assert.equal(SIGNUP_WAIT_MS, 8_000);
    // A page that breaks while being asked where it stands counts as "not on the screen", not as a crash.
    assert.equal(signupNow(join({ now: () => { throw new Error("gone"); } })), null);

    // The opening: the question as written; on the safety check, the line as written and a clear yes or no.
    const now = { moment: "What's troubling you", question: "What is troubling you?", answered: ["age 52"], still_to_ask: [], safety: false };
    assert.match(signupOpening(now), /^\[screen\] The sign-up conversation is on the screen.*Ask this question aloud, as it is written, and wait: "What is troubling you\?".*pass it on with signup_said\. Already answered, never ask about these again: age 52\.$/);
    assert.match(signupOpening({ ...now, safety: true, question: "Have you lost control of your bladder or bowel?" }), /^\[screen\] The sign-up safety check is on the screen\. Read this line aloud exactly as written, then wait for a clear yes or no: "Have you lost control of your bladder or bowel\?"$/);
    assert.match(signupOpening({ ...now, question: null }), /Nothing is being asked just now/);
  });

  test("sign-up safety check: one spoken answer presses one line, and only a button with exactly those words (23 Dec)", () => {
    // Found on the real page, 23 Dec 2026: the patient said "Yes, in my left leg" to the first line, and Kynex
    // pressed Yes twice, so the next line ("In my arm or hand") was saved as yes without being answered.
    const assistant = read("components/next/Assistant.tsx");
    const press = assistant.slice(assistant.indexOf('case "tap": {'), assistant.indexOf('case "set_slider"'));
    // Refused before anything is pressed, while the patient has not spoken since the last press.
    assert.ok(press.indexOf('safetyTapRefusal(String(args.label ?? ""), safetyPressed.current !== "no")') < press.indexOf("tap(String(args.label"));
    assert.match(press, /const r = tap\(String\(args\.label \?\? ""\), safety, safety \? SAFETY_TICKS_BY_HAND : ""\);/);
    assert.match(press, /if \(safety\) \{\s+safetyPressed\.current = "pressed";[\s\S]{0,1200}return \{ done: true, pressed: r\.pressed, note: safetyPressedNote\(next, /);
    // Open again only after Kynex has spoken (the next line) AND the patient has then spoken.
    assert.match(assistant, /if \(safetyPressed\.current === "pressed"\) safetyPressed\.current = "asked";/);
    assert.match(assistant, /if \(isEcho\(turn\.current\.heard, lastSaid\.current\)\) return;\s+\/\/[^\n]*\n\s+if \(safetyPressed\.current === "asked"\) safetyPressed\.current = "no";/);
    assert.equal(safetyTapRefusal("Yes", false), null);
    assert.equal(safetyTapRefusal("No", true), SAFETY_WAIT);
    assert.equal(safetyTapRefusal("Yes", true), SAFETY_WAIT);
    // "None of these" answers several lines at once: left to the patient's own hand.
    for (const label of ["None of these", "None of the others", "इनमें से कुछ नहीं", "बाकी में से कुछ नहीं", "इनमें से कोई नहीं", "बाकी में से कोई नहीं", "Continue", "आगे बढ़ें", "Next", "आगे"]) assert.equal(safetyTapRefusal(label, false), SAFETY_BY_HAND, label);
    assert.match(SAFETY_PRESSED, /The next line is new and NOT answered/);
    // Exactly those words: with no Yes button for the line being asked, "yes" must not land on a line already
    // answered (its button reads "In my leg or foot: Yes. Change" and pressing it changes that answer).
    const answered = ["Back", "In my leg or foot: Yes. Change", "In my arm or hand: No. Change", "None of the others", "Continue"];
    assert.equal(matchLabel(answered, "Yes", true), -1);
    assert.equal(matchLabel(answered, "no", true), -1);
    assert.equal(matchLabel([...answered, "Yes", "No"], "yes", true), answered.length);
    assert.equal(matchLabel(["हाँ", "नहीं"], "नहीं", true), 1);
    assert.ok(SIGNUP_TALK.join("\n").includes("One press answers one line only"));
  });

  test("12-question sign-up by voice: the first screen, both ways, the safety press check, and no verdicts (23 Dec)", async () => {
    // Project head, 23 Dec 2026: "Let's build it out. Let's push the revised prepare questions now on this revised
    // journey." The first screen asks aloud whether to talk or to answer on the screen; both ways ask the same 12.
    const line = read("lib/assistant/line.ts");
    const assistant = read("components/next/Assistant.tsx");
    const screen = read("lib/assistant/screen.ts");
    const talk = SIGNUP_TALK.join("\n");
    const now = { moment: "Question 1", question: "Where does it hurt, and how bad is it there?", answered: [] as string[], still_to_ask: [] as string[], safety: false };

    // (`kind` is read from the sign-up page's own answer; `at` stands in for that page.)
    const at = (over: object) => ({ ...now, ...over }) as SignupNow;
    // A page that does not say which screen it is, is the conversation, as before.
    assert.equal(kindOf(now), "talk");

    // The first screen: Kynex asks aloud; "talk" or "screen" presses that button; nothing is pressed before the choice.
    const choice = at({ kind: "choice", moment: "First screen", question: "How would you like to take the assessment?" });
    assert.equal(kindOf(choice), "choice");
    assert.match(signupOpening(choice), /^\[screen\] The first sign-up screen is up\. Ask this aloud, as it is written: "How would you like to take the assessment\?".*press the button that begins "Talk to Kynex" or the button that begins "Answer on the screen" with tap\. Press nothing until they have chosen\.$/);
    assert.ok(talk.includes("THE FIRST SCREEN (kind choice)"));
    assert.ok(talk.includes("Press nothing until they have chosen, do not choose for them, and do not start the questions yourself. After the press say only a few words"));
    const buttons = ["Back", "Talk to Kynex In your own words", "Answer on the screen Tap your answers"];
    assert.equal(matchLabel(buttons, "Talk to Kynex"), 1);
    assert.equal(matchLabel(buttons, "Answer on the screen"), 2);
    assert.equal(matchLabel(buttons, "talk"), 1);
    assert.equal(matchLabel(buttons, "screen"), 2);
    // After the press Kynex says a few words and waits for the page: it never makes up a question of its own
    // (23 Dec, local test: after pressing "Talk to Kynex" it asked "what brings you to QI Spine today?").
    assert.ok(talk.includes("Never ask a sign-up question of your own."));
    assert.match(CHOICE_PRESSED, /Say only a few words.*do not ask a question of your own\.$/);
    assert.match(assistant, /if \(signup && kindOf\(signup\) === "choice"\) return \{ done: true, pressed: r\.pressed, note: CHOICE_PRESSED \};/);
    // There is no answer to pass on from the first screen.
    const got: string[] = [];
    const heard: SignupHeard = { ok: true, understood: [], not_sure: null, next_question: null, note: "" };
    const join = (state: object): SignupVoice => ({ said: async (text) => (got.push(text), heard), now: () => at(state) });
    const first = await signupSaid(join({ kind: "choice" }), "I would like to talk", "");
    assert.equal(first.ok, false);
    assert.match(first.note, /first screen/);
    assert.deepEqual(got, []);

    // Answering on the screen: Kynex does not read the questions out and never presses an answer. A spoken answer
    // goes through the same one understanding step as on the talk way.
    assert.match(signupOpening(at({ kind: "tap" })), /answering the sign-up questions on the screen by tapping.*Do not read the question out and do not ask it\. If they say an answer aloud, pass it on with signup_said/);
    assert.ok(talk.includes("ANSWERING ON THE SCREEN (kind tap)"));
    assert.ok(talk.includes("Never press an answer for them."));
    assert.equal((await signupSaid(join({ kind: "tap" }), "sitting and bending", "")).ok, true);
    assert.deepEqual(got, ["sitting and bending"]);
    // Changing from one way to the other, at any time.
    assert.ok(talk.includes("press the button with those words (Talk to Kynex instead, Answer on the screen instead)"));
    // The check at the end.
    assert.match(signupOpening(at({ kind: "review" })), /what Kynex understood.*Only on a clear yes, press "Yes, that's right" with tap\.$/);
    assert.equal((await signupSaid(join({ kind: "review" }), "no, it is my neck, not my lower back", "")).ok, true);

    // Safety (question 2's lines and question 3), on both ways: never passed on as free words.
    for (const kind of ["talk", "tap"]) assert.equal((await signupSaid(join({ kind, safety: true }), "no", "")).ok, false, kind);
    assert.match(signupOpening(at({ kind: "talk", safety: true, question: "Loss of balance" })), /Read this line aloud exactly as written, then wait for a clear yes or no: "Loss of balance"$/);
    assert.match(signupOpening(at({ kind: "tap", safety: true })), /Tick boxes are never pressed by voice/);
    // A "no" is never saved as a "yes": the press is checked in code against the patient's own words (the
    // sentences are in yes-no.test.ts), after the one-press check and before anything is pressed.
    const press = assistant.slice(assistant.indexOf('case "tap": {'), assistant.indexOf('case "set_slider"'));
    assert.match(press, /const want = answerOf\(String\(args\.label \?\? ""\)\) \?\? leadOf\(String\(args\.label \?\? ""\)\);\s+if \(want\) \{[\s\S]{0,400}const why = mayPress\(want, patientWords\(\), String\(args\.said \?\? ""\), String\(args\.label \?\? ""\)\);\s+if \(why\) return \{ done: false, error: why \};/);
    assert.ok(press.indexOf("safetyTapRefusal(") < press.indexOf("mayPress(") && press.indexOf("mayPress(") < press.indexOf("tap(String(args.label"));
    // The words that answered one line are used up by the press, and Kynex's own voice coming back is never an answer.
    assert.match(press, /answer\.current = \{ from: turn\.current\.fresh \? 0 : turn\.current\.heard\.length, typed: "" \};/);
    assert.match(assistant, /return \[heard && !isEcho\(heard, lastSaid\.current\) \? heard : "", answer\.current\.typed\]\.filter\(Boolean\);/);
    assert.match(line, /said: str\("Only on the sign-up safety check: the patient's own words, word for word, that this press answers\."\)/);
    assert.ok(talk.includes("and pass their exact words in said"));
    // 24 Dec, on the real page: "Yes, sometimes" was treated as unclear and the line was read again.
    assert.ok(talk.includes("A yes with a detail is still a clear yes (yes, sometimes; yes, in my left leg; haan, thoda), and a plain no is a clear no"));
    // A tick box on a safety screen says yes to a line: never pressed by voice. Only a Yes or No button is.
    assert.match(screen, /if \(ticksByHand && isTick\(found\.el\) && !answerOf\(found\.label\)\) return \{ done: false, error: ticksByHand \};/);
    assert.match(screen, /const isTick = \(el: HTMLElement\) => el\.hasAttribute\("aria-pressed"\) \|\| el\.hasAttribute\("aria-checked"\)/);
    assert.match(SAFETY_TICKS_BY_HAND, /Nothing was pressed.*ticked by hand.*say talk/);
    assert.ok(talk.includes("A safety screen with tick boxes and no Yes and No buttons"));

    // Kynex never gives a verdict: the algorithm is on hold.
    assert.match(line, /"LIMITS",\s+"- Never diagnose[^\n]+\n\s+NO_VERDICT,/);
    for (const part of ["Never name a condition", "never give a percentage or a score of how serious something is", "never grade it (mild, moderate, severe and the like)", "never say how many weeks treatment or recovery will take, even if the patient asks", "Never work any of these out from what the patient tells you"]) assert.ok(NO_VERDICT.includes(part), part);
  });

  test("12-question sign-up, the real safety screens: the line is read off the screen, and what hands the answers in is by hand (23 Dec)", () => {
    // The page shows Yes and No only on the one line it is asking, does not name that line to the voice, and sends
    // no message for each new line. So the app reads the line off the screen and gives it to Kynex, as written.
    const screen = read("lib/assistant/screen.ts");
    const assistant = read("components/next/Assistant.tsx");
    assert.match(screen, /export function askedLine\(\): string \| null \{\s+const yes = pressables\(\)\.find\(\(el\) => answerOf\(labelOf\(el\)\) === "yes"\);/);
    assert.match(screen, /copy\.querySelectorAll\("button, \[role='button'\], small"\)\.forEach\(\(x\) => x\.remove\(\)\);/);
    assert.match(assistant, /return now\?\.safety && !now\.question \? \{ \.\.\.now, question: askedLine\(\) \} : now;/);
    // After a press Kynex is given the next line; with none left, it tells the patient what to press themselves.
    assert.equal(safetyPressed("Fever, chills or night sweats", true), 'Pressed, for the one line that was asked. The next line is new and NOT answered. Read it aloud now, exactly as written, and wait for the patient\'s own yes or no: "Fever, chills or night sweats"');
    assert.equal(safetyPressed(null, true), SAFETY_PRESSED);
    // A page that names the line it is asking sends each new line itself, so Kynex waits and no line is read twice.
    assert.match(assistant, /if \(still && after\.question\) return \{ done: true, pressed: r\.pressed, note: safetyPressedNote\(null, true\) \};/);
    assert.match(SAFETY_PRESSED, /Say nothing now\..*wait for the \[screen\] message/);
    assert.match(safetyPressed(null, false), /No line is waiting for a yes or no now\..*Do not press it for them\.$/);
    // The check before a stop ("Just checking"): its buttons begin with a yes or a no, so the same check applies,
    // and reading the button out is that answer.
    assert.equal(leadOf("Yes, that's right"), "yes");
    assert.equal(leadOf("हाँ, यह सही है"), "yes");
    assert.equal(leadOf("No, change my answer"), "no");
    assert.equal(leadOf("नहीं, जवाब बदलें"), "no");
    for (const label of ["None of these", "Not now", "Next", "Loss of balance: Yes. Change", "Yesterday", "Nothing"]) assert.equal(leadOf(label), null, label);
    assert.equal(mayPress("no", ["No, change my answer."], "", "No, change my answer"), null);
    assert.equal(mayPress("yes", ["yes that's right"], "", "Yes, that's right"), null);
    assert.equal(mayPress("yes", ["Yes"], "", "Yes, that's right"), null);
    assert.notEqual(mayPress("yes", ["No, change my answer"], "", "Yes, that's right"), null);
    assert.notEqual(mayPress("yes", ["Yes, that's right", "no it is not right"], "", "Yes, that's right"), null);
    assert.notEqual(mayPress("no", ["I am not sure"], "", "No, change my answer"), null);
    // Only the app's own record of the reading counts, here too.
    assert.notEqual(mayPress("no", [], "No, change my answer", "No, change my answer"), null);
    // Kynex is told when that check comes up (on the real page it did not know, and asked which answer to change).
    assert.match(safetyPopUp("Just checking You answered Yes to: A change in bladder or bowel control", ["Yes, that's right", "No, change my answer"]), /^\[screen\] A check has come up over the safety screen\. Read it to the patient exactly as written, then wait: "Just checking You answered Yes to: A change in bladder or bowel control" Its buttons: Yes, that's right \| No, change my answer\. Press one with tap only when the patient gives a clear yes or a clear no to it/);
    assert.match(assistant, /const up = signupNow\(\)\?\.safety \? popUp\(\) : null;\s+if \(up && up\.text !== popUpTold\) line\.current\?\.say\(safetyPopUp\(up\.text, up\.buttons\)\);/);
    assert.match(assistant, /if \(!answerOf\(r\.pressed\) && leadOf\(r\.pressed\)\) return \{ done: true, pressed: r\.pressed, note: POP_UP_PRESSED \};/);
    assert.match(POP_UP_PRESSED, /The check has closed\..*the patient presses that line on the screen themselves\.$/);
    assert.match(screen, /export function popUp\(\): \{ text: string; buttons: string\[\] \} \| null \{\s+if \(scope\(\) === document\.body\) return null;/);
  });

  test("sign-up by voice: an answer that repeats one of the choices Kynex read out is an answer, not an echo (23 Dec)", async () => {
    // Found on the real 12-question page, 23 Dec 2026: the question reads the choices out, the patient answered with
    // one of them word for word, and it was thrown away as Kynex's own voice coming back. Kynex then waited for ever.
    const asked = "Thank you. How bad is it in your lower back? You can say: some discomfort; some things are hard to do; I can't do my regular activities; or I am in bed and can't move.";
    for (const answer of ["I can't do my regular activities", "some things are hard to do", "I am in bed and can't move", "some discomfort"]) assert.equal(ownEcho(answer, asked), false, answer);
    assert.equal(ownEcho("come and go", "Does your pain come and go, or is it always there?"), false);
    assert.equal(ownEcho("spreads to the buttock", "Where exactly is it in your lower back? You can say: Centre, or the whole lower back; One side; Spreads to the buttock; Spreads below the knee."), false);
    // Still an echo: most of what Kynex said, or a long run of it.
    assert.equal(ownEcho("what is troubling you", "Hello. What is troubling you today?"), true);
    assert.equal(ownEcho("How old are you", "How old are you?"), true);
    assert.equal(ownEcho("How bad is it in your lower back? You can say some discomfort some things are hard", asked), true);
    assert.equal(ownEcho("you can say some discomfort some things are hard to do I can't do my regular activities", asked), true);
    // And the answer reaches the sign-up page.
    const got: string[] = [];
    const join: SignupVoice = { said: async (text) => (got.push(text), { ok: true, understood: ["question 1"], not_sure: null, next_question: null, note: "" }), now: () => ({ moment: "Question 1 of 12", question: asked, answered: [], still_to_ask: [], safety: false }) };
    assert.equal((await signupSaid(join, "I can't do my regular activities", asked)).ok, true);
    assert.deepEqual(got, ["I can't do my regular activities"]);
  });

  test("phone test of 27 Dec: spoken answers are always handed over, Kynex gives no medical talk, and replies come sooner (28 Dec)", async () => {
    // Project head, 28 Dec 2026: "fix now the first three points: voice, summary, and safety questions."
    const assistant = read("components/next/Assistant.tsx");
    const line = read("lib/assistant/line.ts");
    const q5 = { moment: "Question 5 of 12", question: "What makes your pain worse?", answered: [] as string[], still_to_ask: [] as string[], safety: false } as SignupNow;
    const worse = "If I walk for too long or if I'm sitting in a particular place for too long, I can't lie on my stomach as well.";
    const medical = "Prolonged sitting or walking can sometimes cause muscle tension or spinal strain, making it uncomfortable to lie flat.";
    const said = "I understand your frustration completely. What makes your pain worse?";

    // THE SAFETY NET. In the test the patient said what makes the pain worse, Kynex replied with general medical
    // information and never handed the words over, so nothing was saved. Now the app hands over its own record.
    assert.equal(netApplies(q5, { heard: worse, kynexSaid: `${said} ${medical}`, duringKynex: 0, tools: [] }), true);
    assert.equal(netApplies(q5, { heard: worse, kynexSaid: medical, duringKynex: 0, tools: ["look"] }), true);
    // Not when the voice did hand them over, or pressed something the patient asked for.
    assert.equal(netApplies(q5, { heard: worse, kynexSaid: said, duringKynex: 0, tools: ["signup_said"] }), false);
    assert.equal(netApplies(q5, { heard: "Next", kynexSaid: said, duringKynex: 0, tools: ["tap"] }), false);
    // Never on a safety line, never on the first screen, never off the sign-up, never with nothing heard.
    assert.equal(netApplies({ ...q5, safety: true } as SignupNow, { heard: "no", kynexSaid: "Loss of balance", duringKynex: 0, tools: [] }), false);
    assert.equal(netApplies({ ...q5, kind: "choice" } as SignupNow, { heard: "I would like to talk", kynexSaid: "", duringKynex: 0, tools: [] }), false);
    assert.equal(netApplies(null, { heard: worse, kynexSaid: "", duringKynex: 0, tools: [] }), false);
    assert.equal(netApplies(q5, { heard: "  ", kynexSaid: said, duringKynex: 0, tools: [] }), false);
    // Never Kynex's own voice coming back: an echo of the choices it read out must not be saved as the answer.
    const choices = "You can tell me what makes your pain worse, like sitting, bending, standing, walking, lying down, or carrying weight.";
    assert.equal(netApplies(q5, { heard: "what makes your pain worse like sitting bending standing walking lying down or carrying weight", kynexSaid: choices, duringKynex: 1, tools: [] }), false);
    assert.equal(netApplies(q5, { heard: "sitting bending standing walking line down carrying wait", kynexSaid: choices, duringKynex: 0.9, tools: [] }), false, "a garbled echo, heard while Kynex was speaking");
    assert.ok(sharedWithKynex("sitting bending standing walking line down carrying wait", choices) >= 0.7);
    // The patient answering with some of those same words, after Kynex has stopped, is an answer.
    assert.equal(netApplies(q5, { heard: "sitting and standing", kynexSaid: choices, duringKynex: 0, tools: [] }), true);
    // At most once per answer: if the voice hands the same words over a moment later, they are not saved again.
    assert.equal(sameWords(worse, "If I walk for too long or if I'm sitting in a particular place for too long, I can't lie on my stomach as well"), true);
    assert.equal(sameWords(worse, "if I walk for too long, or if I am sitting in a particular place for too long"), true);
    assert.equal(sameWords(worse, "It comes and goes"), false);
    assert.equal(sameWords("", worse), false);
    assert.match(assistant, /if \(Date\.now\(\) - net\.current\.handedAt < 30_000 && sameWords\(String\(args\.text \?\? ""\), net\.current\.handed\)\) return \{ \.\.\.NET_ALREADY \};/);
    assert.match(NET_ALREADY.note, /already taken in by the app itself\. Do not pass them on again/);
    // In the app. The voice is meant to hand the words over BEFORE it says anything, so the moment it starts to
    // speak first, its reply is held back (unheard, and off the screen) and the app hands the words over through the
    // same hand-over the voice uses. Taken in: the reply is dropped and Kynex is given the next question as the page
    // wrote it. Not taken in, or the voice hands them over itself after all: the reply is played.
    assert.match(assistant, /const answering = \(\) => !turn\.current\.fresh && !!turn\.current\.heard\.trim\(\) && netApplies\(signupNow\(\), \{ heard: turn\.current\.heard, kynexSaid: "", duringKynex: 0, tools: net\.current\.tools \}\);/);
    assert.match(assistant, /if \(gate\.current === "drop"\) return;\s+if \(gate\.current === "wait" \|\| \(gate\.current === "none" && answering\(\)\)\) \{\s+held\.current\.push\(b\);\s+return caught\(\);\s+\}\s+a\.play\(b\);/);
    assert.match(assistant, /if \(gate\.current === "wait" \|\| \(gate\.current === "none" && answering\(\)\)\) \{\s+heldWords\.current \+= text;\s+return caught\(\);\s+\}\s+shown\(text\);/);
    assert.match(assistant, /void signupSaid\(signupVoice\.current, words, kynexSaid\)\.then\(\(r\) => \{[\s\S]{0,260}if \(!r\.ok\) \{[\s\S]{0,220}return release\(\);\s+\}[\s\S]{0,700}a\.hush\(\);\s+mine\.say\(netTold\(r\)\);/);
    assert.match(assistant, /if \(\(n === "signup_said" \|\| n === "tap"\) && gate\.current !== "drop"\) \{\s+gate\.current = "play";\s+release\(\);/);
    // The words are kept from the moment the reply starts, so a turn that ends at once cannot lose them (found by
    // the design session with an imitation voice line, 28 Dec: a reply that ended within 300 ms saved nothing).
    assert.match(assistant, /const then = \{ heard: turn\.current\.heard, said: `\$\{net\.current\.before\} \$\{turn\.current\.said\}`, share: [^\n]+, tools: net\.current\.tools \};\s+setTimeout\(\(\) => \{\s+if \(gate\.current !== "wait"\) return;[\s\S]{0,200}const heard = !turn\.current\.fresh && turn\.current\.heard\.length >= then\.heard\.length \? turn\.current\.heard : then\.heard;\s+handOver\(heard, then\.said, then\.share, then\.tools\);/);
    // Once per answer, on this side too: the app never hands the same words over twice.
    assert.match(assistant, /const again = Date\.now\(\) - net\.current\.handedAt < 30_000 && sameWords\(heard, net\.current\.handed\);\s+if \(again \|\| !netApplies\(/);
    // A turn that ends with nothing said and nothing handed over is caught too, and the next question is never
    // swallowed: dropping lasts only until the old reply has stopped.
    assert.match(assistant, /if \(gate\.current === "none"\) handOver\(h, /);
    assert.match(assistant, /if \(gate\.current === "drop"\) setTimeout\(\(\) => gate\.current === "drop" && \(gate\.current = "none"\), 1200\);/);
    assert.match(assistant, /net\.current\.tools\.push\(n\);/);
    assert.match(assistant, /if \(kynexSound\.current\.on \|\| Date\.now\(\) - kynexSound\.current\.endedAt < 1200\) net\.current\.near \+= text\.length;/);
    assert.match(netTold({ ok: true, understood: ["question 5"], not_sure: null, next_question: "What makes your pain better?", note: "" }), /^\[screen\] The patient's last words were their answer.*never answer the patient with information of your own\. Now ask this, once, as it is written, and wait: "What makes your pain better\?"$/);
    assert.match(netTold({ ok: true, understood: [], not_sure: null, next_question: null, note: "" }), /Say only a few words now/);

    // NO GENERAL MEDICAL TALK.
    assert.match(line, /NO_VERDICT,\s+NO_MEDICAL_TALK,/);
    for (const part of ["Never explain or inform about a symptom, a body part, a cause, what might help or what to avoid", "never add a medical disclaimer of your own", "say their physio will go through it with them"]) assert.ok(NO_MEDICAL_TALK.includes(part), part);
    assert.ok(SIGNUP_TALK.join("\n").includes("IS their answer: hand it over with signup_said. Never reply to it yourself with an explanation, information, advice or a medical disclaimer."));

    // REPLIES COME SOONER: the wait for the end of speech is 1 second, not 1.8 (the project head was told a slow
    // speaker may sometimes be cut off). The server can still change it without a new build.
    assert.match(read("../../api-server/src/routes/voice.ts"), /pauseMs: Number\(process\.env\.KYNEX_VOICE_PAUSE_MS\) \|\| 1000,/);
    assert.match(line, /silenceDurationMs: Math\.min\(4000, Math\.max\(600, Number\(pass\.pauseMs\) \|\| 1000\)\),/);

    // SAFETY LINES. The press rests on the app's own record of the speech alone (yes-no.test.ts); after a press
    // refused because nobody has answered, Kynex stays silent; a sign already mentioned is asked as a check and
    // still needs its own clear yes or no.
    assert.match(SAFETY_WAIT, /Say nothing at all now and do not read the line again\. Wait for the patient's own yes or no\.$/);
    const talk = SIGNUP_TALK.join("\n");
    assert.ok(talk.includes("it begins You told me). Read it exactly as written. It still needs their own clear yes or no now: what they said earlier never answers it."));
    assert.ok(talk.includes("If a press is refused because the patient has not answered yet, say nothing at all and wait. Do not read the line again."));
    assert.match(signupOpening({ ...q5, safety: true, question: "You told me you have leg numbness or tingling. Is that right?" } as SignupNow), /Read this line aloud exactly as written, then wait for a clear yes or no: "You told me you have leg numbness or tingling\. Is that right\?"$/);
    assert.match(assistant, /for \(let i = 0; i < 15 && !patientWords\(\)\.length; i\+\+\) await wait\(100\);/);
  });

  test("a question from Kynex on Home: asked aloud once, answered by voice, with not now (23 Dec)", () => {
    // 12-question sign-up, drawings 23 to 26: what sign-up no longer asks is asked later, one small card on Home.
    const card: LaterQuestion = { question: "How many days a week can you exercise?", choices: ["2 days", "3 days (recommended)", "4 days", "5 days", "Every day"], not_now: "Not now" };
    // Only on Home, never during an exercise, and only while the card is there.
    assert.equal(laterNow("/", false, card), card);
    assert.equal(laterNow("/", true, card), null);
    assert.equal(laterNow("/session", false, card), null);
    assert.equal(laterNow("/questionnaire", false, card), null);
    assert.equal(laterNow("/", false, null), null);
    assert.equal(laterNow("/", false, { ...card, question: " " }), null);
    assert.equal(laterNow("/", false, { ...card, choices: [] }), null);
    // The pain question has the slider and Save instead of choices (26 Dec 2026).
    const pain: LaterQuestion = { question: "How bad is the pain when you rest?", choices: [], slider_save: "Save", not_now: "Not now" };
    assert.equal(laterNow("/", false, pain), pain);
    assert.match(laterOpening(pain), /move the slider to the number the patient says with set_slider, then press "Save"/);
    // Asked once, as written; the choice the patient says is pressed; "not now" presses Not now.
    assert.match(laterOpening(card), /ask it once, as it is written, and wait: "How many days a week can you exercise\?" The choices on the card: 2 days \| 3 days \(recommended\) \| 4 days \| 5 days \| Every day\. Press the one the patient says with tap\. If they say not now or later, press "Not now"\./);
    const rules = LATER_TALK.join("\n");
    for (const rule of ["Ask it once, as it is written, and wait.", "Never ask it a second time in the same conversation, and never during an exercise.", "Never choose for them, and never press a choice because it is marked recommended.", "press the not_now button",
      // A card that takes several answers (scans or tests) has a Save button.
      "press each choice they say, then press Save once they have finished",
      // 23 Dec, local test: asked what it suggests, Kynex said "your physio has marked 3 days as recommended". The card does not say who.
      "Do not say who recommends it or why, and do not add advice of your own."]) assert.ok(rules.includes(rule), rule);
    const line = read("lib/assistant/line.ts");
    assert.match(line, /\.\.\.LATER_TALK,/);
    // The words on the card's buttons, as the voice presses them: whole words, and "no" never lands on "Not now".
    const home = ["Start session", ...card.choices, card.not_now, "Talk to your physio Chat, video call or visit", "Report extreme pain Alert your physio now"];
    assert.equal(home[matchLabel(home, "3 days")], "3 days (recommended)");
    assert.equal(home[matchLabel(home, "4 days")], "4 days");
    assert.equal(home[matchLabel(home, "every day")], "Every day");
    assert.equal(home[matchLabel(home, "Not now")], "Not now");
    assert.equal(matchLabel(home, "no"), -1);
    // When the patient opens the line on Home with the card showing, Kynex is told to ask it; not when the line
    // opens with a request of their own, and not on a sign-up screen.
    const assistant = read("components/next/Assistant.tsx");
    assert.match(assistant, /const later = first \|\| signup \? null : laterNow\(seen\.page, inExercise\(\)\);/);
    assert.match(assistant, /Say only a few words to show you are listening\.\$\{later \? laterOpening\(later\) : ""\}`/);
    assert.match(assistant, /later_question: \{ \.\.\.later, already_asked: askedLater\.current === later\.question \}/);
  });

  test("a spoken word presses a button only when it matches whole words on it (23 Dec)", () => {
    // Found while testing the sign-up safety check: "no", with no No button on the screen, pressed
    // "Report extreme pain: alert your physio now", because "now" contains the letters "no".
    const home = ["Start session", "Talk to your physio Chat, video call or visit", "Report extreme pain Alert your physio now", "Not now", "Notifications"];
    assert.equal(matchLabel(home, "No"), -1);
    assert.equal(matchLabel(home, "yes"), -1);
    assert.equal(matchLabel([...home, "Yes", "No"], "no"), home.length + 1);
    assert.equal(matchLabel([...home, "Yes", "No"], "Yes."), home.length);
    // What worked before still works: the exact words, the first words, or whole words inside.
    assert.equal(matchLabel(home, "start session"), 0);
    assert.equal(matchLabel(home, "Start"), 0);
    assert.equal(matchLabel(home, "report extreme pain"), 2);
    assert.equal(matchLabel(home, "physio"), 1);
    assert.equal(matchLabel(["No, thanks", "Yes, send"], "no"), 0);
    assert.equal(matchLabel(["हाँ", "नहीं", "आगे बढ़ें"], "नहीं"), 1);
    assert.equal(matchLabel(["आज का सेशन शुरू करें"], "सेशन"), 0);
    assert.equal(matchLabel(home, "  "), -1);
    assert.match(read("lib/assistant/screen.ts"), /const found = all\[matchLabel\(all\.map\(\(x\) => x\.label\), label, exactOnly\)\];/);
  });

  test("the microphone goes through the echo guard", () => {
    assert.match(read("lib/talk/audio.ts"), /this\.guard\.allow\(this\.speakingNow, peak\)/);
  });

  test("a long press on the exercise screen does not open the iPhone's Copy menu", () => {
    assert.match(css, /\.nx-swap, \.nx-pip[^{]*\{[^}]*-webkit-touch-callout: none/);
  });
});
