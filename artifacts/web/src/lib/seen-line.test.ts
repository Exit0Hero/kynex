import { test } from "node:test";
import assert from "node:assert/strict";
import { furthestLine, NO_SEEN, seenLine, seenMarkOf } from "./seen-line.ts";

const snap = (full: number, partial: number, uncertain = 0) => ({ reps: { full, partial }, uncertain, holdsCompleted: 0 });

test("nine short raises and none counted: 9 seen, not full range yet (English and Hindi)", () => {
  assert.equal(seenLine(snap(0, 9), NO_SEEN, true, "en"), "9 seen · not full range yet");
  assert.equal(seenLine(snap(0, 9), NO_SEEN, true, "hi"), "9 दिखे · अभी पूरी सीमा नहीं");
});

test("no line when everything seen was counted, nothing was seen, or counting has not started", () => {
  assert.equal(seenLine(snap(5, 0), NO_SEEN, true, "en"), null);
  assert.equal(seenLine(snap(0, 0), NO_SEEN, true, "en"), null);
  assert.equal(seenLine(snap(0, 3), NO_SEEN, false, "en"), null);
  assert.equal(seenLine(null, NO_SEEN, true, "en"), null);
});

test("counted plus short movements are all 'seen'; only unconfirmed ones get their own wording", () => {
  assert.equal(seenLine(snap(4, 2, 1), NO_SEEN, true, "en"), "7 seen · not full range yet");
  assert.equal(seenLine(snap(4, 0, 2), NO_SEEN, true, "en"), "6 seen · 2 not confirmed by the camera");
});

test("a raise that reached the range but was too quick is not called short of range (phone check 27 Dec)", () => {
  assert.equal(seenLine(snap(5, 1), NO_SEEN, true, "en", 1), "6 seen · hold the top a little longer");
  assert.equal(seenLine(snap(5, 1), NO_SEEN, true, "hi", 1), "6 दिखे · ऊपर थोड़ा और रुकिए");
  assert.equal(seenLine(snap(5, 2), NO_SEEN, true, "en", 1), "7 seen · not full range yet");
});

test("only this set: movements before the set's start are left out", () => {
  const m = seenMarkOf(snap(10, 3, 1));
  assert.equal(seenLine(snap(10, 3, 1), m, true, "en"), null);
  assert.equal(seenLine(snap(12, 4, 1), m, true, "en"), "3 seen · not full range yet");
});

test("furthest line: share of the target in steps of 5 %, only for movements short of the range", () => {
  assert.equal(furthestLine([{ full: false, progress: 0.62 }, { full: false, progress: 0.78 }, { full: true, progress: 1.1 }], "en"), "Your furthest movement reached about 80 % of your target range");
  assert.equal(furthestLine([{ full: false, progress: 0.78 }], "hi"), "आपकी सबसे लंबी हरकत आपकी लक्ष्य सीमा के लगभग 80 % तक पहुँची");
  assert.equal(furthestLine([{ full: true, progress: 1.2 }], "en"), null);
  assert.equal(furthestLine([{ full: false, progress: 1.05 }], "en"), null);
  assert.equal(furthestLine([{ full: false, progress: 0.99 }], "en"), "Your furthest movement reached about 95 % of your target range");
  assert.equal(furthestLine([], "en"), null);
});
