import { index, pgTable, text, timestamp, uuid, unique } from "drizzle-orm/pg-core";
import { clinics } from "./clinics.ts";
import { users } from "./users.ts";

/**
 * One row per tick a person gave, and the wording version they saw. Kept so we can show
 * what each person agreed to and when (DPDP).
 */
export const consents = pgTable(
  "consents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** terms, health_details, improve_kynex or scan_reports. */
    purpose: text("purpose").notNull(),
    /** Which wording they agreed to, for example 2026-12-02. */
    version: text("version").notNull(),
    grantedAt: timestamp("granted_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("consents_user_purpose_version").on(t.userId, t.purpose, t.version), index("consents_user_idx").on(t.userId)],
);
