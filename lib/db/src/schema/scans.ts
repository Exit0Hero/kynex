import { customType, index, integer, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { clinics } from "./clinics.ts";
import { users } from "./users.ts";

const bytes = customType<{ data: Uint8Array; driverData: Uint8Array }>({
  dataType: () => "bytea",
  toDriver: (v) => Buffer.from(v),
});

/**
 * A scan or test report the patient added (drawings approved by the project head on 24 Dec 2026). Added and removed
 * by the patient only. Never sent to an AI service, never shown to family.
 */
export const scanReports = pgTable(
  "scan_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** xray, mri, ct, blood or other. */
    type: text("type").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("scan_reports_user_idx").on(t.userId)],
);

/** The files of a report, in order: a photo of each page, or a PDF. Removing the report removes them at once. */
export const scanReportFiles = pgTable(
  "scan_report_files",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    reportId: uuid("report_id")
      .notNull()
      .references(() => scanReports.id, { onDelete: "cascade" }),
    /** 1, 2, 3... */
    n: integer("n").notNull(),
    /** Worked out from the file itself, never from what the phone said it was. */
    mime: text("mime").notNull(),
    size: integer("size").notNull(),
    content: bytes("content").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("scan_report_files_report_n").on(t.reportId, t.n)],
);
