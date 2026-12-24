import { test } from "node:test";
import assert from "node:assert/strict";
import { openCamera } from "./camera-open.ts";

const stream = {} as MediaStream;
const err = (name: string) => Object.assign(new Error(name), { name });
const recorder = (answers: (MediaStream | Error)[]) => {
  const calls: MediaStreamConstraints[] = [];
  const gum = async (c: MediaStreamConstraints) => { calls.push(c); const a = answers.shift()!; if (a instanceof Error) throw a; return a; };
  return { gum, calls };
};
const fps = (c: MediaStreamConstraints) => (c.video as MediaTrackConstraints).frameRate;

test("switch off: one normal request (ideal 30), exactly as before", async () => {
  const r = recorder([stream]);
  assert.equal(await openCamera(r.gum, "user", false), stream);
  assert.equal(r.calls.length, 1);
  assert.deepEqual(fps(r.calls[0]!), { ideal: 30 });
});

test("switch on and supported: asks for at least 30", async () => {
  const r = recorder([stream]); const notes: string[] = [];
  assert.equal(await openCamera(r.gum, "user", true, (o) => notes.push(o)), stream);
  assert.deepEqual(fps(r.calls[0]!), { min: 30, ideal: 30 });
  assert.deepEqual(notes, ["granted"]);
});

test("switch on, camera cannot do 30: falls back to the normal request and the camera starts", async () => {
  for (const name of ["OverconstrainedError", "NotReadableError", "AbortError", "TypeError"]) {
    const r = recorder([err(name), stream]); const notes: string[] = [];
    assert.equal(await openCamera(r.gum, "environment", true, (o) => notes.push(o)), stream);
    assert.equal(r.calls.length, 2);
    assert.deepEqual(fps(r.calls[1]!), { ideal: 30 });
    assert.deepEqual(notes, [name]);
  }
});

test("permission refused: not retried, the same error reaches the screen as without the switch", async () => {
  const r = recorder([err("NotAllowedError"), stream]);
  await assert.rejects(openCamera(r.gum, "user", true), { name: "NotAllowedError" });
  assert.equal(r.calls.length, 1);
});
