import { readFile } from "node:fs/promises";
import { getDb, schema } from "@kynex/db";
import { desc } from "drizzle-orm";
import { config } from "../config.ts";
import { checkSheet, type SheetResult } from "./sheet.ts";

const { questionSets, questions } = schema;

/**
 * Publishes a checked sheet as the next question set. All rows or none (one transaction).
 * `publishedBy` is null for the copy bundled with the server.
 */
export async function publishQuestions(checked: Extract<SheetResult, { ok: true }>, publishedBy: string | null): Promise<number> {
  const { db } = await getDb();
  return db.transaction(async (tx) => {
    const [latest] = await tx.select({ version: questionSets.version }).from(questionSets).orderBy(desc(questionSets.version)).limit(1);
    const next = (latest?.version ?? 0) + 1;
    const [set] = await tx.insert(questionSets).values({ version: next, activeCount: checked.activeCount, publishedBy }).returning({ id: questionSets.id });
    await tx.insert(questions).values(checked.questions.map((q) => ({ ...q, setId: set!.id })));
    return next;
  });
}

/**
 * A new server has no questions until an admin imports the sheet. So that the questionnaire
 * works straight away, the copy of the sheet bundled in seed/questions.csv is published
 * when no question set exists yet. Later imports from the admin page replace it as new versions.
 */
export async function ensureQuestions(): Promise<string> {
  if (process.env.SKIP_QUESTION_SEED === "1") return "Bundled questions skipped (SKIP_QUESTION_SEED).";
  const { db } = await getDb();
  const [existing] = await db.select({ version: questionSets.version }).from(questionSets).limit(1);
  if (existing) return "Questions already published.";
  const checked = checkSheet(await readFile(config.questionsSeed, "utf8"));
  if (!checked.ok) throw new Error(`The bundled questions sheet has errors: ${checked.errors.map((e) => e.message).join("; ")}`);
  const version = await publishQuestions(checked, null);
  return `Published the bundled questions (version ${version}, ${checked.activeCount} active).`;
}
