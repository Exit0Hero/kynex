import assert from "node:assert/strict";
import { test } from "node:test";
import { readAsk, readWhen } from "./when.ts";

// Saturday 26 December 2026.
const at = (s: string) => {
  const w = readWhen(s, "2026-12-26", "2027-02-24");
  return `${w.day ?? "-"} ${w.minute === undefined ? "-" : `${Math.floor(w.minute / 60)}:${String(w.minute % 60).padStart(2, "0")}`}`;
};

test("a day and a time, said in many ways", () => {
  const same: [string, string[]][] = [
    ["2026-12-28 10:30", ["Monday 10:30", "Monday at half past ten", "28 December, 10.30 am", "the 28th at ten thirty", "on December 28 10 30", "day after tomorrow at 10:30", "somvar subah saadhe das baje", "सोमवार सुबह साढ़े दस बजे", "सोमवार को 10:30 बजे", "28 तारीख 10:30 बजे", "twenty eighth December at ten thirty in the morning", "परसों सुबह साढ़े दस"]],
    ["2026-12-30 17:00", ["Wednesday 5 pm", "Wednesday evening at five", "बुधवार शाम 5 बजे", "budhvar shaam paanch baje", "30 December 5 o'clock", "बुधवार शाम पाँच बजे book कर दो"]],
    ["- 11:00", ["11", "eleven o'clock", "11 baje", "ग्यारह बजे", "I would like 11 am please"]],
    ["- 14:00", ["2 pm", "two o'clock", "do baje", "दो बजे", "दोपहर 2 बजे"]],
    ["- 13:30", ["half past one", "one thirty", "डेढ़ बजे"]],
    ["2027-01-05 -", ["5 January", "January 5", "5th of January", "on the fifth of January"]],
    ["2026-12-27 -", ["tomorrow", "kal", "कल", "Sunday"]],
    ["2027-01-15 -", ["15 तारीख", "the 15th"]],
    // Saturday on a Saturday is the next one.
    ["2027-01-02 -", ["Saturday", "शनिवार"]],
    ["- -", ["yes", "haan book kar do", "हाँ, book कर दो", "this one is fine", "I do not know", "कोई भी"]],
  ];
  for (const [want, all] of same) for (const s of all) assert.equal(at(s), want, s);
  assert.equal(readWhen("Tuesday evening", "2026-12-26", "2027-02-24").part, 2);
  assert.equal(readWhen("मंगलवार दोपहर में", "2026-12-26", "2027-02-24").part, 1);
  // Beyond the days that can be booked: no day is made up.
  assert.equal(at("28 June"), "- -");
});

test("asking to cancel, change or book is never read out of a no", () => {
  for (const [s, want] of [["please cancel it", "cancel"], ["visit cancel कर दीजिए", "cancel"], ["don't cancel", null], ["cancel नहीं करनी", null], ["change the time", "change"], ["time बदलना है", "change"], ["book it", "book"], ["बुक कर दो", "book"], ["do not book", null], ["आगे", "next"], ["continue", "next"], ["Monday", null]] as const) assert.equal(readAsk(s), want, s);
});
