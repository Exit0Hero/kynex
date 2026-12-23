import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { closedWhy, voiceBackAt, voiceBackLine, voiceDown } from "./down.ts";
import { kinButtonKind, kinQuestion, matchLabel } from "./screen.ts";
import { SAFETY_BY_HAND, SAFETY_PRESSED, SAFETY_WAIT, SIGNUP_MAX, SIGNUP_NOT_SAVED, SIGNUP_TALK, SIGNUP_WAIT_MS, safetyTapRefusal, signupNow, signupOpening, signupSaid } from "./signup.ts";
import type { SignupHeard, SignupVoice } from "../signup/voice.ts";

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

  test("Hey Kynex is on for everyone by default, has an Account switch, and has no dot or hint (17 Dec)", () => {
    const prefs = read("lib/prefs.ts");
    assert.match(prefs, /export const wakeOn = \(\) => read\(WAKE\) !== "off"/);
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
    assert.match(rule, /const saidYes = stateOf\("microphone"\) === "on"/);
    assert.match(rule, /if \(!\(micUsed \|\| phone === "granted" \|\| \(saidYes && soundAllowed\(\)\)\)\) return;/);
    // A no is told once, plainly (the approved "I cannot hear you" bubble), saved, and not asked again by itself.
    assert.match(assistant, /micRefused = true;[^}]*savePermission\("microphone", "off"\);\s+setState\(\(s\) => \(s === "off" \? "nomic" : s\)\)/);
    assert.match(rule, /if \(w\.mic\.running \|\| micRefused\) return;/);
    // Using the Kynex button counts as saying yes.
    assert.match(assistant, /if \(!typedTest\) savePermission\("microphone", "on"\)/);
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

  test("everyone is asked for the microphone by the approved pop-up, and a no is not asked again (22 Dec)", () => {
    // Project head, 22 Dec 2026: "the app is not asking me for microphone permission, so that needs to be corrected."
    assert.match(read("lib/permissions.ts"), /id: "microphone",\s+title: "Kynex needs your microphone",\s+why: "So you can talk to Kynex, answer by voice and join video visits with your physio\."/);
    const assistant = read("components/next/Assistant.tsx");
    // Anyone whose saved answer is not yes (never asked, or an old no) gets the approved pop-up by itself, once per
    // phone: it is remembered before the pop-up shows, so closing it counts.
    assert.match(assistant, /const micAtOpen = stateOf\("microphone"\);\s+let askOnce = micAtOpen !== "on" && !micAskedAgain\(\);/);
    assert.match(assistant, /askOnce = false;\s+markMicAskedAgain\(\);\s+clearInterval\(id\);\s+\/\/ Answered during this visit[^\n]*\n\s+if \(stateOf\("microphone"\) !== micAtOpen \|\| phone === "granted"\) return;/);
    // A phone that has the microphone blocked will not ask, so no pop-up that leads nowhere: the approved
    // "I cannot hear you" message with "How to turn it on" comes instead, once.
    assert.match(assistant, /if \(phone === "denied"\) \{[^}]*micRefused = true;\s+savePermission\("microphone", "off"\);\s+setState\(\(s\) => \(s === "off" \? "nomic" : s\)\);\s+return;\s+\}\s+setAskMic\(true\);/);
    // Someone who switched "Hey Kynex" off in Account is not asked.
    assert.match(assistant, /if \(!wakeAllowed \|\| !askOnce \|\| askMic \|\| state !== "off" \|\| noAskPage\(path\)\) return;/);
    assert.match(assistant, /const wakeAllowed = available && wakeEnabled && path !== "\/talk";/);
    assert.match(assistant, /<PermissionFlow\s+only="microphone"/);
    // Never during questions (the safety checks are among them), an exercise, or with something else open.
    for (const page of ["/questionnaire", "/session", "/talk"]) assert.ok(assistant.includes(`"${page}"`), page);
    assert.match(assistant, /if \(gone \|\| !askOnce \|\| inExercise\(\) \|\| soundPlaying\(\) \|\| line\.current \|\| audio\.current/);
    assert.match(assistant, /path\.endsWith\("\/try"\)/);
    assert.match(assistant, /querySelector\('\[role="dialog"\], \[aria-modal="true"\]'\)/);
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
      "Press Yes or No with tap only when the patient gives a clear yes or no to that line.",
      "Never work the answer out from anything said earlier, and do not call signup_said.",
      // A safety line is never put into Kynex's own words (23 Dec: asked what a line meant, it reworded it).
      "do not explain or reword it: read that line once more exactly as written",
    ]) assert.ok(talk.includes(rule), rule);
    // Everywhere else Kynex still answers a question on the screen by pressing it, as approved.
    assert.match(line, /WHEN A QUESTION IS ON THE SCREEN \(sign-up questions, the pain question\), what the patient says is their answer to it\. Call look, then press the matching option with tap/);

    const assistant = read("components/next/Assistant.tsx");
    assert.match(assistant, /case "signup_said":[^}]*return \{ \.\.\.\(await signupSaid\(signupVoice\.current, args\.text, lastSaid\.current\)\) \};/);
    assert.match(assistant, /const signup = signupNow\(\);\s+return \{ \.\.\.look\(\), exercise_running: inExercise\(\), \.\.\.\(signup \? \{ signup \} : \{\}\) \};/);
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
    assert.match(press, /const r = tap\(String\(args\.label \?\? ""\), safety\);/);
    assert.match(press, /if \(safety\) \{\s+safetyPressed\.current = "pressed";\s+return \{ done: true, pressed: r\.pressed, note: SAFETY_PRESSED \};/);
    // Open again only after Kynex has spoken (the next line) AND the patient has then spoken.
    assert.match(assistant, /if \(safetyPressed\.current === "pressed"\) safetyPressed\.current = "asked";/);
    assert.match(assistant, /if \(isEcho\(turn\.current\.heard, lastSaid\.current\)\) return;\s+\/\/[^\n]*\n\s+if \(safetyPressed\.current === "asked"\) safetyPressed\.current = "no";/);
    assert.equal(safetyTapRefusal("Yes", false), null);
    assert.equal(safetyTapRefusal("No", true), SAFETY_WAIT);
    assert.equal(safetyTapRefusal("Yes", true), SAFETY_WAIT);
    // "None of these" answers several lines at once: left to the patient's own hand.
    for (const label of ["None of these", "None of the others", "इनमें से कुछ नहीं", "बाकी में से कुछ नहीं"]) assert.equal(safetyTapRefusal(label, false), SAFETY_BY_HAND, label);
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
