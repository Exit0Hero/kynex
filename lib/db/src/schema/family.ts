import { boolean, index, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { clinics } from "./clinics.ts";
import { users } from "./users.ts";

/** The six fixed places every patient has in Kin (four since 17 Dec 2026, D-104; mother and father added 26 Dec). Checked by the API. */
export const FAMILY_SLOTS = ["spouse", "son", "daughter", "mother", "father", "friend"] as const;
export type FamilySlot = (typeof FAMILY_SLOTS)[number];

/** What each place is called: the spouse is a husband for a woman and a wife for a man. */
export const FAMILY_RELATIONS = ["husband", "wife", "son", "daughter", "mother", "father", "friend"] as const;
export type FamilyRelation = (typeof FAMILY_RELATIONS)[number];

/**
 * One person in a patient's Kin. Each patient has six (spouse, son, daughter, mother, father, friend) with fixed
 * Indian first names. The family member signs in with their own mobile number (role "family") and sees
 * only what the patient allows: progress, session reports, and sending cheers.
 */
export const familyLinks = pgTable(
  "family_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    patientId: uuid("patient_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    slot: text("slot").$type<FamilySlot>().notNull(),
    relation: text("relation").$type<FamilyRelation>().notNull(),
    /** Fixed first name for the place (Rajesh or Sunita, Arjun, Ananya, Kamla, Vinod, Meera). */
    name: text("name").notNull(),
    /** E.164, set when the patient gives access. The family member signs in with it. */
    mobile: text("mobile"),
    /** The family member's own account, filled in the first time they sign in. */
    memberUserId: uuid("member_user_id").references(() => users.id, { onDelete: "set null" }),
    /** Whether this person follows the recovery at all. Off means they see nothing. */
    access: boolean("access").notNull().default(false),
    /**
     * Who last decided this person's access: "patient" (their own yes or no), or "testing" (switched on by itself in
     * the test app). Access marked "testing" counts only while open testing is on: see hasAccess in the API.
     */
    decidedBy: text("decided_by").$type<"patient" | "testing">(),
    /** They asked to see progress and the patient has not answered. */
    requested: boolean("requested").notNull().default(false),
    requestedAt: timestamp("requested_at", { withTimezone: true }),
    permProgress: boolean("perm_progress").notNull().default(false),
    permReports: boolean("perm_reports").notNull().default(false),
    permMessages: boolean("perm_messages").notNull().default(false),
    allowedAt: timestamp("allowed_at", { withTimezone: true }),
    /** First time the family member opened it. */
    joinedAt: timestamp("joined_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("family_links_patient_slot").on(t.patientId, t.slot), index("family_links_mobile_idx").on(t.mobile), index("family_links_member_idx").on(t.memberUserId)],
);

/** A cheer sent by a family member from a short fixed list (no free typing). */
export const familyCheers = pgTable(
  "family_cheers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    linkId: uuid("link_id")
      .notNull()
      .references(() => familyLinks.id, { onDelete: "cascade" }),
    patientId: uuid("patient_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    thankedAt: timestamp("thanked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("family_cheers_patient_idx").on(t.patientId)],
);
