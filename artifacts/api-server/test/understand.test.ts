import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, test } from "node:test";
import { checkSheet } from "../src/questions/sheet.ts";
import { applyUnderstanding, askable, crossCheck, isSafety, understandByRules } from "../src/questionnaire/understand.ts";

/**
 * The sign-up conversation (approved 23 Dec 2026): one answer fills many things, and none of them is asked again.
 * These use the project head's own example, word for word.
 */
describe("understanding a patient's own words", async () => {
  const sheet = checkSheet(await readFile(new URL("../seed/questions.csv", import.meta.url), "utf8"));
  assert.ok(sheet.ok, "the bundled sheet has no errors");
  const all = sheet.questions;
  const nobody = { dateOfBirth: null, gender: null };
  const now = new Date("2026-12-23");
  const run = (text: string, answers: Record<string, unknown> = {}, focus?: string, lang: "en" | "hi" = "en") => {
    const can = askable(all, nobody, answers, now);
    const u = understandByRules(text, lang, can, answers, focus);
    const applied = applyUnderstanding(u, all, nobody, answers, now);
    return { u, applied, answers: Object.fromEntries(applied.answers.map((a) => [a.question.questionId, a.value])), extras: Object.fromEntries(applied.extras.map((x) => [x.key, x.text])) };
  };

  const SAID =
    "It started like 6 years back. I was lifting some weights, and I cranked my low back. After that I've gone for multiple therapies, multiple kinds of treatments, DSAs and everything, but nothing's really worked. I do try to exercise, but it just starts to pain a lot more.";

  test("the head's example fills where, since when, how it started, what was tried, what helped and exercise, in one go", () => {
    const r = run(SAID);
    assert.deepEqual(r.answers["2.1"], ["Lower back"]);
    assert.equal(r.answers["2.3"], "More than a year");
    assert.equal(r.answers["2.4"], "Suddenly, after lifting or bending");
    assert.deepEqual(r.answers["6.5"], ["Other treatments"]);
    assert.equal(r.extras["x.helped"], "nothing");
    assert.equal(r.extras["x.exercise"], "worse");
    assert.equal(r.extras["x.test"], "DSA");
    const said = Object.fromEntries(r.applied.answers.map((a) => [a.question.questionId, a.found]));
    assert.equal(said["2.3"]!.text, "6 years", "it reads the patient's way");
    assert.equal(said["2.4"]!.text, "after lifting weights");
    assert.match(said["2.1"]!.words, /cranked my low back/, "and keeps the words it came from");
    assert.match(r.u.ack, /6 years is a long time, and I'm sorry nothing has helped yet/);
  });

  test("a word Kynex does not know is asked about, not assumed", () => {
    const r = run(SAID);
    assert.deepEqual(r.applied.unsure, [{ words: "DSAs", text: "DSA", about: "x.test" }]);
  });

  test("the same, typed roughly, lands in the same places", () => {
    const r = run("6 yrs back, lifting weights, hurt my low back. tried many therapies and treatments, DSA too, nothing worked. exercise makes it pain more");
    assert.deepEqual(r.answers["2.1"], ["Lower back"]);
    assert.equal(r.answers["2.3"], "More than a year");
    assert.equal(r.answers["2.4"], "Suddenly, after lifting or bending");
    assert.deepEqual(r.answers["6.5"], ["Other treatments"]);
    assert.equal(r.extras["x.helped"], "nothing");
    assert.equal(r.extras["x.exercise"], "worse");
    assert.equal(r.extras["x.test"], "DSA");
  });

  test("\"6 years back\" is not taken as a body area, and a bare \"back\" is left for Kynex to ask", () => {
    assert.equal(run("It started 6 years back").answers["2.1"], undefined);
    assert.equal(run("my back hurts").answers["2.1"], undefined);
  });

  test("safety questions are never filled from conversation", () => {
    const safety = all.filter((q) => q.active && isSafety(q)).map((q) => q.questionId);
    assert.ok(safety.includes("2.8"), "the tingling and numbness question is a safety question");
    const r = run("I have numbness in both legs and around my private parts, and tingling in my leg", {}, "2.8");
    for (const id of safety) assert.equal(r.answers[id], undefined, `${id} is asked directly, never guessed`);
    assert.ok(!askable(all, nobody, {}, now).some((q) => isSafety(q)));
  });

  test("a short reply answers the question Kynex has just asked", () => {
    assert.equal(run("six", {}, "2.5").answers["2.5"], 6);
    assert.equal(run("around 8 out of 10 at its worst").answers["2.6"], 8);
    const worst = run("around 8 out of 10 at its worst", {}, "2.5");
    assert.equal(worst.answers["2.6"], 8);
    assert.equal(worst.answers["2.5"], undefined, "what was said about the worst is not also taken as the pain right now");
    assert.equal(run("six", {}, "2.3").answers["2.3"], undefined, "a bare number is not a length of time");
    assert.equal(run("3", {}, "7.3").answers["7.3"], "3 days (recommended)");
    assert.equal(run("sometimes", {}, "5.22").answers["5.22"], "Sometimes");
    assert.equal(run("never", {}, "5.12").answers["5.12"], "Never");
    assert.equal(run("at night", {}, "2.11").answers["2.11"], "Night");
    assert.equal(run("it goes down my left leg").answers["2.7"], "Goes down my leg");
    assert.equal(run("it goes down my left leg").extras["x.side"], "left");
    assert.equal(run("left", { "2.7": "Goes down my leg" }, "x.side").extras["x.side"], "left");
  });

  test("\"tap all that apply\" answers add up, and \"none\" stands alone", () => {
    const first = run("it gets worse when I sit for long and when I climb stairs");
    assert.deepEqual(first.answers["2.9"], ["Sitting long", "Stairs"]);
    const more = run("also worse on bending forward", { "2.9": ["Sitting long", "Stairs"] });
    assert.deepEqual(more.answers["2.9"], ["Sitting long", "Stairs", "Bending forward"]);
    assert.deepEqual(run("I have diabetes and high BP").answers["6.4"], ["Diabetes", "High BP"]);
    assert.deepEqual(run("no", { "6.4": ["Diabetes"] }, "6.4").answers["6.4"], ["None of these"]);
  });

  test("a \"no\" before a word turns it round", () => {
    assert.equal(run("I have not had an MRI").answers["6.1"], undefined);
    assert.deepEqual(run("I had an MRI and an x-ray done").answers["6.1"], ["X-ray", "MRI"]);
    assert.equal(run("I don't have diabetes").answers["6.4"], undefined);
  });

  test("age, height and weight, and a goal in their own words", () => {
    const r = run("I'm 52 years old, 160 cm and 70 kg");
    assert.equal(r.answers["1.3"], 52);
    assert.equal(r.answers["5.1"], 160);
    assert.equal(r.answers["5.2"], 70);
    assert.equal(run("52 years old").answers["2.3"], undefined, "an age is not how long it has hurt");
    assert.deepEqual(run("I want to walk to the temple again").answers["7.1"], { choice: "Walk to the temple" });
    assert.deepEqual(run("play the tabla for an hour", {}, "7.1").answers["7.1"], { choice: "Write my own", text: "play the tabla for an hour" });
    assert.equal(run("I can exercise 3 days a week in the morning").answers["7.3"], "3 days (recommended)");
    assert.equal(run("I can exercise 3 days a week in the morning").answers["2.3"], undefined);
  });

  test("a normal day, sleep, lifting, tobacco and alcohol", () => {
    const r = run("I have a desk job so I sit all day. I sleep about 6 hours and the pain wakes me sometimes. I never lift heavy things.");
    assert.equal(r.answers["5.3"], undefined, "no hours were said, so Kynex asks which (live check, 23 Dec 2026)");
    assert.equal(run("I work at a desk and sit most of the day").answers["5.3"], undefined);
    assert.equal(run("I sit at my desk for 10 hours a day").answers["5.3"], "Mostly sitting, over 8 hours");
    assert.equal(run("I sit about 6 hours and walk a bit").answers["5.3"], "Sitting 4 to 8 hours, some walking");
    assert.equal(run("I am on my feet all day in the shop").answers["5.3"], "On my feet a lot");
    assert.equal(r.answers["5.10"], "5 to 7");
    assert.equal(r.answers["4.7"], "Pain wakes me sometimes");
    assert.equal(r.answers["5.22"], "Never");
    assert.equal(r.answers["2.9"], undefined, "sitting at work is not what makes the pain worse");
    const h = run("I don't smoke, and I drink alcohol occasionally");
    assert.equal(h.answers["5.11"], "No");
    assert.equal(h.answers["5.12"], "Sometimes");
    assert.equal(run("I quit smoking two years ago").answers["5.11"], "I quit");
    assert.equal(run("I was lifting a heavy bucket when it started").answers["5.22"], undefined, "how it started is not how often");
  });

  test("a reply that is not an answer is never turned into one (independent check, 23 Dec 2026)", () => {
    assert.equal(run("I am 170 cm tall and weigh 70 kg", {}, "1.3").answers["1.3"], undefined, "a weight is not an age");
    assert.equal(run("I am 170 cm tall and weigh 70 kg", {}, "1.3").answers["5.1"], 170);
    assert.equal(run("it is quite a lot", {}, "2.5").answers["2.5"], undefined);
    assert.equal(run("I do not know", {}, "2.5").answers["2.5"], undefined);
    assert.equal(run("about seven", {}, "2.5").answers["2.5"], 7);
    assert.equal(run("ji nahi", {}, "5.11").answers["5.11"], "No");
    assert.equal(run("yesterday I stopped", {}, "5.11").answers["5.11"], undefined);
    assert.equal(run("I do not know", {}, "5.11").answers["5.11"], undefined, "\"no\" is not inside \"know\" or \"not\"");
    assert.equal(run("pain is bad in the day", {}, "4.7").answers["4.7"], undefined);
    assert.equal(run("I can exercise 3 days a week in the morning", {}, "7.1").answers["7.1"], undefined, "days and time are not the goal");
    assert.deepEqual(run("my knee is fine, it is my lower back that hurts").answers["2.1"], ["Lower back"]);
  });

  test("typed Hindi replies are understood from the choices as the patient sees them", () => {
    const hi = (text: string, focus: string, labels: Record<string, string>) => {
      const can = askable(all, nobody, {}, now);
      return Object.fromEntries(applyUnderstanding(understandByRules(text, "hi", can, {}, focus, labels), all, nobody, {}, now).answers.map((a) => [a.question.questionId, a.value]));
    };
    assert.equal(hi("नहीं", "5.11", { No: "नहीं", Yes: "हाँ", "I quit": "पहले करते थे, अब छोड़ दिया" })["5.11"], "No");
    assert.equal(hi("कभी नहीं", "5.12", { Never: "कभी नहीं", Sometimes: "कभी-कभी", Often: "अक्सर" })["5.12"], "Never");
    assert.equal(hi("कभी-कभी", "5.12", { Never: "कभी नहीं", Sometimes: "कभी-कभी", Often: "अक्सर" })["5.12"], "Sometimes");
    assert.equal(hi("हाँ", "5.11", { No: "नहीं", Yes: "हाँ" })["5.11"], "Yes");
    assert.equal(hi("रात को नींद 6 घंटे", "5.10", {})["5.10"], "5 to 7");
    assert.equal(hi("ज़्यादातर बैठना", "5.3", { "Mostly sitting, over 8 hours": "ज़्यादातर बैठना, 8 घंटे से ज़्यादा", "On my feet a lot": "ज़्यादातर खड़े रहना" })["5.3"], undefined, "two choices share the word, so Kynex asks");
    assert.equal(hi("दोनों मुश्किल हैं", "4.12", { "Both are hard": "दोनों मुश्किल हैं", "Neither is hard": "कोई मुश्किल नहीं" })["4.12"], "Both are hard");
  });


  test("Hinglish words are understood, and read back in Hindi", () => {
    const r = run("meri kamar mein 2 saal se dard hai, baithne se badh jata hai", {}, undefined, "hi");
    assert.deepEqual(r.answers["2.1"], ["Lower back"]);
    assert.equal(r.answers["2.3"], "More than a year");
    assert.deepEqual(r.answers["2.9"], ["Sitting long"]);
    assert.equal(r.applied.answers.find((a) => a.question.questionId === "2.3")!.found.text, "2 साल");
    const d = run("मेरी कमर में 3 महीने से दर्द है", {}, undefined, "hi");
    assert.deepEqual(d.answers["2.1"], ["Lower back"]);
    assert.equal(d.answers["2.3"], "6 weeks to 3 months");
  });

  test("words that say nothing Kynex can file leave everything as it was", () => {
    const r = run("hmm, let me think");
    assert.equal(r.applied.answers.length + r.applied.extras.length, 0);
    assert.match(r.u.ack, /did not catch/);
  });

  test("a denial is never saved as the thing denied (live check, 23 Dec 2026)", () => {
    const SAID4 = "I do not smoke and I do not drink. I do not use a walking stick. I had an X-ray last month, no MRI. No surgery, and nobody has advised surgery. I have high blood pressure. I have tried painkillers and some physiotherapy.";
    const worst = { "2.6": 9 };
    const r = run(SAID4, worst);
    assert.equal(r.answers["6.7"], undefined, "the rules file nothing about surgery from a denial");
    assert.equal(r.answers["5.17"], "No", "and the walking stick is not asked again");
    assert.equal(r.answers["5.11"], "No");
    assert.deepEqual(r.answers["6.1"], ["X-ray"]);
    assert.deepEqual(r.answers["6.4"], ["High BP"]);
    assert.deepEqual(r.answers["6.5"], ["Painkillers", "Physiotherapy"]);
    assert.equal(run("I use a walker at home", worst).answers["5.17"], "A walker");

    // What the AI service proposed in the live call, checked against the rules.
    const can = askable(all, nobody, worst, now);
    const rules = understandByRules(SAID4, "en", can, worst);
    const ai = {
      found: [
        { key: "6.7", value: ["I have had surgery"], text: "", words: "No surgery, and nobody has advised surgery" },
        { key: "6.1", value: ["X-ray", "MRI"], text: "", words: "I had an X-ray last month, no MRI" },
        { key: "5.11", value: "No", text: "", words: "I do not smoke" },
        { key: "6.4", value: ["High BP"], text: "", words: "I have high blood pressure" },
        { key: "x.helped", text: "nothing", words: "nothing has helped" },
      ],
      unsure: [],
      ack: "",
      by: "ai" as const,
    };
    const checked = Object.fromEntries(crossCheck(ai, rules, SAID4).found.map((f) => [f.key, f.value ?? f.text]));
    assert.equal(checked["6.7"], undefined, "\"I have had surgery\" is dropped: Kynex asks");
    assert.deepEqual(checked["6.1"], ["X-ray"], "the denied MRI is taken out, the X-ray stays");
    assert.equal(checked["5.11"], "No", "a choice that itself means no is kept");
    assert.deepEqual(checked["6.4"], ["High BP"], "words with no denial are left alone");
    assert.equal(checked["x.helped"], undefined, "words the patient never said are not trusted");
  });

  test("nothing outside a question's own choices is ever saved", () => {
    const u = { found: [{ key: "2.3", value: "About six years", text: "6 years", words: "" }, { key: "9.9", value: "x", text: "", words: "" }, { key: "x.exercise", text: "terrible", words: "" }, { key: "x.madeup", text: "y", words: "" }], unsure: [], ack: "", by: "ai" as const };
    const applied = applyUnderstanding(u, all, nobody, {}, now);
    assert.equal(applied.answers.length, 0);
    assert.equal(applied.extras.length, 0);
  });
});
