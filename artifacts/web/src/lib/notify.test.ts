import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { arrivedText, clockText, mayAsk, rangeText } from "./notify.ts";

describe("times in words", () => {
  test("a time of day", () => {
    assert.deepEqual([clockText(480, "en"), clockText(1080, "en"), clockText(0, "en"), clockText(720, "en")], ["8:00 am", "6:00 pm", "12:00 am", "12:00 pm"]);
    assert.deepEqual([clockText(480, "hi"), clockText(1080, "hi"), clockText(510, "hi"), clockText(1260, "hi")], ["सुबह 8 बजे", "शाम 6 बजे", "सुबह 8:30 बजे", "रात 9 बजे"]);
  });
  test("the quiet hours", () => assert.deepEqual([rangeText(1260, 480, "en"), rangeText(1260, 480, "hi")], ["9 pm to 8 am", "रात 9 से सुबह 8"]));
  test("when a message came", () => {
    const now = new Date(2026, 11, 26, 14, 0);
    assert.deepEqual(arrivedText(new Date(2026, 11, 26, 10, 12), now, "en"), { group: "today", text: "10:12 am" });
    assert.deepEqual(arrivedText(new Date(2026, 11, 26, 10, 12), now, "hi"), { group: "today", text: "सुबह 10:12" });
    assert.deepEqual(arrivedText(new Date(2026, 11, 25, 23, 0), now, "en"), { group: "week", text: "Fri" });
    assert.equal(arrivedText(new Date(2026, 11, 12, 9, 0), now, "en").group, "earlier");
  });
});

describe("may Home ask now", () => {
  test("only where it can lead somewhere", () => {
    assert.equal(mayAsk("none", "can_ask", false), false);
    assert.equal(mayAsk("first", "can_ask", false), true);
    assert.equal(mayAsk("first", "add_to_home_screen", false), true);
    assert.equal(mayAsk("first", "blocked", false), false);
    assert.equal(mayAsk("first", "unavailable", false), false);
  });
  test("a device that had its question is not asked to finish again", () => {
    assert.equal(mayAsk("finish", "can_ask", true), false);
    assert.equal(mayAsk("finish", "can_ask", false), true, "the iPhone's Home Screen app starts with its own memory");
  });
});
