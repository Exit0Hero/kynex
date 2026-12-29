import { boolean, index, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { clinics } from "./clinics.ts";
import { users } from "./users.ts";

export const FAMILY_RELATIONS = ["spouse", "son", "daughter", "mother", "father", "friend", "other"] as const;
export type FamilyRelation = (typeof FAMILY_RELATIONS)[number];

export const FAMILY_CHEERS = ["Proud of you", "Keep going", "Well done today"] as const;
export type FamilyCheerText = (typeof FAMILY_CHEERS)[number];

/** A patient-created relationship; no placeholder family members or default sharing. */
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
    name: text("name").notNull(),
    relation: text("relation").$type<FamilyRelation>().notNull(),
    mobile: text("mobile").notNull(),
    memberUserId: uuid("member_user_id").references(() => users.id, { onDelete: "set null" }),
    access: boolean("access").notNull().default(false),
    requested: boolean("requested").notNull().default(false),
    requestedAt: timestamp("requested_at", { withTimezone: true }),
    permProgress: boolean("perm_progress").notNull().default(false),
    permReports: boolean("perm_reports").notNull().default(false),
    permMessages: boolean("perm_messages").notNull().default(false),
    allowedAt: timestamp("allowed_at", { withTimezone: true }),
    joinedAt: timestamp("joined_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("family_links_patient_mobile_idx").on(t.patientId, t.mobile),
    index("family_links_mobile_idx").on(t.mobile),
    index("family_links_member_idx").on(t.memberUserId),
  ],
);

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
    text: text("text").$type<FamilyCheerText>().notNull(),
    thankedAt: timestamp("thanked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("family_cheers_patient_idx").on(t.patientId)],
);
