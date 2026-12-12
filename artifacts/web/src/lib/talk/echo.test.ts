import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { EchoGuard, echoMode, isApplePhone, isEcho, isHeadsetMic, TALK_OVER_BLOCKS } from "./echo.ts";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.1 Mobile/15E148 Safari/604.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Mobile Safari/537.36";
const IPAD = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.1 Safari/605.1.15";

describe("the assistant never answers its own voice (iPhone test, 12 Dec 2026)", () => {
  test("phones are told apart", () => {
    assert.equal(isApplePhone(IPHONE, 5), true);
    assert.equal(isApplePhone(IPAD, 5), true);
    assert.equal(isApplePhone(IPAD, 0), false, "a Mac computer");
    assert.equal(isApplePhone(ANDROID, 5), false);
  });

  test("earphones are told apart from the phone's own microphone", () => {
    for (const l of ["Joel's AirPods Pro", "Headset Microphone", "Wired headset", "Bluetooth headset", "boAt Airdopes", "EarPods"]) assert.equal(isHeadsetMic(l), true, l);
    for (const l of ["iPhone Microphone", "Headset earpiece", "Speakerphone", "Default", "", "Microphone Array (Realtek)"]) assert.equal(isHeadsetMic(l), false, l);
  });

  test("iPhone loudspeaker: nothing is heard while it speaks, however loud; everything once it has stopped", () => {
    const g = new EchoGuard(echoMode("iPhone Microphone", true));
    for (let i = 0; i < 20; i++) assert.equal(g.allow(true, 0.9), false);
    assert.equal(g.allow(false, 0.01), true);
  });

  test("with earphones the patient can always talk over it", () => {
    assert.equal(new EchoGuard(echoMode("AirPods", true)).allow(true, 0.02), true);
  });

  test("Android: faint leftovers are held back, a clear voice gets through", () => {
    const g = new EchoGuard(echoMode("Speakerphone", false));
    for (let i = 0; i < 10; i++) assert.equal(g.allow(true, 0.03), false);
    for (let i = 1; i < TALK_OVER_BLOCKS; i++) assert.equal(g.allow(true, 0.3), false);
    assert.equal(g.allow(true, 0.3), true);
    assert.equal(g.allow(true, 0.02), true, "stays open through the quiet parts of a sentence");
    assert.equal(g.allow(false, 0.02), true);
    assert.equal(g.allow(true, 0.02), false, "closed again the next time it speaks");
  });

  test("the pieces it heard of itself in the video are recognised; real answers are not", () => {
    const said = "How much does it hurt right now, on a scale of zero to ten?";
    assert.equal(isEcho("How much does it hurt right now, on a scale of zero to ten?", said), true);
    assert.equal(isEcho("You have a", "You have a session today with ten exercises."), true);
    assert.equal(isEcho("Would you like to", "Would you like to start the session now, or do you need help getting"), true);
    assert.equal(isEcho("I'm here, Joel.", "Available whenever you need me. I'm here, Joel."), true);
    assert.equal(isEcho("It hurts about seven", said), false);
    assert.equal(isEcho("Ten", said), false, "a real one-word answer is kept");
    assert.equal(isEcho("No", "Yes or no?"), false);
  });
});
