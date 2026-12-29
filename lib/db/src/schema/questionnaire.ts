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

/**
 * What the patient told Kynex in their own words during the sign-up conversation (approved 23 Dec 2026).
 * One row per thing known:
 * - kind "said": goes with a question (key = the question id, such as "2.3"). The answer itself stays in
 *   questionnaire_answers; this keeps how it reads in the patient's words ("6 years") and the words it came from.
 * - kind "extra": something worth keeping that no question asks (key such as "x.exercise").
 * - kind "unsure": a word Kynex could not place, waiting for the patient's yes or no (about = the key a yes fills).
 */
export const signupSaid = pgTable(
  "signup_said",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    kind: text("kind").notNull(),
    /** How it reads on the profile, in the patient's language. */
    text: text("text").notNull(),
    /** The patient's own words it was taken from. Empty when they picked it by touch. */
    words: text("words").notNull().default(""),
    about: text("about"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("signup_said_user_key").on(t.userId, t.key), index("signup_said_user_idx").on(t.userId)],
);
