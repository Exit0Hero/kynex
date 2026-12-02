import { ListQuestionsResponse, ImportQuestionsBody, ImportQuestionsResponse } from "@kynex/api-zod";
import { getDb, schema } from "@kynex/db";
import { desc, eq } from "drizzle-orm";
import { Router } from "express";
import { checkSheet, type SheetError } from "../questions/sheet.ts";
import { requireRole } from "../auth/sessions.ts";

const { questionSets, questions } = schema;

export const questionsRouter = Router();

/** The current published questions (active ones only), in order. Any signed-in person can read them. */
questionsRouter.get("/questions", requireRole(), async (_req, res) => {
  const { db } = await getDb();
  const [current] = await db.select().from(questionSets).orderBy(desc(questionSets.version)).limit(1);
  if (!current) return void res.json(ListQuestionsResponse.parse({ version: null, questions: [] }));
  const rows = await db
    .select()
    .from(questions)
    .where(eq(questions.setId, current.id))
    .orderBy(questions.sortOrder);
  const active = rows.filter((r) => r.active);
  res.setHeader("Cache-Control", "no-store");
  res.json(
    ListQuestionsResponse.parse({
      version: current.version,
      questions: active.map((r) => ({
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
      })),
    }),
  );
});

/**
 * Admins paste or upload the Questions sheet as CSV. Every check must pass; then the questions
 * become the next version. Nothing is half-imported: either all rows are published or none are.
 */
questionsRouter.post("/admin/questions/import", requireRole("admin"), async (req, res) => {
  const parsed = ImportQuestionsBody.safeParse(req.body);
  if (!parsed.success) return void res.status(400).json({ error: "Send the sheet as CSV text." });

  const checked = checkSheet(parsed.data.csv);
  if (!checked.ok) {
    return void res.status(422).json(report(false, null, null, checked.errors));
  }

  const { db } = await getDb();
  const version = await db.transaction(async (tx) => {
    const [latest] = await tx.select({ version: questionSets.version }).from(questionSets).orderBy(desc(questionSets.version)).limit(1);
    const next = (latest?.version ?? 0) + 1;
    const [set] = await tx
      .insert(questionSets)
      .values({ version: next, activeCount: checked.activeCount, publishedBy: req.user!.id })
      .returning({ id: questionSets.id });
    await tx.insert(questions).values(
      checked.questions.map((q) => ({ ...q, setId: set!.id })),
    );
    return next;
  });

  res.json(ImportQuestionsResponse.parse(report(true, version, checked.activeCount, [])));
});

function report(published: boolean, version: number | null, activeCount: number | null, errors: SheetError[]) {
  return { published, version, activeCount, errors };
}
