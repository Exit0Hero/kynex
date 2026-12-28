import assert from "node:assert/strict";
import { test } from "node:test";
import type { FoundNear, NearCentre } from "./api.ts";
import { askVisit, L, listTitle, noneIn, readReply, spokenList } from "./words.ts";

const c = (id: string, name: string, nameHi: string, closest = false): NearCentre => ({ id, name, nameHi, city: "Mumbai", region: "mumbai", address: "", pin: "400076", mapsUrl: "", near: { by: closest ? "pin" : "district" }, closest });
const powai = c("powai", "Powai", "पवई", true);
const bandra = c("bandra", "Bandra", "बांद्रा");
const near = (centres: NearCentre[]): FoundNear => ({ found: "near", place: { label: "Powai, 400076", pin: "400076", cityOnly: false, sure: true }, region: { id: "mumbai", name: "Mumbai", nameHi: "मुंबई" }, centres });

test("a reply is an answer only when it clearly is one; anything else is a place to look for", () => {
  const all = [powai, bandra];
  const is = (w: string) => readReply(w, all).is;
  for (const w of ["only the app", "I will use only the app", "सिर्फ़ app से करना है", "continue with the app"]) assert.equal(is(w), "app", w);
  for (const w of ["no", "no thank you", "nahi", "नहीं"]) assert.equal(is(w), "no", w);
  for (const w of ["yes", "haan", "हाँ जी", "yes please"]) assert.equal(is(w), "yes", w);
  // Everyday agreement (phone test, 27 Dec 2026). A no anywhere is never a yes.
  for (const w of ["Okay", "Fine", "Sure", "That works", "Yeah, that works", "ठीक है"]) assert.equal(is(w), "yes", w);
  for (const w of ["No, that's fine", "Not okay", "maybe"]) assert.notEqual(is(w), "yes", w);
  for (const w of ["No visit", "No, I don't want to visit"]) assert.notEqual(is(w), "visit", w);
  assert.equal(is("I live near Good Shepherd Church in Dadar"), "place");
  for (const w of ["No, I'd like to visit that one itself", "नहीं, मुझे वहीं आना है"]) assert.equal(is(w), "visit", w);
  for (const w of ["I would like to visit", "मुझे आना है"]) assert.equal(is(w), "visit", w);
  for (const w of ["Chembur", "I stay in Dadar", "400071", "I'm not sure"]) assert.equal(is(w), "place", w);
  const b = readReply("Bandra is better for me", all);
  assert.ok(b.is === "centre" && b.centre.id === "bandra");
  assert.ok(readReply("पवई वाला", all).is === "centre");
  assert.doesNotMatch(askVisit(powai, "en"), / or /);
  // Turning something down is never taken as choosing it.
  assert.notEqual(is("I don't want only the app"), "app");
  assert.notEqual(is("not Powai"), "centre");
});

test("closest is said only when it is known, and nothing speaks of work or college", () => {
  assert.equal(listTitle(near([powai, bandra]), true, "en"), "Closest to you");
  assert.equal(listTitle(near([bandra]), true, "en"), "Our centre in Mumbai");
  assert.equal(listTitle(near([bandra, { ...powai, closest: false }]), true, "en"), "Centres in and around Mumbai");
  assert.match(spokenList(near([powai, bandra]), "en"), /Powai centre is the nearest one\. Is there any other location/);
  assert.doesNotMatch(spokenList(near([bandra, { ...powai, closest: false }]), "en"), /nearest|closest/);
  assert.equal(noneIn({ label: "Nagpur, 440001", pin: "440001", cityOnly: false, sure: true }, "en"), "We do not have a centre in Nagpur yet.");
  assert.doesNotMatch(JSON.stringify(L), /\bwork\b|office|college|दफ़्तर|\d{5} ?\d{5}/i);
  for (const [k, w] of Object.entries(L)) assert.ok(w.en && w.hi, k);
});
