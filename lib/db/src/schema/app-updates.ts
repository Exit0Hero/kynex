import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "./users.ts";

/**
 * The published versions that had news for patients. The points themselves travel inside the app
 * (artifacts/api-server/updates); here is only when each version was first seen running, and whether its one
 * notification has been queued. One row per version, however many servers start.
 */
export const appUpdates = pgTable("app_updates", {
  /** The name of its file: "2026-12-29", a second one that day "2026-12-29-2". An id and an order, never shown as a date. */
  version: text("version").primaryKey(),
  liveAt: timestamp("live_at", { withTimezone: true }).notNull().defaultNow(),
  /** When its notification was queued for everyone, or passed over for good. Empty: still to do. */
  queuedAt: timestamp("queued_at", { withTimezone: true }),
});

/** The newest version whose "What is new" each patient has read, so it comes once on all their devices together. */
export const appUpdateSeen = pgTable("app_update_seen", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  version: text("version").notNull(),
  seenAt: timestamp("seen_at", { withTimezone: true }).notNull().defaultNow(),
});
