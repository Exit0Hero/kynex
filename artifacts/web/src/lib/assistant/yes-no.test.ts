import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { agrees, answerOf, mayPress, NO_WORDS_TO_CHECK, NOT_A_PLAIN_ANSWER, yesOrNo, type YesNo } from "./yes-no.ts";

/**
 * Project head's rule, 23 Dec 2026: on the sign-up safety check a "no" is never saved as a "yes" (and a yes never
 * as a no). Kynex presses Yes or No for the patient there, so every press is checked in code against the
 * patient's own words. These are the sentences that check, for each safety line of the 12-question sign-up
 * (question 2's nine lines; question 3 as one yes or no, and its thirteen lines by area), in English, everyday
 * Hinglish and Hindi script.
 *
 * "unclear" means nothing is pressed and Kynex reads the line again. Being unclear too often costs a repeat; being
 * wrong once files a wrong safety answer, so the reader is strict on purpose.
 */

const read = (want: YesNo, sentences: string[]) => {
  for (const s of sentences) assert.equal(yesOrNo(s), want, `"${s}" should read as ${want}`);
};

/** The plain answers people give to any line. */
const PLAIN_YES = [
  "Yes", "Yes.", "yes yes", "Yeah", "Yep", "Yes, I have", "Yes I do", "Yes, sometimes", "Yes, a little", "I have", "I do", "Sometimes", "A little bit", "Of course", "Definitely",
  "Haan", "Haan ji", "Ji haan", "Ji", "Haan, hota hai", "Haan hai", "Bilkul", "Thoda thoda", "Kabhi kabhi", "Hota hai", "Hai",
  "हाँ", "हां", "जी हाँ", "जी", "हाँ, होता है", "हाँ है", "बिल्कुल", "थोड़ा थोड़ा", "कभी कभी", "होता है",
];
const PLAIN_NO = [
  "No", "No.", "no no", "Nope", "Nah", "Never", "No, never", "No, I haven't", "No I have not", "No, I don't", "I haven't", "I don't", "I have not", "Not at all", "Not really", "No, not at all",
  "Nothing like that", "No, nothing like that", "None", "None of these", "No sir", "No, thank you", "Not so far", "No, never had that", "No, I have never had that", "No, none of that",
  "Nahi", "Nahin", "Ji nahi", "Nahi hai", "Nahi hua", "Bilkul nahi", "Kabhi nahi", "Aisa kuch nahi", "Nahi, aisa kuch nahi hai", "Mujhe to nahi hai", "Nahi ho raha", "Na", "Nahi nahi", "Kuch nahi", "Abhi tak nahi",
  "नहीं", "नही", "जी नहीं", "नहीं है", "नहीं हुआ", "बिल्कुल नहीं", "कभी नहीं", "ऐसा कुछ नहीं", "नहीं, ऐसा कुछ नहीं है", "मुझे तो नहीं है", "ना", "कुछ नहीं", "अभी तक नहीं",
];
/** Not an answer: unsure, asking back, or did not catch it. */
const NOT_AN_ANSWER = [
  "", "   ", "Maybe", "I'm not sure", "I don't know", "I think so", "I don't think so", "Probably not", "No idea", "What does that mean?", "What do you mean by that", "Which one?", "Can you repeat that", "Say that again", "Sorry?", "Pardon",
  "It depends", "How do you mean", "Shayad", "Pata nahi", "Maloom nahi", "Kya matlab", "Samajh nahi aaya", "Dobara boliye", "Phir se boliye", "Kya?", "Matlab?",
  "शायद", "पता नहीं", "मालूम नहीं", "क्या मतलब", "समझ नहीं आया", "दोबारा बोलिए", "फिर से बोलिए", "क्या?",
  // A "no" tacked on the end of a yes is a yes asking to be agreed with.
  "Hai na", "It happens, no?", "I have, no", "है ना",
  // Something else altogether.
  "My back hurts", "Left leg", "Okay", "Hmm", "Next", "Go back",
];

/**
 * The safety lines, with answers that name the thing asked about. A line is worded as a loss or a trouble, so a
 * negative word in the answer often MEANS the symptom ("no appetite", "can't control", "not steady"). None of these
 * may read as a "no", and none with a negative word may read as a "yes": every one is "unclear".
 */
const LINES: { line: string; hindi?: string; unclear: string[]; yes: string[] }[] = [
  {
    line: "Weight loss, or loss of appetite",
    hindi: "वज़न कम होना, या भूख कम लगना",
    unclear: ["No appetite", "No appetite at all", "I don't feel hungry", "I am not eating", "No weight loss", "No, no weight loss", "No, my weight is the same", "I haven't lost weight", "Not much appetite", "Bhookh nahi lagti", "Vajan kam nahi hua", "Nahi, vajan theek hai", "भूख नहीं लगती", "वज़न कम नहीं हुआ", "I have lost five kilos", "Lost my appetite"],
    yes: ["Yes, I have lost weight", "Yes, about five kilos", "Haan, vajan kam hua hai", "Haan, bhookh kam lagti hai", "हाँ, वज़न कम हुआ है", "I have lost a little weight"],
  },
  {
    line: "Fever, chills or night sweats",
    hindi: "बुखार, ठंड लगना या रात में पसीना",
    unclear: ["No fever", "No fever but I sweat at night", "No, no fever", "I don't get fever", "Not fever, only sweating", "Bukhar nahi hai", "Nahi, bukhar nahi aaya", "Bukhar nahi par pasina aata hai", "बुखार नहीं है", "बुखार नहीं पर पसीना आता है", "Night sweats", "Fever last week"],
    yes: ["Yes, fever at night", "Yes, I sweat a lot at night", "Haan, bukhar aata hai", "Haan, raat ko pasina aata hai", "हाँ, बुखार आता है", "Sometimes I get chills"],
  },
  {
    line: "Night pain that no position eases",
    hindi: "रात का दर्द जो किसी भी करवट में कम नहीं होता",
    unclear: ["No position helps", "Nothing eases it", "I can't sleep", "It doesn't go away at night", "No night pain", "No, I sleep fine", "Not at night", "Raat ko aaram nahi milta", "Neend nahi aati", "Raat ko dard nahi hota", "Nahi, raat ko theek rehta hai", "रात को आराम नहीं मिलता", "रात को दर्द नहीं होता", "It wakes me up", "Every night"],
    yes: ["Yes, every night", "Yes, it wakes me up", "Haan, raat ko bahut dard hota hai", "Haan, har raat", "हाँ, रात को बहुत दर्द होता है", "Yes, all night"],
  },
  {
    line: "A recent bad fall, accident or injury",
    hindi: "हाल में कोई बुरी तरह गिरना, एक्सीडेंट या चोट",
    unclear: ["No fall", "No accident", "No, no injury", "I didn't fall", "Not recently", "No, that was years ago", "Gira nahi", "Koi accident nahi hua", "Nahi, chot nahi lagi", "गिरा नहीं", "कोई एक्सीडेंट नहीं हुआ", "I fell last month", "A bike accident"],
    yes: ["Yes, I fell last month", "Yes, a bike accident", "Haan, pichhle mahine gir gaya tha", "Haan, accident hua tha", "हाँ, पिछले महीने गिर गया था", "I did fall, yes"],
  },
  {
    line: "A change in bladder or bowel control",
    hindi: "पेशाब या पेट साफ़ होने के कंट्रोल में बदलाव",
    unclear: ["I can't control my bladder", "No control over my bladder", "I can't hold it", "I cannot control it", "No change", "No, no change", "No, that is normal", "No problem with that", "Peshab control nahi hota", "Control nahi rehta", "Koi badlav nahi", "Nahi, sab normal hai", "पेशाब कंट्रोल नहीं होता", "कोई बदलाव नहीं", "It leaks", "I have to rush to the toilet"],
    yes: ["Yes, it leaks sometimes", "Yes, I have to rush", "Haan, peshab jaldi aata hai", "Haan, thodi dikkat hai", "हाँ, थोड़ी दिक्कत है", "Yes, since last week"],
  },
  {
    line: "Numbness around the private parts, buttocks or inner thighs",
    hindi: "प्राइवेट पार्ट, कूल्हों या जाँघों के अंदर की तरफ़ सुन्नपन",
    unclear: ["I can't feel anything there", "No feeling there", "I don't feel anything down there", "No numbness", "No, no numbness there", "Not there, only in my foot", "Wahan kuch mehsoos nahi hota", "Sunnpan nahi hai", "Nahi, wahan nahi", "वहाँ कुछ महसूस नहीं होता", "सुन्नपन नहीं है", "It is numb there", "Around the buttocks"],
    yes: ["Yes, it is numb there", "Yes, around the buttocks", "Haan, wahan sunn rehta hai", "Haan, jaangh ke andar", "हाँ, वहाँ सुन्न रहता है", "Yes, a little numb"],
  },
  {
    line: "Weakness in arms or legs that is getting worse",
    hindi: "हाथों या पैरों में कमज़ोरी जो बढ़ती जा रही है",
    unclear: ["No strength in my legs", "I can't lift my arm", "My legs don't hold me", "It is not getting better", "No weakness", "No, no weakness", "Not getting worse", "No, it is the same", "Pairon mein taakat nahi hai", "Haath nahi uthta", "Kamzori nahi hai", "Nahi, badh nahi rahi", "पैरों में ताकत नहीं है", "कमज़ोरी नहीं है", "My legs feel weak", "Worse every week"],
    yes: ["Yes, my legs feel weaker", "Yes, worse every week", "Haan, kamzori badh rahi hai", "Haan, pairon mein", "हाँ, कमज़ोरी बढ़ रही है", "Yes, in my left leg"],
  },
  {
    line: "Loss of balance",
    hindi: "बैलेंस बिगड़ना",
    unclear: ["No balance", "No balance at all", "I can't balance", "I can't stand without support", "I don't feel steady", "No loss of balance", "No, my balance is fine", "Balance nahi banta", "Balance nahi rehta", "Balance theek hai, nahi bigadta", "Nahi, balance theek hai", "बैलेंस नहीं बनता", "बैलेंस ठीक है, नहीं बिगड़ता", "I keep falling", "I hold the wall"],
    yes: ["Yes, I lose my balance", "Yes, when I walk", "Haan, balance bigad jaata hai", "Haan, chalte waqt", "हाँ, बैलेंस बिगड़ जाता है", "Sometimes I lose my balance"],
  },
  {
    line: "Feeling dizzy or unsteady",
    hindi: "चक्कर आना या लड़खड़ाना",
    unclear: ["Not steady", "I am not steady on my feet", "I don't feel steady", "No dizziness", "No, no dizziness", "Not dizzy", "No, I feel steady", "Chakkar nahi aata", "Nahi, chakkar nahi aate", "Seedha khada nahi ho pata", "चक्कर नहीं आता", "सीधा खड़ा नहीं हो पाता", "My head spins", "When I get up"],
    yes: ["Yes, my head spins", "Yes, when I get up", "Haan, chakkar aata hai", "Haan, kabhi kabhi", "हाँ, चक्कर आता है", "Yes, quite often"],
  },
  {
    // Question 3.
    line: "Have you felt heaviness, pain, tingling, numbness or weakness in your arms or legs?",
    hindi: "क्या आपको हाथों या पैरों में भारीपन, दर्द, झनझनाहट, सुन्नपन या कमज़ोरी महसूस हुई है?",
    unclear: ["No feeling in my legs", "I can't feel my feet", "No pain but tingling", "No tingling", "Not in my arms, only my legs", "No heaviness, no numbness", "Pairon mein jaan nahi hai", "Dard nahi par jhanjhanahat hai", "Jhanjhanahat nahi hai", "Haath mein nahi, pair mein hai", "पैरों में जान नहीं है", "दर्द नहीं पर झनझनाहट है", "Tingling in my left leg", "Both hands go numb"],
    yes: ["Yes, tingling in my left leg", "Yes, both hands go numb", "Haan, pairon mein jhanjhanahat hoti hai", "Haan, bhaaripan lagta hai", "हाँ, पैरों में झनझनाहट होती है", "Yes, heaviness in my legs"],
  },
  // Question 3 for someone whose neck hurts.
  {
    line: "Arm pain, numbness or tingling",
    unclear: ["No feeling in my arm", "I can't feel my fingers", "No pain, only tingling", "No tingling", "Not in my arm", "Haath mein kuch mehsoos nahi hota", "Dard nahi, bas jhanjhanahat", "Haath mein nahi hai", "हाथ में कुछ महसूस नहीं होता", "My arm tingles"],
    yes: ["Yes, my right arm tingles", "Haan, haath sunn ho jaata hai", "हाँ, हाथ सुन्न हो जाता है", "Yes, pain down the arm"],
  },
  {
    line: "Headaches",
    unclear: ["No headaches", "Not every day", "The headache doesn't go away", "I can't sleep because of it", "Sir dard nahi hota", "Sir dard jaata nahi", "सिर दर्द नहीं होता", "सिर दर्द जाता नहीं", "Every morning"],
    yes: ["Yes, every morning", "Haan, sir dard rehta hai", "हाँ, सिर दर्द रहता है", "Yes, quite often"],
  },
  {
    line: "Clumsy or weak hands",
    unclear: ["I can't hold a cup", "No grip in my hands", "I keep dropping things, not on purpose", "No weakness in my hands", "My hands are not clumsy", "Pakad nahi banti", "Haath se cheezein nahi uthti", "Haath kamzor nahi hain", "पकड़ नहीं बनती", "I drop things"],
    yes: ["Yes, I drop things", "Haan, haath kamzor lagte hain", "हाँ, हाथ कमज़ोर लगते हैं", "Yes, buttons are hard"],
  },
  {
    line: "Both hands affected",
    unclear: ["Not both, only the left", "No, only one hand", "Only one, not both", "Dono nahi, sirf ek", "Nahi, sirf left haath", "दोनों नहीं, सिर्फ़ एक", "Only the right one", "Both"],
    yes: ["Yes, both", "Haan, dono haath", "हाँ, दोनों हाथ", "Yes, both hands"],
  },
  // Question 3 for someone whose upper back hurts.
  {
    line: "Pain with deep breathing",
    unclear: ["I can't take a deep breath", "I can't breathe deeply without pain", "No pain when I breathe", "Not when breathing", "Gehri saans nahi le pata", "Saans lene mein dard nahi hota", "गहरी साँस नहीं ले पाता", "साँस लेने में दर्द नहीं होता", "When I breathe in"],
    yes: ["Yes, when I breathe in", "Haan, gehri saans mein dard hota hai", "हाँ, गहरी साँस में दर्द होता है", "Yes, it catches"],
  },
  {
    line: "A curve in the spine",
    unclear: ["My back is not straight", "It doesn't look straight", "No curve", "No, my spine is straight", "Kamar seedhi nahi hai", "Koi tedhapan nahi hai", "कमर सीधी नहीं है", "कोई टेढ़ापन नहीं है", "The doctor said scoliosis"],
    yes: ["Yes, the doctor showed me", "Haan, thoda tedha hai", "हाँ, थोड़ा टेढ़ा है", "Yes, a slight curve"],
  },
  {
    line: "Numbness around the ribs",
    unclear: ["I can't feel my side", "No feeling around my ribs", "No numbness there", "Not around the ribs", "Pasliyon mein kuch mehsoos nahi hota", "Wahan sunnpan nahi hai", "पसलियों में कुछ महसूस नहीं होता", "वहाँ सुन्नपन नहीं है", "On the left side"],
    yes: ["Yes, on the left side", "Haan, pasliyon ke paas sunn hai", "हाँ, पसलियों के पास सुन्न है", "Yes, a patch there"],
  },
  {
    line: "Chest wall pain",
    unclear: ["No chest pain", "Not in the chest", "The chest pain doesn't stop", "Chhaati mein dard nahi hai", "Chhaati ka dard rukta nahi", "छाती में दर्द नहीं है", "छाती का दर्द रुकता नहीं", "At the front"],
    yes: ["Yes, at the front", "Haan, chhaati mein dard hota hai", "हाँ, छाती में दर्द होता है", "Yes, when I move"],
  },
  {
    line: "Band-like tightness",
    unclear: ["I can't loosen it", "No tightness", "Not tight", "It never eases", "Jakdan nahi hai", "Jakdan jaati nahi", "जकड़न नहीं है", "जकड़न जाती नहीं", "Like a belt"],
    yes: ["Yes, like a belt", "Haan, jakdan rehti hai", "हाँ, जकड़न रहती है", "Yes, around my chest"],
  },
  // Question 3 for someone whose lower back hurts.
  {
    line: "Leg pain",
    unclear: ["No leg pain", "Not in my leg", "The leg pain doesn't go", "No pain in the leg, only the back", "Pair mein dard nahi hai", "Pair ka dard jaata nahi", "पैर में दर्द नहीं है", "पैर का दर्द जाता नहीं", "Down the left leg"],
    yes: ["Yes, down the left leg", "Haan, pair mein dard hai", "हाँ, पैर में दर्द है", "Yes, to the knee"],
  },
  {
    line: "Leg numbness or tingling",
    unclear: ["I can't feel my foot", "No feeling in my toes", "No numbness", "No tingling, no numbness", "Pair mein kuch mehsoos nahi hota", "Sunnpan nahi hai", "पैर में कुछ महसूस नहीं होता", "सुन्नपन नहीं है", "Pins and needles"],
    yes: ["Yes, pins and needles", "Haan, pair sunn ho jaata hai", "हाँ, पैर सुन्न हो जाता है", "Yes, in my toes"],
  },
  {
    line: "Leg weakness",
    unclear: ["My leg doesn't hold me", "No strength in my leg", "I can't climb stairs", "No weakness", "Pair mein taakat nahi hai", "Kamzori nahi hai", "पैर में ताकत नहीं है", "कमज़ोरी नहीं है", "My leg gives way"],
    yes: ["Yes, my leg gives way", "Haan, pair kamzor lagta hai", "हाँ, पैर कमज़ोर लगता है", "Yes, the right one"],
  },
  {
    line: "Difficulty walking distances",
    unclear: ["I can't walk far", "I cannot walk more than five minutes", "No difficulty", "No problem walking", "Zyada chal nahi pata", "Chalne mein dikkat nahi hai", "ज़्यादा चल नहीं पाता", "चलने में दिक्कत नहीं है", "After ten minutes I have to stop"],
    yes: ["Yes, after ten minutes I stop", "Haan, door tak chalne mein dikkat hoti hai", "हाँ, दूर तक चलने में दिक्कत होती है", "Yes, I have to sit"],
  },
];

describe("sign-up safety check: a spoken answer is read as a plain yes, a plain no, or neither (23 Dec 2026)", () => {
  test("plain answers", () => {
    read("yes", PLAIN_YES);
    read("no", PLAIN_NO);
    read("unclear", NOT_AN_ANSWER);
  });

  test("every safety line, English, Hinglish and Hindi script: an answer that names the thing is never read as a no, and never as a yes if it holds a negative word", () => {
    assert.equal(LINES.length, 23, "question 2's nine lines, question 3's one line, and question 3's thirteen lines by area");
    let sentences = 0;
    for (const l of LINES) {
      // A plain answer stays plain whatever line it answers.
      for (const s of l.yes) {
        assert.equal(yesOrNo(s), "yes", `${l.line}: "${s}" should read as yes`);
        assert.equal(mayPress("no", [s]), NOT_A_PLAIN_ANSWER, `${l.line}: "${s}" must never press No`);
      }
      for (const s of l.unclear) {
        const got = yesOrNo(s);
        assert.notEqual(got, "no", `${l.line}: "${s}" names the trouble, so it must never read as a plain no`);
        assert.equal(mayPress("no", [s]), NOT_A_PLAIN_ANSWER, `${l.line}: "${s}" must never press No`);
        // With a negative word in it, it can never press Yes either.
        if (/\b(no|not|never|nothing|cannot)\b|n't|nahi|नहीं/i.test(s)) {
          assert.equal(got, "unclear", `${l.line}: "${s}" should be unclear`);
          assert.equal(mayPress("yes", [s]), NOT_A_PLAIN_ANSWER, `${l.line}: "${s}" must never press Yes`);
        }
      }
      // Kynex reading the line itself (its own voice coming back) is not an answer.
      assert.equal(yesOrNo(l.line), "unclear", l.line);
      if (l.hindi) assert.equal(yesOrNo(l.hindi), "unclear", l.hindi);
      sentences += l.yes.length + l.unclear.length + 1;
    }
    assert.ok(sentences >= 380, `${sentences} line sentences`);
  });

  test("a press goes ahead only when the words are that plain answer and nothing heard says otherwise", () => {
    // Which buttons are answers.
    for (const [label, want] of [["Yes", "yes"], ["No", "no"], ["हाँ", "yes"], ["हां", "yes"], ["नहीं", "no"], [" yes ", "yes"]] as const) assert.equal(answerOf(label), want);
    for (const label of ["None of these", "Next", "Yes, that's right", "No surgery", "Weakness in your arms or legs", "इनमें से कोई नहीं", ""]) assert.equal(answerOf(label), null, label);

    // THE APP'S OWN RECORD of the speech decides (28 Dec 2026). The words the voice service quotes come second in
    // these calls: they can stop a press, never allow one.
    assert.equal(mayPress("yes", ["Yes."], "Yes"), null);
    assert.equal(mayPress("no", ["No."], "No"), null);
    assert.equal(mayPress("yes", ["Haan ji"]), null);
    assert.equal(mayPress("no", ["नहीं"]), null);
    // With nothing in the app's own record, nothing is pressed, whatever the voice service says it heard.
    assert.equal(mayPress("yes", [], "Yes"), NO_WORDS_TO_CHECK);
    assert.equal(mayPress("no", [], "No"), NO_WORDS_TO_CHECK);
    assert.equal(mayPress("no", ["", "  "], "Nahi, aisa kuch nahi"), NO_WORDS_TO_CHECK);
    assert.equal(mayPress("yes", []), NO_WORDS_TO_CHECK);
    // The app heard something, but not a plain answer: the voice service's "No" does not make it one.
    assert.equal(mayPress("no", ["left leg"], "No"), NOT_A_PLAIN_ANSWER);
    assert.equal(mayPress("yes", ["in my left leg"], "Yes"), NOT_A_PLAIN_ANSWER);
    assert.equal(mayPress("no", ["a recent bad fall acts"], "No"), NOT_A_PLAIN_ANSWER);
    // A "no" is never saved as a "yes", whichever account holds it.
    assert.equal(mayPress("yes", ["No."], "Yes"), NOT_A_PLAIN_ANSWER);
    assert.equal(mayPress("yes", ["Yes"], "No, not at all"), NOT_A_PLAIN_ANSWER);
    assert.equal(mayPress("yes", ["No weakness"], "Yes"), NOT_A_PLAIN_ANSWER);
    assert.equal(mayPress("yes", ["nahi hai"], "haan"), NOT_A_PLAIN_ANSWER);
    assert.equal(mayPress("yes", ["Yes, I can't control it"]), NOT_A_PLAIN_ANSWER);
    // And a "yes" is never saved as a "no".
    assert.equal(mayPress("no", ["Yes."], "No"), NOT_A_PLAIN_ANSWER);
    assert.equal(mayPress("no", ["No"], "Yes, sometimes"), NOT_A_PLAIN_ANSWER);
    assert.equal(mayPress("no", ["haan hota hai"], "nahi"), NOT_A_PLAIN_ANSWER);
    // Unsure in either account: nothing is pressed.
    assert.equal(mayPress("yes", ["I think so"], "Yes"), NOT_A_PLAIN_ANSWER);
    assert.equal(mayPress("no", ["No"], "I don't think so"), NOT_A_PLAIN_ANSWER);
    assert.equal(mayPress("no", ["pata nahi"], "nahi"), NOT_A_PLAIN_ANSWER);
    // A described symptom is not a plain yes: the line is read again.
    assert.equal(mayPress("yes", ["My legs feel weak"]), NOT_A_PLAIN_ANSWER);
    // A yes with a detail is still a yes, and so is the answer to "You told me you have leg numbness. Is that right?"
    for (const s of ["Yes, sometimes", "Haan, thoda", "Yes, that's right", "That's right", "Right", "Correct", "Haan, sahi hai", "सही है"]) assert.equal(mayPress("yes", [s]), null, s);
    for (const s of ["No, that's not right", "No, that is not correct", "That's not right", "Nahi, sahi nahi hai", "नहीं, सही नहीं है"]) assert.equal(mayPress("no", [s]), null, s);
    assert.equal(mayPress("yes", ["No, that's not right"]), NOT_A_PLAIN_ANSWER);
    // Told there is nothing to check, Kynex stays silent: it does not read the line again.
    assert.match(NO_WORDS_TO_CHECK, /Say nothing at all now and do not read the line again\./);
  });

  test("ordinary talk: the everyday ways of agreeing are a yes, and a negative word anywhere is never one (28 Dec 2026)", () => {
    // Phone test of 27 Dec: "10:30 is free. Would you like that?" "Yeah, that works." was not taken as a yes.
    // This looser reader is for where they live, an offered time and carrying on. The safety lines, "Shall I book
    // it?" and a cancel stay on the strict reader above.
    for (const s of ["Yes", "Yeah, that works", "That works", "That works, yeah", "Okay", "OK", "Fine", "Sure", "Alright", "All right", "Sounds good", "Perfect", "Go ahead", "Please do", "Correct", "Right", "Haan", "Ji haan", "Theek hai", "Thik hai", "Chalega", "Bilkul", "Haan, kar do", "ठीक है", "चलेगा", "हाँ"]) assert.equal(agrees(s), "yes", s);
    for (const s of ["No", "No thanks", "No, thank you", "Not now", "No need", "Nope", "Nahi", "Nahi chahiye", "Abhi nahi", "नहीं", "नहीं चाहिए"]) assert.equal(agrees(s), "no", s);
    // A "no" or "not" anywhere is never a yes.
    for (const s of ["No, that's fine", "Not okay", "That does not work", "No, I'd like to visit that one itself", "Okay, but not that day", "Theek nahi hai", "Fine, no problem"]) assert.notEqual(agrees(s), "yes", s);
    for (const s of ["No, that's fine", "No, I'd like to visit that one itself", "Okay, but not that day"]) assert.equal(agrees(s), "unclear", s);
    // Unsure, asking back, or something else altogether.
    for (const s of ["", "Maybe", "I think so", "What time is that?", "Which one?", "Shayad", "Pata nahi", "Tomorrow at ten", "Marine Lines", "My back hurts"]) assert.equal(agrees(s), "unclear", s);
    // The strict reader is unchanged: these are not a plain yes to a safety line or to "Shall I book it?".
    for (const s of ["Okay", "Fine", "Sure", "That works", "Sounds good"]) assert.equal(yesOrNo(s), "unclear", s);
  });
});
