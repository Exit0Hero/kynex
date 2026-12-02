import { boolean, index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * One published version of the questionnaire. Each import of the Questions sheet that passes
 * every check becomes a new version. Only the newest version is used by the app.
 */
export const questionSets = pgTable("question_sets", {
  id: uuid("id").primaryKey().defaultRandom(),
  version: integer("version").notNull().unique(),
  /** How many questions were active in this version. */
  activeCount: integer("active_count").notNull(),
  /** Who published it (the admin's user id), or empty for a scheduled sync later. */
  publishedBy: uuid("published_by"),
  publishedAt: timestamp("published_at", { withTimezone: true }).notNull().defaultNow(),
});

/** The rows of one version, as checked on import. Rows are never deleted: Active = No hides a question. */
export const questions = pgTable(
  "questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    setId: uuid("set_id")
      .notNull()
      .references(() => questionSets.id, { onDelete: "cascade" }),
    /** The sheet's ID, like "2.10". Unique within a version. */
    questionId: text("question_id").notNull(),
    sortOrder: integer("sort_order").notNull(),
    chapterNo: integer("chapter_no").notNull(),
    chapter: text("chapter").notNull(),
    screen: integer("screen").notNull(),
    prompt: text("prompt").notNull(),
    answerType: text("answer_type").notNull(),
    options: jsonb("options").$type<string[]>().notNull().default([]),
    minValue: integer("min_value"),
    maxValue: integer("max_value"),
    unit: text("unit").notNull().default(""),
    required: boolean("required").notNull(),
    showOnlyIf: text("show_only_if").notNull().default(""),
    safetyAction: text("safety_action").notNull().default(""),
    reaskEvery: text("reask_every").notNull().default(""),
    note: text("note").notNull().default(""),
    active: boolean("active").notNull(),
  },
  (t) => [index("questions_set_idx").on(t.setId)],
);
