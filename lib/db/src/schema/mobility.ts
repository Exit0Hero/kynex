import { boolean, index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { clinics } from "./clinics.ts";
import { users } from "./users.ts";

/** One joint and side of a mobility test. Degrees are camera estimates; null = not clearly seen. */
export interface MobilityResultRow {
  joint: "neck" | "shoulder" | "hip" | "ankle";
  side: "left" | "right" | null;
  best: number | null;
  tries: number[];
  missed: number;
}

/** A guided camera mobility test (owner approved 31 Dec 2026, docs/mobility/). Test accounts only for now. */
export const mobilityTests = pgTable(
  "mobility_tests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    patientId: uuid("patient_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** How the angles were measured. Tests under different versions are never compared. */
    protocol: integer("protocol").notNull(),
    /** done, or stopped (the patient pressed stop). A stopped test is never a baseline. */
    status: text("status").notNull(),
    /** The joint being tested when the patient stopped. */
    stoppedDuring: text("stopped_during"),
    /** better, same or worse; null when not asked. */
    painAfter: text("pain_after"),
    results: jsonb("results").$type<MobilityResultRow[]>().notNull(),
    /** Research neck measurement (docs/cervical/), checked by the API contract; null = not measured. */
    cervical: jsonb("cervical").$type<Record<string, unknown>>(),
    /** Web build that measured it. */
    appBuild: text("app_build").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("mobility_tests_patient_idx").on(t.patientId, t.createdAt)],
);

/** What the physio allows in a patient's mobility test. No row = the forward bend is off. */
export const mobilityPermissions = pgTable("mobility_permissions", {
  patientId: uuid("patient_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  clinicId: uuid("clinic_id")
    .notNull()
    .references(() => clinics.id),
  forwardBend: boolean("forward_bend").notNull().default(false),
  setBy: uuid("set_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
