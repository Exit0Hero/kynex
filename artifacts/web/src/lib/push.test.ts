import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import vm from "node:vm";
import { keyBytes, pushHere, type Surroundings } from "./push.ts";

const android: Surroundings = { userAgent: "Mozilla/5.0 (Linux; Android 15) Chrome/140 Mobile", touchPoints: 5, standalone: false, hasPush: true, permission: "default" };
const iphone: Surroundings = { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) Safari", touchPoints: 5, standalone: false, hasPush: false, permission: undefined };

describe("what can be asked on this device", () => {
  test("Android can be asked in the browser; an iPhone needs the Home Screen first", () => {
    assert.equal(pushHere(android), "can_ask");
    assert.equal(pushHere(iphone), "add_to_home_screen");
    assert.equal(pushHere({ ...iphone, standalone: true, hasPush: true, permission: "default" }), "can_ask");
    assert.equal(pushHere({ ...iphone, userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X) Safari" }), "add_to_home_screen", "an iPad calls itself a Mac");
  });
  test("allowed, refused, and a browser that cannot", () => {
    assert.equal(pushHere({ ...android, permission: "granted" }), "on");
    assert.equal(pushHere({ ...android, permission: "denied" }), "blocked");
    assert.equal(pushHere({ ...android, hasPush: false }), "unavailable");
  });
  test("our key is read back byte for byte", () => assert.deepEqual([...keyBytes("-_8BAg")], [251, 255, 1, 2]));
});

type Handler = (e: unknown) => void;
/** Runs the real background file with a pretend browser around it. */
function background(openPages: { url: string; postMessage: (m: unknown) => void; focus: () => unknown }[] = []) {
  const on: Record<string, Handler> = {};
  const shown: { title: string; options: { body: string; tag: string; data: { link: string } } }[] = [];
  const opened: string[] = [];
  const calls: { url: string; body: string }[] = [];
  const self = {
    addEventListener: (name: string, fn: Handler) => (on[name] = fn),
    skipWaiting: () => {},
    location: { origin: "https://kynex.test" },
    navigator: {},
    registration: { showNotification: async (title: string, options: (typeof shown)[0]["options"]) => void shown.push({ title, options }) },
    clients: { claim: async () => {}, matchAll: async () => openPages, openWindow: async (l: string) => void opened.push(l) },
  };
  const fetch = async (url: string, init: { body: string }) => void calls.push({ url, body: init.body });
  vm.runInNewContext(readFileSync(new URL("../../public/push-sw.js", import.meta.url), "utf8"), { self, fetch, URL, console });
  const fire = async (name: string, event: object) => {
    let work: Promise<unknown> | undefined;
    on[name]!({ ...event, waitUntil: (p: Promise<unknown>) => (work = p) });
    await work;
  };
  return { on, shown, opened, calls, fire };
}
const push = (data: unknown) => ({ data: { json: () => (typeof data === "string" ? JSON.parse(data) : data) } });
const tap = (data: object) => ({ notification: { data, close: () => {} } });

describe("the background file", () => {
  test("shows the message it was sent", async () => {
    const b = background();
    await b.fire("push", push({ id: "a1", title: "You have a new message", body: "Open Kynex to read it.", link: "/reports/1" }));
    assert.equal(b.shown[0]!.title, "You have a new message");
    assert.equal(b.shown[0]!.options.tag, "a1");
    assert.equal(b.shown[0]!.options.data.link, "/reports/1");
  });
  test("always shows something, even when the message is empty or broken", async () => {
    const b = background();
    await b.fire("push", { data: null });
    await b.fire("push", push("{not json"));
    assert.deepEqual(b.shown.map((s) => s.title), ["Kynex", "Kynex"]);
  });
  test("a tap never opens another site", async () => {
    const b = background();
    for (const link of ["https://evil.test", "//evil.test", "/\\evil.test", undefined]) {
      await b.fire("push", push({ id: "x", title: "t", body: "b", link }));
      await b.fire("notificationclick", tap(b.shown.at(-1)!.options.data));
    }
    assert.deepEqual(b.opened, ["/", "/", "/", "/"]);
  });
  test("with Kynex open, a tap brings it forward and leaves the page to the app", async () => {
    const said: unknown[] = [];
    const b = background([{ url: "https://kynex.test/session", postMessage: (m) => said.push(m), focus: () => {} }]);
    await b.fire("notificationclick", tap({ id: "a1", link: "/visits" }));
    assert.deepEqual(JSON.parse(JSON.stringify(said)), [{ type: "kynex-open", link: "/visits" }]);
    assert.deepEqual(b.opened, []);
    assert.deepEqual(b.calls, [{ url: "/api/me/notifications/read", body: '{"ids":["a1"]}' }]);
  });
  test("it keeps no pages, so it can never show an old version of the app", () => assert.equal(background().on.fetch, undefined));
});
