import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { closedWhy, voiceBackAt, voiceBackLine, voiceDown } from "./down.ts";
import { kinButtonKind, kinQuestion } from "./screen.ts";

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

  test("the microphone goes through the echo guard", () => {
    assert.match(read("lib/talk/audio.ts"), /this\.guard\.allow\(this\.speakingNow, peak\)/);
  });

  test("a long press on the exercise screen does not open the iPhone's Copy menu", () => {
    assert.match(css, /\.nx-swap, \.nx-pip[^{]*\{[^}]*-webkit-touch-callout: none/);
  });
});
