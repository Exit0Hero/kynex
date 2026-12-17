import type { FaultRule } from "../src/types.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { VoiceCoach } from "../src/coach.ts";
import { HOLD_CUE, PARTIAL_CUE, type RepRecord } from "../src/tracker.ts";

const tip = (en: string) => ({ en, hi: en });

test("never speaks while the previous line is still playing", () => {
  const c = new VoiceCoach();
  c.offer("count", tip("1"), 0);
  assert.equal(c.take(10, true), null);
  assert.equal(c.take(20, false)?.text.en, "1");
  assert.equal(c.take(30, false), null);
});

test("a count replaces a waiting tip, but a tip can't replace a waiting count", () => {
  const c = new VoiceCoach();
  c.offer("tip", tip("Keep your feet flat"), 0);
  c.offer("count", tip("3"), 100);
  assert.equal(c.take(200, false)?.text.en, "3");

  c.offer("count", tip("4"), 5000);
  assert.equal(c.offer("tip", tip("Slow down"), 5100), false);
  assert.equal(c.take(5200, false)?.text.en, "4");
});

test("a newer count replaces an older waiting count", () => {
  const c = new VoiceCoach();
  c.offer("count", tip("5"), 0);
  c.offer("count", tip("6"), 50);
  assert.equal(c.take(100, false)?.text.en, "6");
});

test("tips: at most one every 8 seconds, and the same tip at most every 20 seconds", () => {
  const c = new VoiceCoach();
  c.offer("tip", tip("A"), 0);
  assert.equal(c.take(0, false)?.text.en, "A");
  assert.equal(c.offer("tip", tip("B"), 3000), false); // too soon after A
  assert.equal(c.offer("tip", tip("A"), 9000), false); // same tip again too soon
  assert.equal(c.offer("tip", tip("B"), 9000), true);
  assert.equal(c.take(9000, false)?.text.en, "B");
  assert.equal(c.offer("tip", tip("A"), 21000), true);
});

test("a tip that waited too long is dropped", () => {
  const c = new VoiceCoach();
  c.offer("tip", tip("Keep your back straight"), 0);
  assert.equal(c.take(1000, true), null); // still speaking
  assert.equal(c.take(2000, false), null); // 2 s late: moment has passed
});

test("setup reminders repeat at most every 10 seconds", () => {
  const c = new VoiceCoach();
  c.hear([{ type: "view", ok: false, want: "side" }], 0, () => 0);
  assert.match(c.take(0, false)!.text.en, /sideways/);
  c.hear([{ type: "view", ok: false, want: "side" }], 2000, () => 0);
  assert.equal(c.take(2000, false), null);
  c.hear([{ type: "view", ok: false, want: "side" }], 6500, () => 0);
  assert.equal(c.take(6500, false), null);
  c.hear([{ type: "view", ok: false, want: "side" }], 10500, () => 0);
  assert.match(c.take(10500, false)!.text.en, /sideways/);
});

test("a start reading that had to be taken again asks the person to hold still", () => {
  const c = new VoiceCoach();
  c.hear([{ type: "baseline-retry" }], 0, () => 0);
  assert.equal(c.take(0, false)?.text.en, "Stay just as you are for a moment, please.");
});

test("a rep that isn't complete doesn't count: the coach says why and asks for it again", () => {
  const c = new VoiceCoach();
  const rep = { faults: [] as string[] } as RepRecord;
  c.hear([{ type: "partial", rep, cue: PARTIAL_CUE }], 0, () => 0);
  assert.equal(c.take(0, false)?.text.en, "Nearly there. A little further, if it feels comfortable.");
  c.hear([{ type: "partial", rep, cue: HOLD_CUE }], 3000, () => 0);
  assert.equal(c.take(3000, false)?.text.en, "Stay up there for a moment, you're doing well.");
});

test("a number is never announced twice (alternating sides)", () => {
  const c = new VoiceCoach();
  const rep = { faults: [] as string[] } as RepRecord;
  c.hear([{ type: "rep", rep }], 0, () => 1);
  assert.equal(c.takeCount(), 1);
  assert.equal(c.takeCount(), null, "taken once");
  c.hear([{ type: "rep", rep }], 1000, () => 1); // other side done, pair not complete
  assert.equal(c.takeCount(), null);
  c.hear([{ type: "rep", rep }], 2000, () => 2);
  assert.equal(c.takeCount(), 2);
  assert.equal(c.take(2000, false), null, "a clean rep has no other line");
});

test("nothing is spoken during a rep; one correction after a rep that had a problem", () => {
  const c = new VoiceCoach();
  const elbow: FaultRule = { id: "elbow-bent", message: { en: "Elbow is bending", hi: "" }, cue: { en: "Keep your elbow straight", hi: "कोहनी सीधी रखिए" }, severity: "minor", phase: "active", test: () => true };
  c.hear([{ type: "fault", side: "left", fault: elbow }], 0, () => 0, [elbow]);
  assert.equal(c.take(0, false), null);
  c.hear([{ type: "rep", rep: { faults: ["elbow-bent"] } as RepRecord }], 1500, () => 3, [elbow]);
  assert.equal(c.takeCount(), 3);
  assert.equal(c.take(1500, true), null, "the correction waits for the number to finish");
  assert.equal(c.take(1900, false)?.text.en, "That one counts. One small tip: Keep your elbow straight");
  assert.equal(VoiceCoach.soundFor({ type: "fault", side: "left", fault: elbow }), "form");
});

test("the same 'not complete' reason is said once, not after every rep", () => {
  const c = new VoiceCoach();
  const rep = { faults: [] as string[] } as RepRecord;
  c.hear([{ type: "partial", rep, cue: HOLD_CUE }], 0, () => 0);
  assert.match(c.take(0, false)!.text.en, /Stay up there/);
  c.hear([{ type: "partial", rep, cue: HOLD_CUE }], 6000, () => 0);
  assert.equal(c.take(6000, false), null, "repeat within 20 s is not spoken");
  c.hear([{ type: "partial", rep, cue: PARTIAL_CUE }], 9000, () => 0);
  assert.match(c.take(9000, false)!.text.en, /further/, "a different reason is still said");
  c.hear([{ type: "partial", rep, cue: HOLD_CUE }], 25000, () => 0);
  assert.match(c.take(25000, false)!.text.en, /Stay up there/, "said again after 20 s");
});

test("the number is handed over at once, even while a line is playing", () => {
  const c = new VoiceCoach();
  c.offer("setup", tip("Step back into the box."), 0);
  assert.equal(c.take(0, false)?.text.en, "Step back into the box.");
  c.hear([{ type: "rep", rep: { faults: [] as string[] } as RepRecord }], 500, () => 10);
  assert.equal(c.takeCount(), 10);
});

test("a correction that could not be said in time is dropped", () => {
  const c = new VoiceCoach();
  const elbow: FaultRule = { id: "elbow-bent", message: { en: "", hi: "" }, cue: { en: "Keep your elbow straight", hi: "" }, severity: "minor", phase: "active", test: () => true };
  c.hear([{ type: "rep", rep: { faults: ["elbow-bent"] } as RepRecord }], 0, () => 10, [elbow]);
  assert.equal(c.take(4000, false), null);
});

test("after clear() the next set is counted from 1 again", () => {
  const c = new VoiceCoach();
  const rep = { faults: [] as string[] } as RepRecord;
  c.hear([{ type: "rep", rep }], 0, () => 10);
  assert.equal(c.takeCount(), 10);
  c.clear();
  c.hear([{ type: "rep", rep }], 60000, () => 1);
  assert.equal(c.takeCount(), 1);
});

test("a counted rep that fell short of the whole range says so kindly; a tip, when there is one, comes first (18 Dec 2026)", () => {
  const c = new VoiceCoach();
  c.hear([{ type: "rep", rep: { faults: [] as string[], shortOfRange: true } as RepRecord }], 0, () => 1);
  assert.equal(c.takeCount(), 1);
  assert.equal(c.take(100, false)?.text.en, "That one didn't go all the way, but I've counted it.");
  const c2 = new VoiceCoach();
  const elbow: FaultRule = { id: "elbow-bent", message: { en: "", hi: "" }, cue: { en: "Try keeping your elbow straight", hi: "" }, severity: "minor", phase: "active", test: () => true };
  c2.hear([{ type: "rep", rep: { faults: ["elbow-bent"], shortOfRange: true } as RepRecord }], 0, () => 1, [elbow]);
  assert.equal(c2.takeCount(), 1);
  assert.equal(c2.take(100, false)?.text.en, "That one counts. One small tip: Try keeping your elbow straight");
  const c3 = new VoiceCoach();
  c3.hear([{ type: "rep", rep: { faults: [] as string[] } as RepRecord }], 0, () => 1);
  assert.equal(c3.takeCount(), 1);
  assert.equal(c3.take(100, false), null, "a full-range clean rep has no other line");
});
