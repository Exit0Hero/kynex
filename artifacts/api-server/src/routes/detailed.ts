import { getDb, schema } from "@kynex/db";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { Router } from "express";
import { ageOn } from "../auth/age.ts";
import { requireRole } from "../auth/sessions.ts";
import { journeyOf } from "../centres/journey.ts";
import { answersD, checkD, DETAILED_IDS, DETAILED_VERSION, detailedFor, FROM_SHEET, isDetailed, partsOf, safetyD, type DQ, type IdD } from "../questionnaire/detailed.ts";
import { isVisible, withResolvedOptions } from "../questionnaire/logic.ts";
import { ABOUT, LATER } from "../questionnaire/twelve.ts";
import { applyUnderstanding, understandByRules, type Lang } from "../questionnaire/understand.ts";
import { joinD, understandDetailed } from "../questionnaire/understand-detailed.ts";
import { keep, loadState, saveAnswer } from "./questionnaire.ts";

const { questionnaireAnswers, safetyFlags, signupSaid, users } = schema;

/**
 * The detailed assessment after sign-up (approved 26 Dec 2026): 22 questions in four short parts. The questions and
 * their rules live in questionnaire/detailed.ts. Answers go to the same table as every other answer, so whichever
 * place asks a question first, the others skip it. No algorithm runs here and nothing is blocked.
 */
export const detailedRouter = Router();

/** The day in India, so "at most one a day" turns over at midnight there. */
export const dayOf = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);
/** "Later" on the Home card. From the next day, Home asks one question a day from the same list. */
export const PUT_OFF = "detailed.later";

export async function loadDetailed(userId: string) {
  const { db } = await getDb();
  const sheet = await loadState(userId);
  // Chosen in sign-up ("Where do you live?"); someone we cannot place yet goes on with the app.
  const journey = (await journeyOf(userId)).way ?? "app";
  // Any stop that nobody at the clinic has cleared, from whichever question.
  const [stop] = await db.select({ id: safetyFlags.id }).from(safetyFlags).where(and(eq(safetyFlags.userId, userId), eq(safetyFlags.stopped, 1), isNull(safetyFlags.acknowledgedAt)));
  const [putOff] = await db.select({ at: signupSaid.updatedAt }).from(signupSaid).where(and(eq(signupSaid.userId, userId), eq(signupSaid.key, PUT_OFF)));
  const answers = answersD(sheet.answers, sheet.all);
  return { sheet, answers, questions: detailedFor(sheet.answers, sheet.all), stopped: !!stop, putOff: putOff?.at ?? null, journey };
}
export type Detailed = Awaited<ReturnType<typeof loadDetailed>>;

/** Open to be answered: the sign-up is finished and the clinic does not need to speak to the patient first. */
export const openD = (s: Detailed) => s.sheet.done && !s.stopped;

function view(s: Detailed) {
  const next = DETAILED_IDS.find((id) => s.answers[id] === undefined) ?? null;
  const born = s.sheet.profile.dateOfBirth ? ageOn(s.sheet.profile.dateOfBirth, new Date()) : undefined;
  const said = s.sheet.answers[ABOUT.age];
  return {
    version: DETAILED_VERSION,
    open: openD(s),
    parts: partsOf(s.answers),
    questions: s.questions,
    answers: s.answers,
    /** The first question still to answer, or null when all 22 are answered. */
    next,
    done: next === null,
    /** "Later" was pressed on the Home card. */
    putOff: s.putOff !== null,
    journey: s.journey,
    age: born ?? (typeof said === "number" ? said : null),
  };
}

interface Who {
  userId: string;
  clinicId: string;
}
/** Saves one checked answer. The safety flag follows the latest answer. */
export async function saveD(who: Who, s: Detailed, q: DQ, value: unknown) {
  const onSheet = s.sheet.set && s.sheet.all.find((x) => x.questionId === q.id && x.active);
  if (onSheet) return saveAnswer({ ...who, setVersion: s.sheet.set!.version }, onSheet, value);
  const { db } = await getDb();
  await db
    .insert(questionnaireAnswers)
    .values({ clinicId: who.clinicId, userId: who.userId, questionId: q.id, setVersion: DETAILED_VERSION, value })
    .onConflictDoUpdate({ target: [questionnaireAnswers.userId, questionnaireAnswers.questionId], set: { value, setVersion: DETAILED_VERSION, answeredAt: new Date() } });
  if (!q.safety) return;
  await db.delete(safetyFlags).where(and(eq(safetyFlags.userId, who.userId), eq(safetyFlags.questionId, q.id)));
  const flag = safetyD(q, value);
  if (flag) await db.insert(safetyFlags).values({ clinicId: who.clinicId, userId: who.userId, questionId: q.id, kind: flag.kind, stopped: flag.stop ? 1 : 0 });
}

const NOT_OPEN = { error: "The detailed assessment opens once your sign-up is finished." };

detailedRouter.get("/detailed", requireRole("patient"), async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json(view(await loadDetailed(req.user!.id)));
});

/** Saves one of the 22, answered on the screen (in the assessment, or on the Home card). */
detailedRouter.put("/detailed/answers/:id", requireRole("patient"), async (req, res) => {
  const id = String(req.params.id);
  if (!isDetailed(id)) return void res.status(404).json({ error: "That question isn't in the detailed assessment." });
  const userId = req.user!.id;
  const s = await loadDetailed(userId);
  if (!openD(s)) return void res.status(409).json(NOT_OPEN);
  const q = s.questions.find((x) => x.id === id)!;
  const checked = checkD(q, (req.body as { value?: unknown } | undefined)?.value);
  if (!checked.ok) return void res.status(400).json({ error: checked.message });
  await saveD({ userId, clinicId: req.user!.clinicId }, s, q, checked.value);
  // Picked by touch: the words an earlier spoken answer came from no longer describe it.
  const { db } = await getDb();
  await db.delete(signupSaid).where(and(eq(signupSaid.userId, userId), eq(signupSaid.key, id)));
  res.setHeader("Cache-Control", "no-store");
  res.json(view(await loadDetailed(userId)));
});

/** How often one person can send words to be understood in an hour (each spoken turn is one). */
const TURNS_PER_HOUR = 240;
const turns = new Map<string, number[]>();

/**
 * The patient's own words. Everything they answer among the 22 is saved in one go, so none of it is asked again, and
 * so are the few questions Home asks afterwards (exercise days, hours of sleep). The safety question is never filled.
 */
detailedRouter.post("/detailed/said", requireRole("patient"), async (req, res) => {
  const body = (req.body ?? {}) as { text?: unknown; lang?: unknown; focus?: unknown; labels?: unknown };
  const text = typeof body.text === "string" ? body.text.trim() : "";
  const lang: Lang = body.lang === "hi" ? "hi" : "en";
  const focus = typeof body.focus === "string" && isDetailed(body.focus) ? body.focus : undefined;
  const labels: Record<string, string> = {};
  if (body.labels && typeof body.labels === "object") {
    for (const [k, v] of Object.entries(body.labels as Record<string, unknown>).slice(0, 40)) if (typeof v === "string" && v.length <= 120) labels[k] = v;
  }
  if (!text || text.length > 1500) return void res.status(400).json({ error: "Send the patient's words as text, up to 1500 characters." });
  const userId = req.user!.id;
  const now = Date.now();
  const mine = (turns.get(userId) ?? []).filter((t) => now - t < 3_600_000);
  if (mine.length >= TURNS_PER_HOUR) return void res.status(429).json({ error: "Too many answers at once. Please try again in a while." });
  turns.set(userId, [...mine, now]);

  const s = await loadDetailed(userId);
  if (!openD(s) || !s.sheet.set) return void res.status(409).json(NOT_OPEN);
  const who = { userId, clinicId: req.user!.clinicId };
  const keys: IdD[] = [];
  // Nothing said while the safety question is on the screen is taken as an answer to anything.
  if (focus && s.questions.find((q) => q.id === focus)?.safety) return void res.json({ state: view(s), heard: { keys, ack: ackD(0, lang) } });

  const store = async (id: IdD, value: unknown, words: string) => {
    const q = s.questions.find((x) => x.id === id);
    if (!q || q.safety || keys.includes(id)) return;
    // Said in passing, an answer the patient has already given is left as it is.
    if (id !== focus && s.answers[id] !== undefined) return;
    const checked = checkD(q, joinD(q, value, s.answers[id]));
    if (!checked.ok) return;
    await saveD(who, s, q, checked.value);
    await keep(who, { key: id, kind: "said", text: "", words: words.slice(0, 200) });
    keys.push(id);
  };
  const found = understandDetailed(text, s.questions, s.sheet.answers, focus, labels);
  for (const f of found) await store(f.id, f.value, f.words);

  // The questions the published sheet has too are also read by the rules those have always had.
  const today = new Date();
  const beyond = new Set<string>([...FROM_SHEET, ...LATER]);
  const can = s.sheet.all.filter((q) => beyond.has(q.questionId) && isVisible(q, s.sheet.profile, s.sheet.answers, today) && q.safetyAction === "").map((q) => withResolvedOptions(q, s.sheet.answers));
  // A pain number is only taken by the rules above: these older ones would read "ten minutes" as a ten.
  const asked = found.length === 0 && s.questions.find((q) => q.id === focus)?.kind !== "number" ? focus : undefined;
  const more = applyUnderstanding(understandByRules(text, lang, can, s.sheet.answers, asked, labels), s.sheet.all, s.sheet.profile, s.sheet.answers, today);
  let extra = 0;
  for (const a of more.answers) {
    const id = a.question.questionId;
    if (isDetailed(id)) await store(id, a.value, a.found.words);
    else if (LATER.includes(id) && s.sheet.answers[id] === undefined) {
      await saveAnswer({ ...who, setVersion: s.sheet.set.version }, a.question, a.value);
      await keep(who, { key: id, kind: "said", text: a.found.text, words: a.found.words });
      extra++;
    }
  }
  res.setHeader("Cache-Control", "no-store");
  res.json({ state: view(await loadDetailed(userId)), heard: { keys, ack: ackD(keys.length + extra, lang) } });
});

/** Kynex's one line back. It never says what an answer might mean. */
function ackD(n: number, lang: Lang): string {
  if (n === 0) return lang === "en" ? "I did not catch that. Could you say it another way, or answer on the screen?" : "मैं समझ नहीं पाया। एक बार और बताइए, या स्क्रीन पर जवाब दीजिए।";
  return lang === "en" ? "Thank you." : "शुक्रिया।";
}

/** "Later" on the Home card. */
detailedRouter.post("/detailed/later", requireRole("patient"), async (req, res) => {
  const userId = req.user!.id;
  await keep({ userId, clinicId: req.user!.clinicId }, { key: PUT_OFF, kind: "later", text: dayOf(new Date()), words: "" });
  res.json(view(await loadDetailed(userId)));
});

/** Every question Home may ask, so "answered one today" counts whichever list it is from. */
export const ASKED_ON_HOME: string[] = [...DETAILED_IDS, ...LATER];
export async function answeredOnDay(userId: string, day: string): Promise<boolean> {
  const { db } = await getDb();
  const rows = await db.select({ at: questionnaireAnswers.answeredAt }).from(questionnaireAnswers).where(and(eq(questionnaireAnswers.userId, userId), inArray(questionnaireAnswers.questionId, ASKED_ON_HOME)));
  return rows.some((r) => dayOf(r.at) === day);
}
