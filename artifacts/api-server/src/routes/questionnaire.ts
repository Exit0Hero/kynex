import { AnswerQuestionBody, GetQuestionnaireResponse } from "@kynex/api-zod";
import { getDb, schema } from "@kynex/db";
import { and, desc, eq, isNull } from "drizzle-orm";
import { Router } from "express";
import { requireRole } from "../auth/sessions.ts";
import { checkAnswer, isVisible, minutesLeft, progressFor, safetyFor, withResolvedOptions, type Answers, type Profile, type Question } from "../questionnaire/logic.ts";

const { questionSets, questions, questionnaireAnswers, safetyFlags, users } = schema;

export const questionnaireRouter = Router();

/** Everything the questionnaire needs for one patient, loaded in one place. */
async function loadState(userId: string) {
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
  const all: Question[] = rows.map((r) => ({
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

  const { db } = await getDb();
  const userId = req.user!.id;
  await db.delete(safetyFlags).where(and(eq(safetyFlags.userId, userId), eq(safetyFlags.questionId, questionId)));
  if (checked.value === null) {
    await db.delete(questionnaireAnswers).where(and(eq(questionnaireAnswers.userId, userId), eq(questionnaireAnswers.questionId, questionId)));
  } else {
    await db
      .insert(questionnaireAnswers)
      .values({ clinicId: req.user!.clinicId, userId, questionId, setVersion: state.set.version, value: checked.value })
      .onConflictDoUpdate({
        target: [questionnaireAnswers.userId, questionnaireAnswers.questionId],
        set: { value: checked.value, setVersion: state.set.version, answeredAt: new Date() },
      });
    const triggered = safetyFor(q, checked.value);
    if (triggered) {
      await db.insert(safetyFlags).values({
        clinicId: req.user!.clinicId,
        userId,
        questionId,
        kind: triggered.kind,
        stopped: triggered.stop ? 1 : 0,
      });
    }
  }
  // The gender answer is also kept on the account, where the clinic's screens and Edit profile read it.
  if (questionId === "1.2") {
    const gender = checked.value === "Female" ? "female" : checked.value === "Male" ? "male" : "prefer_not_to_say";
    await db.update(users).set({ gender, updatedAt: new Date() }).where(eq(users.id, userId));
  }
  res.json(toResponse(await loadState(userId)));
});

/** Finishes the questionnaire once every question asked has an answer and no safety stop is open. */
questionnaireRouter.post("/questionnaire/finish", requireRole("patient"), async (req, res) => {
  const state = await loadState(req.user!.id);
  if (!state.set) return void res.status(409).json({ error: "The questionnaire isn't ready yet." });
  if (state.stop) return void res.status(409).json({ error: "Please call your clinic before going on." });
  const missing = state.visible.find((q) => q.required && state.answers[q.questionId] === undefined);
  if (missing) return void res.status(400).json({ error: `Question ${missing.questionId} still needs an answer.` });
  const { db } = await getDb();
  await db.update(users).set({ questionnaireDoneAt: new Date(), updatedAt: new Date() }).where(eq(users.id, req.user!.id));
  res.json(toResponse(await loadState(req.user!.id)));
});
