import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { allAnswered, measuredNumber, measureText, savedMeasure, UNKNOWN } from "./body-measures.ts";

// Owner, 29 Dec 2026: a ruler's starting point is never saved as a patient's height or weight.

test("a screen starts only from what was saved: never from a ruler's starting point", () => {
  assert.equal(savedMeasure(undefined), null, "skipped: not answered");
  assert.equal(savedMeasure(null), null);
  assert.equal(savedMeasure(172), 172, "an existing record is kept as it is");
  assert.equal(savedMeasure(UNKNOWN), UNKNOWN);
  assert.equal(savedMeasure("172"), null, "a stray text value is not a measurement");
  assert.equal(savedMeasure(Number.NaN), null);
});

test("the screen goes on only when every measurement is set or answered \"I don't know\"", () => {
  assert.equal(allAnswered([null, null]), false);
  assert.equal(allAnswered([170, null]), false);
  assert.equal(allAnswered([170, UNKNOWN]), true);
  assert.equal(allAnswered([UNKNOWN, UNKNOWN]), true);
});

test("an unknown or missing measurement is never a number, and reads plainly", () => {
  assert.equal(measuredNumber(UNKNOWN), undefined);
  assert.equal(measuredNumber(undefined), undefined);
  assert.equal(measuredNumber(65), 65);
  assert.equal(measureText(165, "cm", true), "165 cm");
  assert.equal(measureText(UNKNOWN, "cm", true), "Not known");
  assert.equal(measureText(undefined, "kg", true), "Not answered");
  assert.equal(measureText(UNKNOWN, "kg", false), "पता नहीं");
});

test("no sign-up screen saves a ruler's starting point, asks age on a ruler, or lets Next past an untouched ruler", () => {
  const src = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
  const classic = src("../pages/patient/QuestionnaireClassic.tsx");
  const body = classic.slice(classic.indexOf("export function BodyPage("), classic.indexOf("export function InfoPage("));
  assert.ok(body.includes("savedMeasure(answers[q.questionId])"), "the body screen starts from saved answers only");
  assert.ok(!/START\[kind\]\.at\]/.test(body) && !/:\s*START\[kind\]\.at\b/.test(body), "no starting point used as a value");
  assert.ok(body.includes("disabled={saving || !ready}"), "Next waits for every measurement");
  assert.ok(body.includes('SCALES[q.answerType] !== "age"'), "no age ruler: age is the date of birth");
  const parts = src("../components/signup/parts.tsx");
  const scale = parts.slice(parts.indexOf("function Scale("), parts.indexOf("export function VoiceLine("));
  assert.ok(scale.includes("savedMeasure(saved)") && scale.includes("value === null"), "the conversation ruler starts unanswered and Done waits");
  const twelve = src("../pages/patient/QuestionnaireTwelve.tsx");
  assert.ok(!twelve.includes('"Number: age", "How old are you?"'), "the 12-question sign-up has no age ruler");
  assert.ok(!/saveAbout\(\{[^}]*\bage\b/.test(twelve), "the 12-question sign-up never sends an age");
  const ruler = src("../components/next/MeasureRuler.tsx");
  assert.ok(ruler.includes("onChange(UNKNOWN)"), "\"I don't know\" is offered on every ruler");
  assert.ok(ruler.includes("value ?? start"), "the starting point only positions the ruler; it is not the value");
});
