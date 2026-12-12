import { test } from "node:test";
import assert from "node:assert/strict";
import { RoomHint, roomIssueOf, ROOM_LINE_MS } from "./step-room.ts";

const T = { en: "Leave room for the step: step back a little, or put the phone a little lower.", hi: "कदम के लिए जगह छोड़िए" };

test("only a framing event marked room is step-room guidance", () => {
  assert.equal(roomIssueOf([{ type: "framing", issue: { edges: ["bottom"], missing: [27] } } as never]), null);
  assert.equal(roomIssueOf([{ type: "rep" }]), null);
  assert.deepEqual(roomIssueOf([{ type: "placement" }, { type: "framing", issue: { room: true, edges: ["bottom"], missing: [27, 28] } } as never]), { room: true, edges: ["bottom"], missing: [27, 28] });
});

test("shown on screen, said once when the voice is free, gone when a rep starts or after a while", () => {
  const h = new RoomHint();
  assert.equal(h.shown(0), null);
  h.offer(T, 1000);
  assert.equal(h.take(true), null, "never over a line still playing");
  assert.equal(h.take(false), T);
  assert.equal(h.take(false), null, "said once");
  h.offer(T, 3000);
  assert.equal(h.take(false), null, "said once per set even if offered again");
  assert.equal(h.shown(3500), T);
  assert.equal(h.shown(3000 + ROOM_LINE_MS + 1), null);
  h.clear();
  assert.equal(h.shown(3500), null, "gone once a rep starts");
});
