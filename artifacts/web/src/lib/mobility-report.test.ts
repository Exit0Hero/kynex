import assert from "node:assert/strict";
import { test } from "node:test";
import type { MobilityResult, MobilityTest } from "@kynex/api-client-react";
import { changeText, mobilityPdfLines, mobilityReport } from "./mobility-report.ts";
import { buildPdf } from "./session-pdf.ts";

const dayOf = (d: Date) => d.toISOString().slice(0, 10);
const r = (joint: MobilityResult["joint"], side: MobilityResult["side"], best: number | null): MobilityResult => ({ joint, side, best, tries: best === null ? [] : [best], missed: 0 });
const t = (createdAt: string, results: MobilityResult[], o: Partial<MobilityTest> = {}): MobilityTest => ({ id: createdAt, createdAt: `${createdAt}:00.000Z`, protocol: 1, status: "done", stoppedDuring: null, painAfter: "same", results, ...o });
const row = (tests: MobilityTest[], joint: string, side: string | null) => mobilityReport(tests, dayOf)!.rows.find((x) => x.joint === joint && x.side === side)!;

test("the first test is the baseline: no change shown, unseen joints have no number", () => {
  const rep = mobilityReport([t("2026-12-31T09:00", [r("ankle", "right", null), r("neck", "left", 38)])], dayOf)!;
  assert.equal(rep.baselineDay, null);
  assert.deepEqual(rep.rows, [
    { joint: "neck", side: "left", value: 38, change: { kind: "none" } },
    { joint: "ankle", side: "right", value: null, change: { kind: "none" } },
  ]);
});
test("a later test: real change, about the same, and first result", () => {
  const tests = [t("2027-01-28T09:00", [r("shoulder", "left", 170), r("neck", "left", 40), r("ankle", "right", 29)]), t("2026-12-31T09:00", [r("shoulder", "left", 142), r("neck", "left", 38), r("ankle", "right", null)])];
  assert.deepEqual(row(tests, "shoulder", "left").change, { kind: "changed", deg: 28 });
  assert.deepEqual(row(tests, "neck", "left").change, { kind: "same" });
  assert.deepEqual(row(tests, "ankle", "right").change, { kind: "first" });
  assert.equal(changeText({ kind: "changed", deg: -28 }, true), "−28°");
});
test("trying one joint again the same day fills the gap and keeps the rest", () => {
  const tests = [t("2026-12-31T09:20", [r("ankle", "right", 29)]), t("2026-12-31T09:00", [r("neck", "left", 38), r("ankle", "right", null)])];
  assert.equal(row(tests, "ankle", "right").value, 29);
  assert.equal(row(tests, "neck", "left").value, 38);
  assert.equal(mobilityReport(tests, dayOf)!.baselineDay, null);
});
test("stopped tests and tests measured another way are never the baseline", () => {
  const now = t("2027-01-28T09:00", [r("neck", "left", 40)]);
  assert.equal(mobilityReport([t("2026-12-31T09:00", [r("neck", "left", 10)], { status: "stopped", stoppedDuring: "shoulder" })], dayOf), null);
  assert.equal(mobilityReport([now, t("2026-12-31T09:00", [r("neck", "left", 10)], { status: "stopped", stoppedDuring: "shoulder" })], dayOf)!.baselineDay, null);
  assert.equal(mobilityReport([now, t("2026-12-31T09:00", [r("neck", "left", 10)], { protocol: 2 })], dayOf)!.baselineDay, null);
});
test("the PDF carries every row and the estimate note", () => {
  const lines = mobilityPdfLines(mobilityReport([t("2026-12-31T09:00", [r("hip", null, 86), r("ankle", "right", null)])], dayOf)!);
  assert.ok(lines.some((l) => l.text === "86 deg") && lines.some((l) => l.text.startsWith("Right: Not clearly seen")) && lines.at(-1)!.text.includes("not a clinical"));
  assert.ok(new TextDecoder().decode(buildPdf(lines, "Private mobility report")).startsWith("%PDF-1.4"));
});
