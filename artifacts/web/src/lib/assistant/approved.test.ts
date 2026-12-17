import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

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

  test("the microphone goes through the echo guard", () => {
    assert.match(read("lib/talk/audio.ts"), /this\.guard\.allow\(this\.speakingNow, peak\)/);
  });

  test("a long press on the exercise screen does not open the iPhone's Copy menu", () => {
    assert.match(css, /\.nx-swap, \.nx-pip[^{]*\{[^}]*-webkit-touch-callout: none/);
  });
});
