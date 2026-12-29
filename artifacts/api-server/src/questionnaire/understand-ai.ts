/**
 * The sign-up conversation: understanding a patient's words with Google's AI service (the same service and key as
 * Kynex's voice). Used ONLY where voice is allowed, that is for test accounts, until Legal clears patient words going
 * to an AI service. Everything it returns is checked again by applyUnderstanding before anything is saved, so it can
 * never save a choice that is not in the published questions, and it is never shown a safety question.
 *
 * If it is not set up, is slow, or answers badly, the caller falls back to the rules in understand.ts.
 */
import { BODY_AREAS, type Found, type Lang, type Understanding, type Unsure } from "./understand.ts";
import type { Answers, Question } from "./logic.ts";

const MODEL = () => process.env.KYNEX_UNDERSTAND_MODEL || "gemini-flash-latest";
const URL = (model: string) => `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
/** Shorter than the voice's own wait (8 s, lib/assistant/signup.ts), so a slow reply still falls back to the rules in time. */
const TIMEOUT_MS = 6_000;

/** Long numbers and email addresses never leave the server. */
const redact = (s: string) => s.replace(/\+?\d[\d\s-]{7,}\d/g, "[number]").replace(/\S+@\S+\.\S+/g, "[email]");

/** How much the last call used (words in, words out, as the service counts them), for working out the cost. */
export const lastUse = { in: 0, out: 0 };

export const aiReady = () => !!process.env.GEMINI_API_KEY && process.env.KYNEX_UNDERSTAND_AI !== "off";

function instructions(lang: Lang): string {
  return [
    "You read what a patient of a spine and joint clinic said during sign-up and file it under the clinic's questions.",
    "The patient may speak English, Hindi, or a mix (Hinglish), typed or transcribed from speech, with mistakes.",
    "",
    "Return JSON only. Rules:",
    "- A choice that names a number (hours, days, weeks) is filed only if the patient gave that number: \"I sit most of the day\" is not \"over 8 hours\".",
    "- A DENIAL IS NEVER THE THING DENIED. \"No surgery, and nobody has advised surgery\" must never be filed as \"I have had surgery\" or \"A doctor suggested surgery\". When the patient denies everything a question asks about and the question has a choice that means none (No, None, None of these, Never, Nothing yet), file that choice; if it has no such choice, leave the question out.",
    "- A denial still answers its own question: \"I do not use a walking stick\" answers the walking-aid question with its \"No\" choice; \"I do not smoke\" answers the tobacco question with \"No\".",
    "- File ONLY what the patient clearly said. Never guess, never fill a question they did not speak about, never infer from what is likely.",
    "- One sentence can answer several questions. File every one it answers.",
    "- For a question with choices, `choices` must be copied exactly from that question's list. If nothing in the list fits what they said, leave the question out.",
    "- For a 0 to 10 score or a number, put it in `number`.",
    `- \`text\` is how the answer reads inside a sentence, in as few words as possible, without filler such as "back", "ago", "like" or "around": "6 years", "after lifting weights", "lower back". ${lang === "hi" ? "Write it in Devanagari, the everyday way, with common English words kept in English: \"2 साल\", \"weights उठाने के बाद\"." : "Write it in English."} Lower case unless a name or short form.`,
    "- `words` is the patient's exact words that it came from, copied, not rewritten.",
    "- If they only say \"back\" with no upper or lower, do not file a body area.",
    "- Extras (things no question asks): x.exercise = \"worse\" or \"helps\" (what exercise does to the pain); x.helped = \"nothing\" if nothing has helped, otherwise a few words on what helped; x.test = the name of a test or scan that is not in the list of choices; x.side = \"left\", \"right\" or \"both\" (which side the pain travels down); x.eases = a few words on what eases the pain.",
    "- `unsure`: at most one word or short form you could not place with confidence (for example an unfamiliar test name). `words` is the word exactly as said, `text` is the same word in its plainest form (\"DSAs\" becomes \"DSA\"), and about = the extra key it would fill. Also file that extra.",
    `- ack: ONE short, warm sentence to the patient, 16 words at most, in ${lang === "hi" ? "everyday Hinglish written in Devanagari, with common English words kept in English, polite आप" : "plain Indian English"}. It shows you heard the one or two things that matter most to them; it does not repeat everything back. For example: "${lang === "hi" ? "6 साल काफ़ी लंबा time है, और अफ़सोस है कि अभी तक आराम नहीं मिला।" : "Six years is a long time, and I'm sorry nothing has helped yet."}" No question in it. Never grade or describe how bad the pain is ("severe", "mild", "serious"): say only what they said. Never a diagnosis, never what a symptom might mean, never advice, never a promise of recovery. If nothing was understood, say you did not catch it.`,
    "- Never file anything about bladder, bowel, numbness, weakness, fever, weight loss, chest pain or other warning signs. Those are asked separately.",
  ].join("\n");
}

const SCHEMA = {
  type: "OBJECT",
  properties: {
    found: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          key: { type: "STRING" },
          choices: { type: "ARRAY", items: { type: "STRING" } },
          number: { type: "NUMBER", nullable: true },
          text: { type: "STRING" },
          words: { type: "STRING" },
        },
        required: ["key", "text", "words"],
      },
    },
    unsure: {
      type: "ARRAY",
      items: { type: "OBJECT", properties: { words: { type: "STRING" }, text: { type: "STRING" }, about: { type: "STRING" } }, required: ["words", "text", "about"] },
    },
    ack: { type: "STRING" },
  },
  required: ["found", "ack"],
};

interface Raw {
  found?: { key?: string; choices?: string[]; number?: number | null; text?: string; words?: string }[];
  unsure?: Unsure[];
  ack?: string;
}

/** Turns the service's reply for one question into the value the question's type stores. */
function valueFor(q: Question, r: NonNullable<Raw["found"]>[number]): unknown {
  const choices = (r.choices ?? []).filter((c) => typeof c === "string");
  switch (q.answerType) {
    case "Multiple choice":
    case "Body map":
      return choices;
    case "Slider 0-10":
    case "Number: age":
    case "Number: height":
    case "Number: weight":
      return typeof r.number === "number" ? Math.round(r.number) : undefined;
    case "Goal picker":
      return choices[0] === "Write my own" || !choices[0] ? (r.text ? { choice: "Write my own", text: r.text.slice(0, 100) } : undefined) : { choice: choices[0] };
    default:
      return choices[0];
  }
}

/**
 * The service's own wording is shown inside a sentence only where it is known to fit: how long ("6 years"), how it
 * started ("after lifting weights") and what was tried. Everywhere else the choice's own approved wording is shown.
 */
function fits(key: string, text: string): boolean {
  if (!text || text.length > 60) return false;
  if (key === "2.3") return /^\S{1,6}\s+\S{2,10}$/.test(text) && /\d|one|two|three|four|five|six|seven|eight|nine|ten|एक|दो|तीन|चार|पाँच|छह|सात|आठ|नौ|दस/i.test(text);
  if (key === "2.4") return /^(after|when|while|during)\s/i.test(text) || /(के बाद|करते हुए|के दौरान)$/.test(text);
  return key === "6.5";
}

/** Null when the service is not set up, did not answer in time, or answered in a form that cannot be read. */
export async function understandByAI(input: string, lang: Lang, questions: Question[], answers: Answers, focus?: string): Promise<Understanding | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key || !aiReady()) return null;
  const list = questions.map((q) => ({
    key: q.questionId,
    question: q.prompt,
    type: q.answerType,
    choices: q.answerType === "Body map" ? BODY_AREAS : q.options,
    already: answers[q.questionId] ?? null,
  }));
  const asked = focus ? (questions.find((q) => q.questionId === focus)?.prompt ?? focus) : null;
  const user = [
    `QUESTIONS (JSON):\n${JSON.stringify(list)}`,
    asked ? `KYNEX HAS JUST ASKED: ${asked} (key ${focus}). A short reply such as "yes", "sometimes" or a number answers this question.` : "",
    `THE PATIENT SAID:\n${redact(input).slice(0, 1500)}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  let reply: Response;
  try {
    reply = await fetch(URL(MODEL()), {
      method: "POST",
      headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: instructions(lang) }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        // No "thinking" first: the reply is needed within a second or two, and the task is plain filing.
        generationConfig: { responseMimeType: "application/json", responseSchema: SCHEMA, temperature: 0.1, maxOutputTokens: 3000, thinkingConfig: { thinkingBudget: 0 } },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    console.error("Sign-up understanding: the AI service did not answer in time; the rules were used.");
    return null;
  }
  if (!reply.ok) {
    // The detail (which may name the key or project) stays in the server log.
    console.error(`Sign-up understanding refused by Google: HTTP ${reply.status}`);
    return null;
  }
  const body = (await reply.json().catch(() => null)) as { usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number }; candidates?: { finishReason?: string; content?: { parts?: { text?: string }[] } }[] } | null;
  lastUse.in = body?.usageMetadata?.promptTokenCount ?? 0;
  lastUse.out = body?.usageMetadata?.candidatesTokenCount ?? 0;
  const text = body?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  let raw: Raw;
  try {
    raw = JSON.parse(text) as Raw;
  } catch {
    console.error(`Sign-up understanding: the AI service's reply could not be read (${body?.candidates?.[0]?.finishReason ?? "no reply"}); the rules were used.`);
    return null;
  }
  if (!Array.isArray(raw.found)) return null;
  const byId = new Map(questions.map((q) => [q.questionId, q]));
  const found: Found[] = [];
  for (const r of raw.found.slice(0, 30)) {
    const k = String(r.key ?? "");
    const words = String(r.words ?? "").slice(0, 200);
    const said = String(r.text ?? "").slice(0, 120);
    if (k.startsWith("x.")) {
      found.push({ key: k, text: said.toLowerCase() === said ? said : said, words });
      continue;
    }
    const q = byId.get(k);
    if (!q) continue;
    const value = valueFor(q, r);
    if (value === undefined) continue;
    found.push({ key: k, value, text: fits(k, said) ? said : "", words });
  }
  const unsure = (Array.isArray(raw.unsure) ? raw.unsure : [])
    .filter((u) => u && typeof u.words === "string" && typeof u.text === "string" && typeof u.about === "string")
    .slice(0, 1)
    .map((u) => ({ words: u.words.slice(0, 40), text: u.text.slice(0, 60), about: u.about }));
  const ack = typeof raw.ack === "string" && raw.ack.length <= 220 && !raw.ack.includes("?") ? raw.ack.trim() : "";
  return { found, unsure, ack, by: "ai" };
}
