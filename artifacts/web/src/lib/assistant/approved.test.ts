import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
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

  // Fork policy (approved opt-in privacy policy): Hey Kynex stays off until this device saves consent.
  test("Hey Kynex is opt-in, has an Account switch, and has no dot or hint", () => {
    const prefs = read("lib/prefs.ts");
    assert.match(prefs, /export const wakeOn = \(\) => read\(WAKE\) === "on"/);
    assert.match(prefs, /export function setWake/);
    const kynexAI = read("components/next/KynexAI.tsx");
    assert.doesNotMatch(kynexAI, /Say Hey Kynex|Say “Hey Kynex”|wake/i);
  });

  test("Hey Kynex: the quiet microphone closes before the assistant opens its own, and never asks the phone by itself", () => {
    const assistant = read("components/next/Assistant.tsx");
    // The assistant takes the microphone first.
    assert.ok(assistant.indexOf("wake.current?.mic.stop()") < assistant.indexOf("await a.startMic()"));
    // It runs only while the assistant is off, and only once the microphone has been allowed for Kynex.
    assert.match(assistant, /if \(assistantBusy \|\| document\.visibilityState !== "visible"\) return w\.mic\.stop\(\)/);
    assert.match(assistant, /void micAllowed\(\)\.then\(/);
    // Deaf while a recorded exercise line plays; off on the voice trial page.
    assert.match(assistant, /isSpeaking\(\) \|\| videoTalking\(\) \? w\.listener\.pause\(\) : w\.listener\.resume\(\)/);
    assert.match(assistant, /path !== "\/talk"/);
    // Hearing its name starts the same conversation the button does, and it is told how it was called.
    assert.match(assistant, /startRef\.current\(undefined, "voice"\)/);
    assert.match(assistant, /called you by saying "Hey Kynex"/);
    // The quiet microphone sends sound only to the on-phone listener.
    const mic = read("lib/assistant/wake-mic.ts");
    assert.match(mic, /this\.listener\.feed\(e\.data, ctx\.sampleRate\)/);
    assert.doesNotMatch(mic, /fetch\(|WebSocket|XMLHttpRequest|sendBeacon/);
  });

  test("the microphone goes through the echo guard", () => {
    assert.match(read("lib/talk/audio.ts"), /this\.guard\.allow\(this\.speakingNow, peak\)/);
  });

  test("a long press on the exercise screen does not open the iPhone's Copy menu", () => {
    assert.match(css, /\.nx-swap, \.nx-pip[^{]*\{[^}]*-webkit-touch-callout: none/);
  });
});
