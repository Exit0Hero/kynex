import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Q12, State12 } from "./api.ts";
import { CLASH, clashAsk, closerAloud, closerAsk, GENDER, HI, howLongOf, labelsOf, LEG_FAR, LEG_WHICH, legAloud, legLine, legWhole, LEVELS, moreAsk, opt, ownKept, partAsk, pendingIn, pictureOf, promptOf, safetyParts, sayHint, spokenFor, SPOTS, spreadShort, spreadText, summaryOf, TOLD, toldAsk, toldFor } from "./words.ts";

/**
 * The wording of the 12 sign-up questions. The choices themselves live on the server (questionnaire/twelve.ts); the
 * lists below are the same ones, so a choice added there without its Hinglish wording fails here.
 */
const PLACES = ["Neck", "Upper back", "Lower back", "Hip", "Shoulder", "Knee", "Elbow", "Wrist", "Ankle"];
const CHOICES = [
  ...PLACES,
  ...Object.values(SPOTS).flat(),
  ...LEVELS,
  "Weight loss, or loss of appetite", "Fever, chills or night sweats", "Night pain that no position eases", "A recent bad fall, accident or injury", "A change in bladder or bowel control",
  "Numbness around the private parts, buttocks or inner thighs", "Weakness in arms or legs that is getting worse", "Loss of balance", "Feeling dizzy or unsteady",
  "Arm pain, numbness or tingling", "Headaches", "Clumsy or weak hands", "Both hands affected", "Pain with deep breathing", "A curve in the spine", "Numbness around the ribs", "Chest wall pain", "Band-like tightness",
  "Leg pain", "Leg numbness or tingling", "Leg weakness", "Difficulty walking distances", "Yes", "No",
  "Less than 2 weeks", "2 to 6 weeks", "6 weeks to 3 months", "3 to 12 months", "More than a year",
  "Sitting", "Bending", "Standing", "Walking", "Lying down", "Carrying weight",
  "Looking up", "Looking down", "Turning my head", "Staying in one position for long", "Lying down or sleeping", "Sitting for long", "Bending forward", "Twisting", "Deep breathing",
  "Lifting", "A fall or an accident", "Got better", "Stayed the same", "Got worse", "Comes and goes", "Always there",
  "Heart medicines", "Painkillers", "Antidepressants", "Other medicines", "I am not on any medicine", "Spine surgery", "Other surgery", "No surgery",
  "Severe osteoporosis", "Stroke", "Diabetes", "Cancer", "Thyroid", "None of these",
];
const q = (id: string, kind: Q12["kind"], options: string[], none: string | null = null, safety = false): Q12 => ({ id: id as Q12["id"], n: Number(id.slice(1)), prompt: "", kind, options, groups: [], none, other: ["s5", "s6", "s7"].includes(id), safety });
const about = { gender: "female" as const, age: 52, ageKnown: false, heightCm: 160, weightKg: 70, ranges: { age: { min: 18, max: 100 }, heightCm: { min: 120, max: 220 }, weightKg: { min: 30, max: 200 } } };
const state = (answers: State12["answers"]): State12 => ({
  version: 1,
  questions: [q("s1", "places", PLACES), q("s2", "many", ["Loss of balance", "None of these"], "None of these", true), q("s3", "one", ["Yes", "No"], null, true), q("s5", "many", ["Sitting", "None of these"], "None of these"), q("s7", "many", ["Lifting", "None of these"], "None of these"), q("s10", "many", ["Painkillers", "I am not on any medicine"], "I am not on any medicine"), q("s12", "many", ["Thyroid", "None of these"], "None of these")],
  notAsked: [],
  answers,
  next: null,
  about,
  aboutDone: true,
  placeDone: true,
  howLong: null,
  spread: null,
  leg: null,
  legAsk: false,
  told: [],
  clash: null,
  stop: null,
  done: false,
});

describe("the 12 questions in English and everyday Hinglish", () => {
  test("every choice has its Hinglish wording, in Hindi letters", () => {
    for (const c of CHOICES) {
      assert.ok(HI[c], `no Hinglish for "${c}"`);
      assert.match(HI[c]!, /[\u0900-\u097F]/, c);
      assert.equal(opt(c, "hi"), HI[c]);
    }
    assert.deepEqual(Object.keys(HI).filter((k) => !CHOICES.includes(k)), [], "no wording is left over for a choice that has gone");
  });

  test("the level wordings are the ones the server reads when they are said aloud", () => {
    // questionnaire/understand12.ts reads these words: if the Hinglish changes here, it must change there too.
    assert.match(HI["I am in bed and can't move"]!, /बिस्तर/);
    assert.match(HI["I can't do my regular activities"]!, /रोज़ के काम नहीं/);
    assert.match(HI["Some things are hard to do"]!, /कुछ काम मुश्किल/);
    assert.match(HI["Low: some discomfort"]!, /हल्का/);
  });

  test("every question has its wording in both languages, and question 3 reads as a yes or no for joints", () => {
    for (let n = 1; n <= 12; n++) for (const lang of ["en", "hi"] as const) assert.ok(promptOf(q(`s${n}`, "one", []), lang).length > 8, `s${n} ${lang}`);
    assert.match(promptOf(q("s3", "one", ["Yes", "No"]), "en"), /^Have you felt heaviness, pain, tingling, numbness or weakness in your arms or legs\?$/);
    assert.equal(promptOf(q("s3", "many", ["Leg pain"]), "en"), "Do you have any of these?");
    assert.equal(opt("Severe osteoporosis", "en"), "Severe osteoporosis (weak bones)");
    assert.equal(labelsOf(["Yes"], "en"), undefined);
    assert.deepEqual(labelsOf(["Yes"], "hi"), { Yes: "हाँ" });
  });

  test("question 1 is asked aloud in steps: the place, then the exact spot for the neck and back, then how bad", () => {
    const s1 = q("s1", "places", PLACES);
    assert.equal(spokenFor(s1, {}, "en"), "Where does it hurt?");
    assert.deepEqual(pendingIn([{ place: "Lower back" }]), { place: "Lower back", part: "spot" });
    assert.deepEqual(pendingIn([{ place: "Knee" }]), { place: "Knee", part: "level" });
    assert.equal(pendingIn([{ place: "Knee", level: LEVELS[0] }, { place: "Neck", spot: "One side", level: LEVELS[1] }]), null);
    assert.match(spokenFor(s1, { s1: [{ place: "Lower back" }] }, "en"), /^Where exactly is it in your lower back\? You can say: .*Spreads below the knee\.$/);
    assert.match(spokenFor(s1, { s1: [{ place: "Lower back", spot: "One side" }] }, "en"), /^How bad is it in your lower back\? You can say: some discomfort; some things are hard to do; I can't do my regular activities; or I am in bed and can't move\.$/);
    assert.match(spokenFor(s1, { s1: [{ place: "Knee" }] }, "hi"), /^घुटने में दर्द कितना है\?/);
    for (const [place, said] of [["Hip", "कूल्हे"], ["Shoulder", "कंधे"], ["Ankle", "टखने"], ["Elbow", "कोहनी"], ["Neck", "गर्दन"]] as const) assert.ok(spokenFor(s1, { s1: [{ place, ...(place === "Neck" ? { spot: "One side" } : {}) }] }, "hi").startsWith(`${said} में दर्द कितना`), place);
    // The answers are on the screen while talking, so the listening box only says how to answer.
    assert.equal(sayHint(q("s9", "one", ["Comes and goes", "Always there"]), {}, "en"), "Say one, or tap it.");
    assert.equal(sayHint(q("s12", "many", ["Thyroid", "None of these"], "None of these"), {}, "en"), "Say all that apply, or tap them.");
    assert.match(sayHint(s1, {}, "en"), /^Take your time/);
    // The places are complete (touched on the body while talking): where it hurts is never asked a second time.
    const whole = { s1: [{ place: "Lower back", spot: "One side", level: "Some things are hard to do" }] };
    assert.match(spokenFor(s1, whole, "en"), /^Does it hurt anywhere else\?/);
    assert.match(sayHint(s1, whole, "en"), /^Does it hurt anywhere else\?/);
  });

  /** The summary as plain text, one line each. */
  const read = (x: State12, lang: "en" | "hi") => summaryOf(x, lang).flatMap((g) => g.lines.map((l) => `${g.title} | ${l.label} | ${l.yes === undefined ? l.answer : l.yes ? "YES" : "NO"}`));

  test("the summary and the first picture only repeat what the patient said, one line for each answer", () => {
    const s = state({ s1: [{ place: "Lower back", spot: "One side", level: "Some things are hard to do" }], s2: ["None of these"], s3: "No", s4: "More than a year", s5: ["Sitting"], s7: ["Lifting"], s8: "Got worse", s9: "Always there", s10: ["I am not on any medicine"], s11: "No surgery", s12: ["Thyroid"] });
    s.questions.push(q("s4", "one", []), q("s8", "one", []), q("s9", "one", []), q("s11", "one", []));
    for (const lang of ["en", "hi"] as const) {
      const text = read(s, lang).join("\n");
      assert.doesNotMatch(text, /undefined|NaN|null|\[object/, lang);
      // No algorithm: no condition, no percentage, no grading of the pain.
      assert.doesNotMatch(text, /disc|sciatica|slip|spondyl|%|severe pain|moderate|mild|likely|probably|weeks of|recover/i, lang);
    }
    assert.deepEqual(read(s, "en"), [
      "Where it hurts | Place | Lower back, on one side",
      "Where it hurts | How bad | Some things are hard to do",
      "The pain | How long | More than a year",
      "The pain | How it began | Lifting",
      "The pain | Since then | Got worse",
      "The pain | Through the day | Always there",
      "The pain | Makes it worse | Sitting",
      "Safety check | Loss of balance | NO",
      "Safety check | Heaviness, pain, tingling, numbness or weakness in the arms or legs | NO",
      "Your health | Medicines | None",
      "Your health | Surgery in the last year | None",
      "Your health | Told by a doctor | Thyroid",
      "About you | Gender, age, height, weight | Female, 52, 160 cm, 70 kg",
    ]);
    // Each line opens its own question, and a safety line the part of the question it is in.
    assert.deepEqual(summaryOf(s, "en").flatMap((g) => g.lines.map((l) => l.open)), ["s1", "s1", "s4", "s7", "s8", "s9", "s5", "s2", "s3", "s10", "s11", "s12", "about"]);
    assert.equal(summaryOf(s, "en")[2]!.lines[0]!.line, "Loss of balance");
    assert.deepEqual(pictureOf(s, "en"), { where: "Your lower back", howLong: "More than a year", worse: "Sitting" });
    assert.equal(pictureOf(state({ s1: [{ place: "Knee" }, { place: "Neck" }], s5: ["None of these"] }), "en").worse, "");
    assert.equal(Object.keys(GENDER).length, 4);
  });

  test("while the safety check is switched off the summary says Not asked, never none, and nothing opens from it", () => {
    const s = state({ s1: [{ place: "Knee", level: "Some things are hard to do" }], s10: ["I am not on any medicine"] });
    const safety = s.questions.filter((x) => x.safety);
    const off = { ...s, questions: s.questions.filter((x) => !x.safety), notAsked: safety.map((x) => ({ ...x, answered: false })) };
    const group = (x: State12, lang: "en" | "hi") => read(x, lang).filter((l) => /^(Safety check|सुरक्षा जाँच) /.test(l));
    assert.deepEqual(group(off, "en"), ["Safety check | Warning signs | Not asked"]);
    assert.deepEqual(group(off, "hi"), ["सुरक्षा जाँच | ख़तरे के लक्षण | नहीं पूछा गया"]);
    assert.deepEqual(summaryOf(off, "en").find((g) => g.title === "Safety check")!.lines.map((l) => l.open), [null]);
    // Answered while it was still asked: shown as it was given, and only the rest is "Not asked".
    const before = { ...off, answers: { ...off.answers, s2: ["Loss of balance"] }, notAsked: safety.map((x) => ({ ...x, answered: x.id === "s2" })) };
    assert.deepEqual(group(before, "en"), ["Safety check | Loss of balance | YES", "Safety check | Other warning signs | Not asked"]);
    assert.deepEqual(summaryOf(before, "en").find((g) => g.title === "Safety check")!.lines.map((l) => l.open), [null, null]);
  });

  test("the patient's own words are shown as they said them, never as an object", () => {
    const own = state({ s1: [{ place: "Knee", level: "Some things are hard to do" }], s2: ["None of these"], s3: "No", s4: "More than a year", s5: ["Sitting", { other: "Climbing stairs" }], s6: [{ other: "Warm bath" }], s7: ["Lifting", { other: "Moving house" }] });
    for (const lang of ["en", "hi"] as const) {
      const text = read(own, lang).join(" ");
      assert.doesNotMatch(text, /\[object/i, lang);
      assert.match(text, /limbing stairs/);
      assert.match(text, /arm bath/);
      assert.match(text, /oving house/);
    }
    assert.match(pictureOf(own, "en").worse, /^Sitting.*climbing stairs$/);
  });

  test("the summary says what was said: how long, the leg, every safety line, and what \"none\" was about", () => {
    const base = state({ s1: [{ place: "Lower back", spot: "One side", level: "Some things are hard to do" }], s2: ["Loss of balance"], s3: "Yes", s4: "More than a year", s5: ["None of these"], s6: ["None of these"], s12: ["None of these"] });
    const nine = ["Fever, chills or night sweats", "Loss of balance", "Feeling dizzy or unsteady"];
    const s: State12 = {
      ...base,
      questions: base.questions.map((x) => (x.id === "s2" ? { ...x, options: [...nine, "None of these"] } : x.id === "s12" ? { ...x, options: ["Severe osteoporosis", "Stroke", "Thyroid", "None of these"] } : x.id === "s5" ? { ...x, options: ["Sitting", "Standing", "None of these"] } : x)).concat({ ...base.questions.find((x) => x.id === "s5")!, id: "s6", options: ["Walking", "Lying down", "None of these"] }),
      howLong: "more than 6 years",
      spread: { limb: "leg", side: "left", whole: true, end: true, feels: ["numb"] },
      leg: { which: "left", far: "foot", done: true },
    };
    const en = read(s, "en");
    for (const line of [
      "The pain | How long | More than 6 years",
      "Where it hurts | Down the leg | Left leg, numbness, to the foot",
      "Safety check | Fever, chills or night sweats | NO",
      "Safety check | Loss of balance | YES",
      "Safety check | Feeling dizzy or unsteady | NO",
      "The pain | Makes it worse | No to sitting and standing",
      "The pain | Makes it better | No to walking and lying down",
      "Your health | Told by a doctor | No to severe osteoporosis (weak bones), stroke and thyroid",
    ]) assert.ok(en.includes(line), line);
    assert.doesNotMatch(en.join(" "), /none of/i);
    assert.ok(read({ ...s, leg: { which: "none", far: null, done: true }, spread: null }, "en").includes("Where it hurts | Down the leg | It does not"));
    const hi = read(s, "hi").join(" ");
    assert.doesNotMatch(hi, /undefined|more than|इनमें से/);
    assert.match(hi, /बायाँ पैर, सुन्नपन, पंजे तक/);
    // Words kept in the other language are not mixed in: the choice is shown.
    assert.equal(howLongOf(s, "hi"), HI["More than a year"]);
    assert.match(read({ ...s, howLong: "6 साल से ज़्यादा" }, "hi").join(" "), /कब से \| 6 साल से ज़्यादा/);
    assert.equal(pictureOf(s, "en").howLong, "More than 6 years");
  });

  test("the leg question: both parts, or \"It does not\"; aloud only what is missing is asked", () => {
    assert.equal(legWhole(null), false);
    assert.equal(legWhole({ which: "left", far: null }), false);
    assert.equal(legWhole({ which: "none", far: null }), true);
    assert.equal(legWhole({ which: "both", far: "thigh" }), true);
    assert.match(legAloud(null, "en"), /^Does it go down your leg\?/);
    assert.match(legAloud({ which: "left", far: null }, "en"), /^How far down/);
    assert.match(legAloud({ which: null, far: "foot" }, "en"), /^Which leg/);
    assert.equal(legAloud({ which: "left", far: "foot" }, "en"), "You told me it goes down your left leg, to the foot. Is that right?");
    assert.equal(legLine({ which: "both", far: "knee", done: true }, null, "en"), "Both legs, below the knee");
    for (const w of [...Object.values(LEG_WHICH), ...Object.values(LEG_FAR)]) assert.match(w.hi, /[\u0900-\u097F]/);
  });

  test("a leg or an arm reads as it was said, never more", () => {
    assert.equal(spreadText({ limb: "leg", side: null, whole: true, end: false, feels: ["pain", "tingling"] }, "en"), "Pain and tingling in my leg");
    assert.equal(spreadText({ limb: "leg", side: "both", whole: true, end: true, feels: ["numb"] }, "en", "your"), "Numbness in both your legs, all the way to the feet");
    assert.equal(spreadText({ limb: "arm", side: "right", whole: false, end: true, feels: ["numb"] }, "en"), "Numbness in my right hand");
    assert.equal(spreadText({ limb: "leg", side: "right", whole: true, end: false, feels: [] }, "en"), "It goes into my right leg");
    assert.equal(spreadText({ limb: "leg", side: "left", whole: true, end: true, feels: ["numb"] }, "hi"), "बाएँ पैर में सुन्नपन, पंजे तक");
    assert.equal(spreadShort({ limb: "leg", side: "left", whole: true, end: true, feels: ["numb"] }, "en"), "Left leg");
  });

  test("a sign they mentioned is asked about, in both languages, on its own line only", () => {
    assert.equal(toldAsk("leg-numb", "en"), "You told me you have leg numbness. Is that right?");
    assert.equal(toldAsk("leg-numb", "hi"), "आपने पैर में सुन्नपन के बारे में बताया था। सही है?");
    for (const [k, w] of Object.entries(TOLD)) {
      assert.match(w.en, /^you /, k);
      assert.match(w.hi, /[\u0900-\u097F]/, k);
    }
    const told = [{ line: "Leg numbness or tingling", sign: "leg-numb" }, { line: "Loss of balance", sign: "balance" }];
    assert.deepEqual(toldFor(q("s2", "many", ["Loss of balance", "None of these"]), told), { "Loss of balance": "balance" });
    assert.deepEqual(toldFor(q("s3", "one", ["Yes", "No"]), told), { s3: "leg-numb" });
    assert.deepEqual(toldFor(q("s3", "one", ["Yes", "No"]), [told[1]!]), {});
  });

  test("worse and better: asked in plain words", () => {
    assert.equal(clashAsk({ worse: "Standing" }, "en"), "You said standing makes your pain both worse and better. Which is right?");
    assert.match(clashAsk({ worse: "Standing" }, "hi"), /^आपने कहा कि खड़े रहने से दर्द बढ़ता भी है/);
    assert.equal(Object.keys(CLASH).length, 3);
  });

  test("a long safety question comes in parts: every line once, in the same order, and none alone at the end", () => {
    const nine = CHOICES.slice(CHOICES.indexOf("Weight loss, or loss of appetite"), CHOICES.indexOf("Feeling dizzy or unsteady") + 1);
    const two = q("s2", "many", [...nine, "None of these"], "None of these", true);
    assert.deepEqual(safetyParts(two).map((p) => p.length), [4, 5]);
    assert.deepEqual(safetyParts(two).flat(), nine);
    assert.equal(partAsk(two, 0, "en"), promptOf(two, "en"));
    assert.equal(partAsk(two, 1, "en"), "And any of these?");
    const three = { ...q("s3", "many", ["Headaches", "Leg pain", "Leg weakness", "None of these"], "None of these", true), groups: [{ title: "Neck", options: ["Headaches"] }, { title: "Lower back", options: ["Leg pain", "Leg weakness"] }] };
    assert.deepEqual(safetyParts(three), [["Headaches"], ["Leg pain", "Leg weakness"]]);
    assert.deepEqual(safetyParts(q("s3", "many", ["Leg pain", "Leg weakness", "None of these"], "None of these", true)), [["Leg pain", "Leg weakness"]]);
  });

  test("talking: anything else, and which is closer", () => {
    assert.equal(moreAsk("s5", "en"), "Is there anything else that makes it worse?");
    for (const id of ["s5", "s6", "s7", "s10", "s12"] as const) assert.match(moreAsk(id, "hi")!, /[\u0900-\u097F].*\?$/);
    // The safety questions are never asked "anything else": each line is answered yes or no.
    assert.equal(moreAsk("s2", "en"), null);
    assert.equal(closerAsk("s4", "en"), "For the pain you have now, which is closer?");
    assert.equal(closerAloud("s4", ["2 to 6 weeks", "More than a year"], "en"), "For the pain you have now, which is closer? 2 to 6 weeks, or More than a year?");
    assert.equal(ownKept("Climbing stairs", "en"), "“Climbing stairs” is not on the list, so I kept your own words.");
  });
});
