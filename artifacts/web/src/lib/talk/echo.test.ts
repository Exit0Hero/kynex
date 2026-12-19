import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { EchoGuard, echoMode, isApplePhone, isEcho, isHeadsetMic, TALK_OVER_BLOCKS } from "./echo.ts";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.1 Mobile/15E148 Safari/604.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Mobile Safari/537.36";
const IPAD = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.1 Safari/605.1.15";

describe("voice echo protection", () => {
  test("identifies Apple mobile devices and headset microphones", () => {
    assert.equal(isApplePhone(IPHONE, 5), true);
    assert.equal(isApplePhone(IPAD, 5), true);
    assert.equal(isApplePhone(IPAD, 0), false);
    assert.equal(isApplePhone(ANDROID, 5), false);
    assert.equal(isHeadsetMic("AirPods Pro"), true);
    assert.equal(isHeadsetMic("Headset earpiece"), false);
  });

  test("holds speaker echo back and permits a clear Android interruption", () => {
    const iphone = new EchoGuard(echoMode("iPhone Microphone", true));
    for (let i = 0; i < 20; i++) assert.equal(iphone.allow(true, 0.9), false);
    assert.equal(iphone.allow(false, 0.01), true);

    const android = new EchoGuard(echoMode("Speakerphone", false));
    for (let i = 0; i < 10; i++) assert.equal(android.allow(true, 0.03), false);
    for (let i = 1; i < TALK_OVER_BLOCKS; i++) assert.equal(android.allow(true, 0.3), false);
    assert.equal(android.allow(true, 0.3), true);
    assert.equal(android.allow(true, 0.02), true);
  });

  test("keeps the headset path open and ignores longer echoes, not short answers", () => {
    assert.equal(new EchoGuard(echoMode("AirPods", true)).allow(true, 0.02), true);
    const said = "How much does it hurt right now, on a scale of zero to ten?";
    assert.equal(isEcho("How much does it hurt right now", said), true);
    assert.equal(isEcho("It hurts about seven", said), false);
    assert.equal(isEcho("No", "Yes or no?"), false);
  });
});
