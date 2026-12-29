import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { forgetMicAnswers, localDay, mayAskHere, micPutOffToday, micSaidYes, micStep, putMicOff, saveMicYes, type MicStep, type PhoneMic } from "./mic-ask.ts";

/**
 * Project head, 24 Dec 2026, about the live app on an Android phone: "Its not asking me for the mic permission"
 * (and the same on 22 Dec). The rule these tests hold: the phone's real state decides every time; nothing counts as
 * asked until a button is pressed; "Not now" holds for that day only; a new account, "Start again" and switching
 * "Hey Kynex" on in Account ask afresh.
 */
const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

/** A phone's storage, as the app uses it. */
function phoneStore(seed: Record<string, string> = {}) {
  const data = new Map(Object.entries(seed));
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k), data };
}

describe("who is asked for the microphone, and when (24 Dec 2026)", () => {
  test("every phone state with every saved answer", () => {
    const table: [PhoneMic, boolean, boolean, MicStep][] = [
      // phone, said yes to Kynex before, pressed "Not now" today -> what happens
      // The phone allows it: listen, whatever was saved. No pop-up.
      ["granted", false, false, "listen"],
      ["granted", true, false, "listen"],
      ["granted", false, true, "listen"],
      ["granted", true, true, "listen"],
      // The phone has not been asked: the approved pop-up. Someone who already said yes to Kynex gets the phone's
      // own question on their first touch instead. "Not now" today: nothing more today.
      ["prompt", false, false, "popup"],
      ["prompt", true, false, "phone"],
      ["prompt", false, true, "nothing"],
      ["prompt", true, true, "phone"],
      // The phone blocks it: the "I cannot hear you" message with how to turn it on, once a day.
      ["denied", false, false, "blocked"],
      ["denied", true, false, "blocked"],
      ["denied", false, true, "nothing"],
      ["denied", true, true, "nothing"],
      // The phone cannot say: treated as not asked yet.
      ["unknown", false, false, "popup"],
      ["unknown", true, false, "phone"],
      ["unknown", false, true, "nothing"],
      ["unknown", true, true, "phone"],
    ];
    for (const [phone, saidYes, putOffToday, want] of table) assert.equal(micStep(phone, { saidYes, putOffToday }), want, `${phone}, said yes ${saidYes}, not now today ${putOffToday}`);
  });

  test("an old saved answer on the phone never stops the question (what was wrong on the head's phone)", () => {
    // The first rule saved "asked" once per phone for ever, before anyone pressed anything, and trusted the app's own
    // saved yes or no over the phone. Neither is read now.
    const old = phoneStore({ "kynex-mic-asked": "1", "kynex.permissions": '{"microphone":"off"}' });
    assert.equal(micPutOffToday("a1", "2026-12-24", old), false);
    assert.equal(micSaidYes("a1", old), false);
    assert.equal(micStep("prompt", { saidYes: micSaidYes("a1", old), putOffToday: micPutOffToday("a1", "2026-12-24", old) }), "popup");
    const assistant = read("components/next/Assistant.tsx");
    assert.doesNotMatch(assistant, /askOnce|micAskedAgain|markMicAskedAgain|micAtOpen/);
    assert.doesNotMatch(read("lib/prefs.ts"), /micAskedAgain|markMicAskedAgain/);
  });

  test("a reload, or closing the app, before any button is pressed changes nothing: it is asked again", () => {
    const phone = phoneStore();
    // The pop-up is on the screen; nothing has been saved.
    assert.deepEqual([...phone.data.keys()], []);
    assert.equal(micStep("prompt", { saidYes: micSaidYes("a1", phone), putOffToday: micPutOffToday("a1", "2026-12-24", phone) }), "popup");
    // In the app: showing the pop-up saves nothing; only its buttons do.
    const assistant = read("components/next/Assistant.tsx");
    assert.match(assistant, /\} else if \(step === "popup"\) setAskMic\(true\);/);
    const shown = assistant.slice(assistant.indexOf("{askMic && ("), assistant.indexOf("</Ctx.Provider>"));
    assert.match(shown, /onDone=\{\(\) => \{\s+setAskMic\(false\);[\s\S]{0,260}if \(stateOf\("microphone"\) === "on"\) saveMicYes\(me\.id, true\);\s+else putMicOff\(me\.id\);/);
    assert.equal((assistant.match(/putMicOff\(me\.id\)/g) ?? []).length, 4, "after the pop-up's button, a no to the phone, the blocked message, and Not now in the other pop-ups");
  });

  test('"Not now" is respected for the rest of that day, then asked again', () => {
    const phone = phoneStore();
    putMicOff("a1", "2026-12-24", phone);
    assert.equal(micPutOffToday("a1", "2026-12-24", phone), true);
    assert.equal(micStep("prompt", { saidYes: false, putOffToday: micPutOffToday("a1", "2026-12-24", phone) }), "nothing");
    // The next day.
    assert.equal(micPutOffToday("a1", "2026-12-25", phone), false);
    assert.equal(micStep("prompt", { saidYes: false, putOffToday: micPutOffToday("a1", "2026-12-25", phone) }), "popup");
    // The day is the person's own day, by the phone's clock: 11:59 pm and 12:01 am are different days.
    assert.equal(localDay(new Date(2026, 11, 24, 23, 59)), "2026-12-24");
    assert.equal(localDay(new Date(2026, 11, 25, 0, 1)), "2026-12-25");
    assert.equal(localDay(new Date(2027, 0, 5, 9, 0)), "2027-01-05");
  });

  test("a new account on the same phone is asked afresh", () => {
    const phone = phoneStore();
    putMicOff("a1", "2026-12-24", phone);
    saveMicYes("a2", true, phone);
    assert.equal(micPutOffToday("a-new", "2026-12-24", phone), false);
    assert.equal(micSaidYes("a-new", phone), false);
    assert.equal(micStep("prompt", { saidYes: micSaidYes("a-new", phone), putOffToday: micPutOffToday("a-new", "2026-12-24", phone) }), "popup");
    // The others keep their own answers.
    assert.equal(micPutOffToday("a1", "2026-12-24", phone), true);
    assert.equal(micSaidYes("a2", phone), true);
    // A yes can be taken back (a no to the phone's own question): tomorrow the pop-up explains first.
    saveMicYes("a2", false, phone);
    assert.equal(micSaidYes("a2", phone), false);
  });

  test('"Start again" forgets every microphone answer kept on the phone', () => {
    const phone = phoneStore({ "kynex-mic-asked": "1" });
    putMicOff("a1", "2026-12-24", phone);
    saveMicYes("a1", true, phone);
    forgetMicAnswers(undefined, phone);
    assert.equal(micPutOffToday("a1", "2026-12-24", phone), false);
    assert.equal(micSaidYes("a1", phone), false);
    assert.equal(phone.getItem("kynex-mic-asked"), null);
    // Every "Start again" in the app goes through replayIntro(true), which does this.
    assert.match(read("lib/prefs.ts"), /export function replayIntro\(on: boolean\): void \{\s+if \(on\) forgetMicAnswers\(\);/);
    // Fork: the WelcomeBack "go Home or restart" screen is open testing and is not in this fork (CLAUDE.md).
    for (const page of ["pages/patient/QuestionnaireClassic.tsx", "pages/patient/QuestionnaireConversation.tsx", "pages/patient/V2Screens.tsx"]) assert.match(read(page), /replayIntro\(true\)/, page);
  });

  test('switching "Hey Kynex" on in Account asks straight away, even after "Not now" today', () => {
    const phone = phoneStore();
    putMicOff("a1", "2026-12-24", phone);
    saveMicYes("a1", true, phone);
    forgetMicAnswers("a1", phone);
    assert.equal(micPutOffToday("a1", "2026-12-24", phone), false);
    // Only today's "Not now" goes; a yes already given stays.
    assert.equal(micSaidYes("a1", phone), true);
    const assistant = read("components/next/Assistant.tsx");
    assert.match(assistant, /const switched = \(\) => \{\s+if \(!wakeOn\(\)\) return;\s+forgetMicAnswers\(me\.id\);\s+micRefused = false;\s+setState\(\(s\) => \(s === "nomic" \? "off" : s\)\);\s+\};\s+window\.addEventListener\(WAKE_EVENT, switched\);/);
  });

  test("where it may come up: never over a safety question, an exercise, a video or another pop-up", () => {
    // Ordinary pages.
    for (const path of ["/", "/account", "/account/plan", "/progress", "/care", "/care/shop", "/kin", "/settings"]) assert.equal(mayAskHere(path, null), true, path);
    // Never on an exercise, the voice trial, the permissions page or a "try it" page.
    for (const path of ["/session", "/session/abc", "/talk", "/permissions", "/plan", "/plan/check", "/care/shop/checkout", "/learn/wall-push-up/try"]) assert.equal(mayAskHere(path, null), false, path);
    // The sign-up questions: only for someone answering by talking, on an ordinary question. Never over a safety
    // question, the stop page or the first screen.
    assert.equal(mayAskHere("/questionnaire", { safety: false }), true);
    assert.equal(mayAskHere("/questionnaire", { safety: true }), false);
    assert.equal(mayAskHere("/questionnaire", null), false);
    assert.equal(mayAskHere("/questionnaire", { safety: false, kind: "talk" }), true);
    // Someone who has just chosen "Answer on the screen" is not asked for the microphone during the questions: they
    // are asked on Home afterwards, or the moment they choose to talk.
    assert.equal(mayAskHere("/questionnaire", { safety: false, kind: "tap" }), false);
    assert.equal(mayAskHere("/questionnaire", { safety: true, kind: "tap" }), false);
    // Not over the first screen (choosing "Talk to Kynex" there asks the phone itself), nor the check at the end.
    assert.equal(mayAskHere("/questionnaire", { safety: false, kind: "choice" }), false);
    assert.equal(mayAskHere("/questionnaire", { safety: false, kind: "review" }), false);
    const assistant = read("components/next/Assistant.tsx");
    assert.match(assistant, /if \(gone \|\| micRefused \|\| wake\.current\?\.mic\.running \|\| inExercise\(\) \|\| soundPlaying\(\) \|\| line\.current \|\| audio\.current \|\| document\.visibilityState !== "visible"\) return;\s+if \(!mayAskHere\(location\.pathname, signupNow\(\)\)\) return;\s+if \(document\.querySelector\('\[role="dialog"\], \[role="alertdialog"\], \[aria-modal="true"\]'\)\) return;/);
    // Someone who switched "Hey Kynex" off in Account is not asked at all.
    assert.match(assistant, /if \(!wakeAllowed \|\| askMic \|\| state !== "off"\) return;/);
  });

  test("the phone's own state is what the app goes by, and the approved pop-up and message are what it shows", () => {
    const assistant = read("components/next/Assistant.tsx");
    // Asked from the phone every time, never taken from the app's own saved answer.
    assert.match(assistant, /micStatus = await navigator\.permissions\.query\(\{ name: "microphone" as PermissionName \}\);/);
    assert.match(assistant, /return micStatus\?\.state \?\? "unknown";/);
    assert.equal((assistant.match(/micStep\(phone, \{ saidYes: micUsed \|\| micSaidYes\(me\.id\), putOffToday: micPutOffToday\(me\.id\) \}\)/g) ?? []).length, 2);
    // Listening, or the phone's own question for someone who has said yes (only after one touch).
    assert.match(assistant, /if \(!\(step === "listen" \|\| \(step === "phone" && \(micUsed \|\| soundAllowed\(\)\)\)\)\) return;\s+void w\.mic\.start\(\)/);
    // Blocked: the approved "I cannot hear you" message, once a day. Not asked: the approved pop-up.
    assert.match(assistant, /if \(step === "blocked"\) \{[^}]*micRefused = true;\s+putMicOff\(me\.id\);\s+savePermission\("microphone", "off"\);\s+setState\(\(s\) => \(s === "off" \? "nomic" : s\)\);\s+\} else if \(step === "popup"\) setAskMic\(true\);/);
    assert.match(assistant, /<PermissionFlow\s+only="microphone"/);
    // A no to the phone's own question is a button pressed: not asked again today, and the yes is taken back.
    assert.match(assistant, /const refused = \(\) => \{\s+micRefused = true;[\s\S]{0,200}putMicOff\(me\.id\);\s+saveMicYes\(me\.id, false\);\s+savePermission\("microphone", "off"\);/);
    // The Kynex button (and "Talk to Kynex" on the first sign-up screen, which uses the same start) asks the phone
    // directly, and a yes there is remembered for this account.
    assert.match(assistant, /if \(!typedTest\) \{\s+savePermission\("microphone", "on"\);\s+saveMicYes\(me\.id, true\);\s+\}/);
    // An answer in the other permission pop-ups counts as a button pressed too.
    assert.match(assistant, /if \(saved !== micSaved\) \{\s+micSaved = saved;\s+if \(saved === "off"\) putMicOff\(me\.id\);\s+else if \(saved === "on"\) saveMicYes\(me\.id, true\);\s+\}/);
  });
});
