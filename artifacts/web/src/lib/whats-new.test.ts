import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { decideNews, type Moment } from "./whats-new.ts";

const V = "2027-01-10";
const now = (m: Partial<Moment> = {}) => decideNews({ version: V, page: V, reloaded: false, cameFirst: false, busy: false, voice: "off", ...m });

describe("may the What is new pop-up open now", () => {
  test("only with something new, and never after another question in the same opening", () => {
    assert.equal(now(), "show");
    assert.equal(now({ version: null }), "none");
    assert.equal(now({ cameFirst: true }), "none");
  });
  test("it waits while another thing is open, a session is unfinished, or Kynex is talking", () => {
    assert.equal(now({ busy: true }), "wait");
    for (const voice of ["connecting", "waiting", "speaking"] as const) assert.equal(now({ voice }), "wait", voice);
    for (const voice of ["listening", "nomic", "offline", "error"] as const) assert.equal(now({ voice }), "show", voice);
  });
  test("a page from before the update is loaded again, once, and never lists what it does not have", () => {
    assert.equal(now({ page: "" }), "reload");
    assert.equal(now({ page: "2027-01-09" }), "reload");
    assert.equal(now({ page: "2027-01-09", reloaded: true }), "none");
    assert.equal(now({ page: "2027-01-10-2" }), "show");
    assert.equal(now({ page: "2027-01-09", busy: true }), "wait");
  });
});
