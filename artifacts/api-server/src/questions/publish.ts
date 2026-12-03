import { readFile } from "node:fs/promises";
import { getDb, schema } from "@kynex/db";
import { desc, eq } from "drizzle-orm";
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

/** A stable text form of question rows, for spotting whether the bundled sheet has changed. */
function fingerprint(rows: Record<string, unknown>[], keys: string[]): string {
  const norm = rows
    .map((r) => keys.map((k) => r[k] ?? null))
    .sort((a, b) => String(a[0]).localeCompare(String(b[0]), undefined, { numeric: true }));
  return JSON.stringify(norm);
}

/**
 * A new server has no questions until an admin imports the sheet. So that the questionnaire
 * works straight away, the copy of the sheet bundled in seed/questions.csv is published
 * when no question set exists yet. When the bundled copy changes in a later release and the
 * live set is still a bundled one (no admin import since), the new copy is published as the
 * next version. A set an admin imported is never replaced here.
 */
export async function ensureQuestions(): Promise<string> {
  if (process.env.SKIP_QUESTION_SEED === "1") return "Bundled questions skipped (SKIP_QUESTION_SEED).";
  const { db } = await getDb();
  const checked = checkSheet(await readFile(config.questionsSeed, "utf8"));
  if (!checked.ok) throw new Error(`The bundled questions sheet has errors: ${checked.errors.map((e) => e.message).join("; ")}`);
  const [latest] = await db
    .select({ id: questionSets.id, publishedBy: questionSets.publishedBy })
    .from(questionSets)
    .orderBy(desc(questionSets.version))
    .limit(1);
  if (latest) {
    if (latest.publishedBy) return "Questions already published (imported by an admin).";
    const live = await db.select().from(questions).where(eq(questions.setId, latest.id));
    const keys = Object.keys(checked.questions[0] ?? {}).sort((a, b) => (a === "questionId" ? -1 : b === "questionId" ? 1 : a.localeCompare(b)));
    if (fingerprint(live as unknown as Record<string, unknown>[], keys) === fingerprint(checked.questions as unknown as Record<string, unknown>[], keys)) {
      return "Questions already published.";
    }
  }
  const version = await publishQuestions(checked, null);
  return `Published the bundled questions (version ${version}, ${checked.activeCount} active).`;
}
