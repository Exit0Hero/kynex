import { index, integer, jsonb, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { clinics } from "./clinics.ts";
import { users } from "./users.ts";

/** One answer per question per patient. Changing an answer replaces it. */
export const questionnaireAnswers = pgTable(
  "questionnaire_answers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    questionId: text("question_id").notNull(),
    /** The question set version the answer was given against. */
    setVersion: integer("set_version").notNull(),
    value: jsonb("value").notNull(),
    answeredAt: timestamp("answered_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("questionnaire_answers_user_question").on(t.userId, t.questionId), index("questionnaire_answers_user_idx").on(t.userId)],
);

/**
 * A safety answer that needs a person's attention. The clinic sees these (PR 8). "stop" means the
 * questionnaire stopped and the patient was told to call the clinic.
 */
export const safetyFlags = pgTable(
  "safety_flags",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    questionId: text("question_id").notNull(),
    /** urgent_call, review_before_exercise, call_112 or alert. */
    kind: text("kind").notNull(),
    /** stop = the questionnaire stopped here. */
    stopped: integer("stopped").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
  },
  (t) => [index("safety_flags_user_idx").on(t.userId)],
);
