import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { visitsAnswer } from "./voice-visits.ts";

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");

test("asked aloud for a visit: the calendar on the centre journey, never a clinic visit for anyone else", () => {
  assert.deepEqual(visitsAnswer({ way: "centre" }, false, "en"), { to: "/visit" });
  // Something booked: their list opens, and a clinic visit is still not offered.
  const has = visitsAnswer({ way: "app" }, true, "en");
  assert.equal(has.to, "/visits");
  assert.match(has.note!, /Never offer or book a visit to a clinic/);
  // Nothing booked: no empty page, only words the project head has approved.
  for (const lang of ["en", "hi"] as const) assert.equal(visitsAnswer({ way: "app" }, false, lang).to, null);
  assert.match(visitsAnswer({ way: "app" }, false, "en").note!, /"You can do your whole therapy at home, with Kynex\. Would you like to book a session with your physio\?"/);
  assert.match(visitsAnswer({ way: "app" }, false, "hi").note!, /"आप पूरी therapy घर पर कर सकते हैं, Kynex के साथ। क्या आप अपने फ़िज़ियो के साथ सेशन बुक करना चाहेंगे\?"/);
  assert.ok(read("pages/PatientHome.tsx").includes("Would you like to book a session with your physio?") && read("pages/PatientHome.tsx").includes("क्या आप अपने फ़िज़ियो के साथ सेशन बुक करना चाहेंगे?"));
  // Journey not known: a call is offered, and nothing is said about how they are treated.
  for (const j of [null, { way: null }]) assert.doesNotMatch(visitsAnswer(j, false, "en").note!, /whole therapy/);
});

test("every clinic-visit button waits for the centre journey", () => {
  const page = read("pages/patient/PatientVisits.tsx");
  assert.match(page, /\{centre && <Button onClick=\{\(\) => \(atClinic \? setMode\("book"\) : navigate\(CENTRE_VISIT\)\)\}>\{en \? "Book a visit"/);
  assert.match(page, /<WaitlistForm me=\{me\} callsOnly=\{!centre\}/);
  assert.match(page, /callsOnly=\{mode === "call"\}/);
  // A clinic booking they already have can still be moved.
  assert.match(read("components/Booking.tsx"), /filter\(\(t\) => moving \|\| !callsOnly \|\| t\.mode !== "clinic"\)/);
  const kynex = read("components/next/KynexAI.tsx");
  assert.match(kynex, /journey\?\.way === "centre" \|\| !VISIT_SAY\.includes\(s\)/);
  assert.match(kynex, /journey\?\.way === "centre" \? \[\{ label: en \? "Book a visit"/);
  assert.match(read("pages/PatientHome.tsx"), /journey\?\.way === "centre" \? \[\{ icon: "cal", t: en \? "Visit the clinic"/);
});
