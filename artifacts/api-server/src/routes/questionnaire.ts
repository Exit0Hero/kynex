import { AnswerQuestionBody, GetQuestionnaireResponse } from "@kynex/api-zod";
import { getDb, schema } from "@kynex/db";
import { and, desc, eq, isNull } from "drizzle-orm";
import { Router } from "express";
import { requireRole } from "../auth/sessions.ts";
import { isTestAccount } from "../auth/reset-journey.ts";
import { checkAnswer, isVisible, minutesLeft, progressFor, safetyFor, withResolvedOptions, type Answers, type Profile, type Question } from "../questionnaire/logic.ts";
import { asToday, newSignup, signupMode } from "../questionnaire/switch.ts";
import { aiReady, understandByAI } from "../questionnaire/understand-ai.ts";
import { ackFor, applyUnderstanding, askable, crossCheck, EXTRA_KEYS, understandByRules, validExtra, type Lang } from "../questionnaire/understand.ts";

const { questionSets, questions, questionnaireAnswers, safetyFlags, signupSaid, users } = schema;

export const questionnaireRouter = Router();

/** Everything the questionnaire needs for one patient, loaded in one place. */
export async function loadState(userId: string) {
  const { db } = await getDb();
  const [set] = await db.select().from(questionSets).orderBy(desc(questionSets.version)).limit(1);
  const [person] = await db
    .select({ dateOfBirth: users.dateOfBirth, gender: users.gender, questionnaireDoneAt: users.questionnaireDoneAt })
    .from(users)
    .where(eq(users.id, userId));
  const profile: Profile = { dateOfBirth: person?.dateOfBirth ?? null, gender: person?.gender ?? null };
  const done = !!person?.questionnaireDoneAt;
  if (!set) return { set: null, all: [] as Question[], profile, answers: {} as Answers, stop: null, done, visible: [] as Question[] };

  const rows = await db.select().from(questions).where(eq(questions.setId, set.id)).orderBy(questions.sortOrder);
  const sheet: Question[] = rows.map((r) => ({
    questionId: r.questionId,
    sortOrder: r.sortOrder,
    chapterNo: r.chapterNo,
    chapter: r.chapter,
    screen: r.screen,
    prompt: r.prompt,
    answerType: r.answerType,
    options: r.options,
    minValue: r.minValue,
    maxValue: r.maxValue,
    unit: r.unit,
    required: r.required,
    showOnlyIf: r.showOnlyIf,
    safetyAction: r.safetyAction,
    reaskEvery: r.reaskEvery,
    note: r.note,
    active: r.active,
  }));
  // With the new-sign-up switch off, the questions and choices are exactly those of the sign-up of today.
  const all = asToday(sheet);

  const saved = await db
    .select({ questionId: questionnaireAnswers.questionId, value: questionnaireAnswers.value })
    .from(questionnaireAnswers)
    .where(eq(questionnaireAnswers.userId, userId));
  const answers: Answers = Object.fromEntries(saved.map((a) => [a.questionId, a.value]));

  // Only a stop from a question that is still switched on blocks the questionnaire: when a question is
  // switched off (Active = No), an old answer to it no longer stops anyone (5 Dec 2026, D-054).
  const activeIds = new Set(all.filter((q) => q.active).map((q) => q.questionId));
  const openStops = await db
    .select({ questionId: safetyFlags.questionId, kind: safetyFlags.kind })
    .from(safetyFlags)
    .where(and(eq(safetyFlags.userId, userId), eq(safetyFlags.stopped, 1), isNull(safetyFlags.acknowledgedAt)));
  const stopFlag = openStops.find((f) => activeIds.has(f.questionId));

  const { visible } = progressFor(all, profile, answers, new Date());
  return { set, all, profile, answers, stop: stopFlag ? { questionId: stopFlag.questionId, kind: stopFlag.kind } : null, done, visible };
}

/** The response the app draws from: visible questions, answers, progress and any open safety stop. */
function toResponse(state: Awaited<ReturnType<typeof loadState>>) {
  const answered = state.visible.filter((q) => state.answers[q.questionId] !== undefined).length;
  const total = state.visible.length;
  return GetQuestionnaireResponse.parse({
    version: state.set?.version ?? null,
    questions: state.visible.map((q) => withResolvedOptions(q, state.answers)),
    answers: state.answers,
    progress: { answered, total, minutesLeft: minutesLeft(total - answered) },
    stop: state.stop,
    done: state.done,
  });
}

/** Saves one checked answer (null clears it). Safety flags follow the latest answer. */
export async function saveAnswer(who: { userId: string; clinicId: string; setVersion: number }, q: Question, value: unknown) {
  const { db } = await getDb();
  const { userId } = who;
  const questionId = q.questionId;
  await db.delete(safetyFlags).where(and(eq(safetyFlags.userId, userId), eq(safetyFlags.questionId, questionId)));
  if (value === null) {
    await db.delete(questionnaireAnswers).where(and(eq(questionnaireAnswers.userId, userId), eq(questionnaireAnswers.questionId, questionId)));
  } else {
    await db
      .insert(questionnaireAnswers)
      .values({ clinicId: who.clinicId, userId, questionId, setVersion: who.setVersion, value })
      .onConflictDoUpdate({
        target: [questionnaireAnswers.userId, questionnaireAnswers.questionId],
        set: { value, setVersion: who.setVersion, answeredAt: new Date() },
      });
    const triggered = safetyFor(q, value);
    if (triggered) {
      await db.insert(safetyFlags).values({
        clinicId: who.clinicId,
        userId,
        questionId,
        kind: triggered.kind,
        stopped: triggered.stop ? 1 : 0,
      });
    }
  }
  // The gender answer is also kept on the account, where the clinic's screens and Edit profile read it.
  if (questionId === "1.2") {
    const gender = value === "Female" ? "female" : value === "Male" ? "male" : "prefer_not_to_say";
    await db.update(users).set({ gender, updatedAt: new Date() }).where(eq(users.id, userId));
  }
}

questionnaireRouter.get("/questionnaire", requireRole("patient"), async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json(toResponse(await loadState(req.user!.id)));
});

/** Saves one answer. An empty optional answer clears it. Safety flags follow the latest answer. */
questionnaireRouter.put("/questionnaire/answers/:questionId", requireRole("patient"), async (req, res) => {
  const parsed = AnswerQuestionBody.safeParse(req.body);
  if (!parsed.success) return void res.status(400).json({ error: "Send the answer as a value." });
  const questionId = String(req.params.questionId);
  const state = await loadState(req.user!.id);
  if (!state.set) return void res.status(409).json({ error: "The questionnaire isn't ready yet." });
  // A safety stop stays until the clinic has spoken to the patient, so changing the answer can't clear it.
  if (state.stop) return void res.status(409).json({ error: "Please call your clinic before going on." });

  const q = state.all.find((x) => x.questionId === questionId && x.active);
  if (!q) return void res.status(404).json({ error: "That question isn't in the questionnaire." });
  if (!isVisible(q, state.profile, state.answers, new Date())) {
    return void res.status(409).json({ error: "This question isn't asked for you." });
  }

  const checked = checkAnswer(withResolvedOptions(q, state.answers), parsed.data.value);
  if (!checked.ok) return void res.status(400).json({ error: checked.message });

  const userId = req.user!.id;
  await saveAnswer({ userId, clinicId: req.user!.clinicId, setVersion: state.set.version }, q, checked.value);
  // Picked by touch: the words an earlier spoken answer came from no longer describe it.
  const { db } = await getDb();
  await db.delete(signupSaid).where(and(eq(signupSaid.userId, userId), eq(signupSaid.key, questionId)));
  res.json(toResponse(await loadState(userId)));
});

/** Finishes the questionnaire once every question asked has an answer and no safety stop is open. */
questionnaireRouter.post("/questionnaire/finish", requireRole("patient"), async (req, res) => {
  const state = await loadState(req.user!.id);
  if (!state.set) return void res.status(409).json({ error: "The questionnaire isn't ready yet." });
  if (state.stop) return void res.status(409).json({ error: "Please call your clinic before going on." });
  const missing = state.visible.find((q) => q.required && state.answers[q.questionId] === undefined);
  // Never a code on the screen (project head, 23 Dec 2026: "I don't know what question is pending"): the question is
  // named in its own words, and its id goes with it so the app can open it with one tap.
  if (missing) return void res.status(400).json({ error: `One question still needs an answer: “${missing.prompt.replace("{first_name}", "").trim()}”`, missing: missing.questionId });
  const { db } = await getDb();
  await db.update(users).set({ questionnaireDoneAt: new Date(), updatedAt: new Date() }).where(eq(users.id, req.user!.id));
  res.json(toResponse(await loadState(req.user!.id)));
});

/**
 * The sign-up conversation (approved 23 Dec 2026). What the patient has told Kynex in their own words: how each
 * answer reads their way, the words it came from, things worth keeping that no question asks, and anything Kynex
 * was not sure of. The patient sees all of it on "What Kynex knows so far" and can correct it.
 */
async function profileFor(userId: string) {
  const { db } = await getDb();
  const rows = await db.select().from(signupSaid).where(eq(signupSaid.userId, userId)).orderBy(signupSaid.createdAt);
  return {
    said: Object.fromEntries(rows.filter((r) => r.kind === "said").map((r) => [r.key, { text: r.text, words: r.words }])),
    extras: rows.filter((r) => r.kind === "extra").map((r) => ({ key: r.key, text: r.text, words: r.words })),
    unsure: rows.filter((r) => r.kind === "unsure").map((r) => ({ id: r.id, words: r.words, text: r.text, about: r.about ?? "" })),
  };
}

export async function keep(who: { userId: string; clinicId: string }, row: { key: string; kind: string; text: string; words: string; about?: string | null }) {
  const { db } = await getDb();
  await db
    .insert(signupSaid)
    .values({ clinicId: who.clinicId, userId: who.userId, key: row.key, kind: row.kind, text: row.text, words: row.words, about: row.about ?? null })
    .onConflictDoUpdate({ target: [signupSaid.userId, signupSaid.key], set: { kind: row.kind, text: row.text, words: row.words, about: row.about ?? null, updatedAt: new Date() } });
}

/** Which sign-up is switched on (see questionnaire/switch.ts): "twelve" (the 12 questions), "classic" or "conversation". */
questionnaireRouter.get("/questionnaire/mode", requireRole("patient"), (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({ mode: signupMode(), conversation: newSignup() });
});

/** The conversation's own routes do not exist while the switch is off. */
const conversationOnly: import("express").RequestHandler = (_req, res, next) => {
  if (!newSignup()) return void res.status(404).json({ error: "That sign-up conversation is switched off." });
  next();
};

questionnaireRouter.get("/questionnaire/profile", requireRole("patient"), conversationOnly, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json(await profileFor(req.user!.id));
});

/** How often one person can send words to be understood in an hour (each spoken or typed turn is one). */
const TURNS_PER_HOUR = 240;
const turns = new Map<string, number[]>();

/**
 * The patient's own words, spoken or typed. Everything they answer is saved in one go, so none of it is asked again.
 * Safety questions are never filled from here: they are always asked directly.
 */
questionnaireRouter.post("/questionnaire/understand", requireRole("patient"), conversationOnly, async (req, res) => {
  const body = (req.body ?? {}) as { text?: unknown; lang?: unknown; focus?: unknown; labels?: unknown };
  const text = typeof body.text === "string" ? body.text.trim() : "";
  const lang: Lang = body.lang === "hi" ? "hi" : "en";
  const focus = typeof body.focus === "string" && body.focus.length <= 20 ? body.focus : undefined;
  // The choices of the question being asked, as the patient sees them (the Hindi wording), so a reply in those words is understood.
  const labels: Record<string, string> = {};
  if (body.labels && typeof body.labels === "object") {
    for (const [k, v] of Object.entries(body.labels as Record<string, unknown>).slice(0, 30)) if (typeof v === "string" && v.length <= 120) labels[k] = v;
  }
  if (!text || text.length > 1500) return void res.status(400).json({ error: "Send the patient's words as text, up to 1500 characters." });
  const userId = req.user!.id;
  const now = Date.now();
  const mine = (turns.get(userId) ?? []).filter((t) => now - t < 3_600_000);
  if (mine.length >= TURNS_PER_HOUR) return void res.status(429).json({ error: "Too many answers at once. Please try again in a while." });
  mine.push(now);
  turns.set(userId, mine);

  const state = await loadState(userId);
  if (!state.set) return void res.status(409).json({ error: "The questionnaire isn't ready yet." });
  if (state.stop) return void res.status(409).json({ error: "Please call your clinic before going on." });

  const today = new Date();
  const can = askable(state.all, state.profile, state.answers, today).map((q) => withResolvedOptions(q, state.answers));
  // Words go to the AI service only where voice is allowed: test accounts, until Legal clears it for patients.
  const useAI = isTestAccount(req.user!.mobile) && aiReady();
  const byRules = understandByRules(text, lang, can, state.answers, focus, labels);
  const byAI = useAI ? await understandByAI(text, lang, can, state.answers, focus) : null;
  // What the AI service proposes is checked against the rules wherever the patient said "no" or "not".
  let understood = byAI ? crossCheck(byAI, byRules, text) : null;
  let applied = understood ? applyUnderstanding(understood, state.all, state.profile, state.answers, today) : null;
  if (!understood || !applied || applied.answers.length + applied.extras.length === 0) {
    understood = byRules;
    applied = applyUnderstanding(understood, state.all, state.profile, state.answers, today);
  }

  const who = { userId, clinicId: req.user!.clinicId, setVersion: state.set.version };
  for (const a of applied.answers) {
    await saveAnswer(who, a.question, a.value);
    await keep(who, { key: a.question.questionId, kind: "said", text: a.found.text, words: a.found.words });
  }
  for (const x of applied.extras) await keep(who, { key: x.key, kind: "extra", text: x.text, words: x.words });
  const extraKeys = new Set(applied.extras.map((x) => x.key));
  for (const u of applied.unsure) {
    if ((EXTRA_KEYS as readonly string[]).includes(u.about) && extraKeys.has(u.about)) await keep(who, { key: `u.${u.about}`, kind: "unsure", text: u.text.slice(0, 60), words: u.words.slice(0, 40), about: u.about });
  }

  const got = [...applied.answers.map((a) => a.found), ...applied.extras];
  res.setHeader("Cache-Control", "no-store");
  res.json({
    state: toResponse(await loadState(userId)),
    profile: await profileFor(userId),
    heard: {
      keys: got.map((f) => f.key),
      ack: got.length ? understood.ack || ackFor(got, lang) : ackFor([], lang),
      by: understood.by,
    },
  });
});

/** The patient's yes or no to something Kynex was not sure of. "No" takes the guess away. */
questionnaireRouter.post("/questionnaire/profile/unsure/:id", requireRole("patient"), conversationOnly, async (req, res) => {
  const { db } = await getDb();
  const userId = req.user!.id;
  const id = String(req.params.id);
  const [row] = /^[0-9a-f-]{36}$/i.test(id) ? await db.select().from(signupSaid).where(and(eq(signupSaid.userId, userId), eq(signupSaid.id, id))) : [];
  if (!row || row.kind !== "unsure") return void res.status(404).json({ error: "That is no longer waiting for an answer." });
  await db.delete(signupSaid).where(eq(signupSaid.id, row.id));
  if ((req.body as { yes?: unknown } | undefined)?.yes !== true && row.about) {
    await db.delete(signupSaid).where(and(eq(signupSaid.userId, userId), eq(signupSaid.key, row.about)));
    // The guess was a test: the "another test" choice it ticked goes with it.
    if (row.about === "x.test") {
      const state = await loadState(userId);
      const q = state.all.find((x) => x.questionId === "6.1" && x.active);
      const tests = state.answers["6.1"];
      if (state.set && q && Array.isArray(tests) && tests.includes("Other test")) {
        const rest = tests.filter((t) => t !== "Other test");
        await saveAnswer({ userId, clinicId: req.user!.clinicId, setVersion: state.set.version }, q, rest.length ? rest : null);
        if (!rest.length) await db.delete(signupSaid).where(and(eq(signupSaid.userId, userId), eq(signupSaid.key, "6.1")));
      }
    }
  }
  res.json(await profileFor(userId));
});

/** The patient corrects, in their own words, something no question asks. Empty text removes it. */
questionnaireRouter.put("/questionnaire/profile/extra/:key", requireRole("patient"), conversationOnly, async (req, res) => {
  const key = String(req.params.key);
  if (!(EXTRA_KEYS as readonly string[]).includes(key)) return void res.status(404).json({ error: "Kynex does not keep that." });
  const text = typeof (req.body as { text?: unknown } | undefined)?.text === "string" ? (req.body as { text: string }).text.trim().slice(0, 120) : "";
  if (text && !validExtra(key, text)) return void res.status(400).json({ error: "Pick one of the choices." });
  const { db } = await getDb();
  const userId = req.user!.id;
  await db.delete(signupSaid).where(and(eq(signupSaid.userId, userId), eq(signupSaid.key, `u.${key}`)));
  if (!text) await db.delete(signupSaid).where(and(eq(signupSaid.userId, userId), eq(signupSaid.key, key)));
  else await keep({ userId, clinicId: req.user!.clinicId }, { key, kind: "extra", text, words: "" });
  res.json(await profileFor(userId));
});
