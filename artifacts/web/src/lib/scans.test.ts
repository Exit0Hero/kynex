import assert from "node:assert/strict";
import { test } from "node:test";
import { offerText, reportName, reportNote, type Report } from "./scans.ts";

test("the offer names what the patient said they had, in both languages", () => {
  assert.equal(offerText(["xray", "mri"], "en"), "Would you like to add your X\u2011ray and MRI reports?");
  assert.equal(offerText(["blood"], "en"), "Would you like to add your blood test report?");
  assert.equal(offerText(["xray", "mri", "ct"], "en"), "Would you like to add your X\u2011ray, MRI and CT reports?");
  assert.equal(offerText(["mri"], "hi"), "क्या आप अपनी MRI रिपोर्ट जोड़ना चाहेंगे?");
  assert.equal(reportName("other", "en"), "report");
});

test("a report's line says how much is in it and when it was added", () => {
  const now = new Date("2026-12-24T12:00:00+05:30");
  const r = (pdfs: boolean[], addedAt: string): Report => ({ id: "a", type: "mri", addedAt, files: pdfs.map((pdf, i) => ({ n: i + 1, pdf })) });
  assert.equal(reportNote(r([false], now.toISOString()), "en", now), "1 picture · added today");
  assert.equal(reportNote(r([false, false], now.toISOString()), "en", now), "2 pages · added today");
  assert.equal(reportNote(r([true], now.toISOString()), "en", now), "PDF · added today");
  assert.equal(reportNote(r([true, false], "2026-12-03T12:00:00+05:30"), "en", now), "2 files · added on 3 Dec");
});
