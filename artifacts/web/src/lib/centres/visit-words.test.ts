import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { visitPath, type Centre, type Journey } from "./api.ts";
import { bookButton, longDay, moveButton, nowLine, partOf, partTime, pill, say, V, whyNot } from "./visit-words.ts";

const powai: Centre = { id: "powai", name: "Powai", nameHi: "पवई", city: "Mumbai", region: "mumbai", address: "", pin: "400076", mapsUrl: "" };
const MON = "2026-12-28";

test("the words of the approved drawing, in English and Hinglish", () => {
  assert.equal(bookButton(MON, 630, "en"), "Book Monday, 10:30 am");
  assert.equal(bookButton(MON, 630, "hi"), "सोमवार 10:30 बजे book करें");
  assert.equal(moveButton("2026-12-30", 1020, "en"), "Move to Wed, 5:00 pm");
  assert.equal(nowLine(MON, 630, "en"), "Your visit now: Mon 28 Dec, 10:30 am");
  assert.equal(nowLine(MON, 630, "hi"), "अभी की visit: सोमवार, 28 दिसंबर, 10:30 बजे");
  assert.equal(longDay(MON, "hi"), "सोमवार, 28 दिसंबर");
  assert.equal(partTime(630, "hi"), "सुबह 10:30 बजे");
  assert.deepEqual([pill(720, "en"), pill(810, "en"), pill(1170, "hi")], ["12:00 pm", "1:30 pm", "7:30"]);
  assert.deepEqual([540, 690, 720, 930, 960, 1170].map(partOf), [0, 0, 1, 1, 2, 2]);
  assert.equal(whyNot("taken", 630, "en"), "10:30 am has just been taken. Please choose another time.");
  for (const [k, w] of Object.entries(V)) assert.ok(w.en && w.hi, k);
});

test("what Kynex says", () => {
  assert.equal(say.confirm(powai, MON, 630, "en"), "Monday, 10:30 in the morning, at Powai. Shall I book it?");
  assert.equal(say.confirm(powai, MON, 630, "hi"), "सोमवार सुबह 10:30 बजे, पवई में। Book कर दूँ?");
  assert.equal(say.booked(powai, MON, 630, "en", true), "Your visit is booked. Monday 28 December, 10:30 in the morning, at Powai. Say continue when you are ready.");
  // The 12 questions are not mentioned until the screen has moved on to them (phone test, 27 Dec 2026).
  for (const lang of ["en", "hi"] as const) for (const signup of [true, false]) assert.doesNotMatch(say.booked(powai, MON, 630, lang, signup), /12 (short|छोटे)|question|सवाल/);
  assert.equal(say.taken(630, true, 660, "en"), "Sorry, 10:30 has just been taken. 11 o'clock is free. Would you like that?");
  assert.equal(say.taken(630, true, 660, "hi"), "Sorry, 10:30 बजे वाला time अभी-अभी किसी ने ले लिया। 11 बजे ख़ाली है। वो चलेगा?");
});

test("the centre calendar is only for people on the centre journey, and the reminders open it", () => {
  const j = (way: Journey["way"]): Journey => ({ way, chosen: true, nearCentre: null, centre: null, visit: null });
  assert.deepEqual([visitPath(j("centre")), visitPath(j("app")), visitPath(j(null)), visitPath(undefined)], ["/visit", "/visits", "/visits", "/visits"]);
  const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
  assert.match(read("../../App.tsx"), /<Route path="\/visit">/);
  assert.match(read("../../../../api-server/src/notify/offers.ts"), /BOOK_A_VISIT = "\/visit"/);
});
