// Camera reliability C1/C2 (docs/camera-evidence/2026-12-19_camera-reliability-criteria.md). UNIT.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  CAMERA_ERROR_TEXT,
  CameraFailure,
  RECONNECT_WINDOW_MS,
  ReconnectBudget,
  cameraErrorCode,
  cameraErrorText,
  type CameraErrorCode,
} from "./camera-errors.ts";

const dom = (name: string) => Object.assign(new Error("browser message"), { name });

test("C1-1: every browser camera failure maps to one code", () => {
  const cases: Array<[unknown, CameraErrorCode]> = [
    [dom("NotAllowedError"), "permission"],
    [dom("SecurityError"), "permission"],
    [dom("NotReadableError"), "in-use"],
    [dom("AbortError"), "in-use"],
    [dom("TrackStartError"), "in-use"],
    [dom("NotFoundError"), "not-found"],
    [dom("OverconstrainedError"), "not-found"],
    [dom("DevicesNotFoundError"), "not-found"],
    [new CameraFailure("unsupported"), "unsupported"],
    [new CameraFailure("disconnected"), "disconnected"],
    [new CameraFailure("stalled"), "stalled"],
    [new TypeError("Cannot read properties of undefined (reading 'activeTexture')"), "graphics"],
    [new Error("WebGL context lost"), "graphics"],
    [new Error("model download failed"), "other"],
    ["text", "other"],
    [null, "other"],
  ];
  for (const [e, code] of cases) assert.equal(cameraErrorCode(e), code, String((e as Error)?.name ?? e));
});

test("C1-2: every code has English and Hindi text, and Hindi screens get Hindi", () => {
  for (const code of Object.keys(CAMERA_ERROR_TEXT) as CameraErrorCode[]) {
    const { en, hi } = CAMERA_ERROR_TEXT[code];
    assert.ok(en.length > 10 && hi.length > 10, code);
    assert.match(hi, /[\u0900-\u097F]/, `${code} Hindi text is in Devanagari`);
    assert.ok(cameraErrorText(code, "hi").includes(hi), code);
    assert.ok(!/[\u0900-\u097F]/.test(cameraErrorText(code, "en")), `${code} English text has no Hindi`);
  }
});

test("C1-3: the English texts the app showed before are unchanged", () => {
  assert.equal(cameraErrorText("permission", "en"), "Camera permission was refused. Allow the camera for this site in the browser settings, then try again.");
  assert.equal(cameraErrorText("unsupported", "en"), "This browser can't use the camera. Open Kynex in Chrome, Edge or Safari.");
  assert.equal(cameraErrorText("disconnected", "en"), "Camera tracking stopped: Camera disconnected. Use manual counting or finish the exercise.");
  assert.equal(cameraErrorText("stalled", "en"), "Camera tracking stopped: Camera stopped supplying frames. Use manual counting or finish the exercise.");
  // The hook's own failures carry the same English message (kept for diagnostics and "Count by tapping instead").
  assert.equal(new CameraFailure("disconnected").message, "Camera disconnected. Use manual counting or finish the exercise.");
  assert.equal(new CameraFailure("unsupported").message, CAMERA_ERROR_TEXT.unsupported.en);
});

test("C1-4: busy and missing cameras tell the patient what to do", () => {
  assert.match(cameraErrorText("in-use", "en"), /Close other apps/);
  assert.match(cameraErrorText("not-found", "en"), /Connect a camera/);
});

test("C2-1/C2-2: one automatic restart, then none for 30 s", () => {
  const b = new ReconnectBudget();
  assert.equal(b.take(1_000), true, "first drop restarts");
  assert.equal(b.take(1_500), false, "a drop straight after the restart shows the error");
  assert.equal(b.take(1_000 + RECONNECT_WINDOW_MS - 1), false, "still inside the window");
  assert.equal(b.take(1_000 + RECONNECT_WINDOW_MS), true, "a drop 30 s later may restart again");
  assert.equal(b.take(Number.NaN), false, "a broken clock never restarts");
});

test("C2-3: a start the screen asks for resets the budget", () => {
  const b = new ReconnectBudget();
  assert.equal(b.take(5_000), true);
  b.reset();
  assert.equal(b.take(5_100), true);
});

test("C2-1/C2-5/C2-6 (SOURCE): reconnect only inside the continuity watch, recorded in diagnostics", () => {
  const src = readFileSync(new URL("./pose.ts", import.meta.url), "utf8");
  const watchAt = src.indexOf("if (watch) {");
  const dropAt = src.indexOf("const drop = (e: CameraFailure)");
  assert.ok(watchAt > 0 && dropAt > watchAt, "the reconnect lives inside the experimental continuity watch");
  assert.match(src, /diagEvent\("camera-reconnect", e\.code\)/);
  assert.match(src, /startRef\.current\?\.\(facingMode, true\)/, "same facing mode, marked as a reconnect");
  assert.match(src, /if \(!reconnecting\) reconnect\.current\.reset\(\)/);
  // The only callers of drop are the two watch failures (track ended, no frames).
  assert.equal((src.match(/drop\(new CameraFailure\(/g) ?? []).length, 2);
});
