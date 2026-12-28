import { sql } from "drizzle-orm";
import { boolean, index, integer, jsonb, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { clinics } from "./clinics.ts";
import { loginSessions } from "./login-sessions.ts";
import { users } from "./users.ts";

/** How a device is reached: a browser (web push) now; the store apps later. */
export const PUSH_CHANNELS = ["web", "ios", "android"] as const;
export type PushChannel = (typeof PUSH_CHANNELS)[number];

/**
 * One phone or browser a patient allowed notifications on. It hangs on the sign-in of that device, so
 * signing out removes it at once and nothing reaches a shared phone afterwards.
 */
export const pushDevices = pgTable(
  "push_devices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    loginSessionId: uuid("login_session_id")
      .notNull()
      .references(() => loginSessions.id, { onDelete: "cascade" }),
    channel: text("channel").$type<PushChannel>().notNull().default("web"),
    /** The address the browser gave (web), or the phone's push token (store apps). */
    endpoint: text("endpoint").notNull().unique(),
    /** Web only: the browser's public key and secret, so only that browser can read the message. */
    p256dh: text("p256dh"),
    auth: text("auth"),
    lastSentAt: timestamp("last_sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("push_devices_user_idx").on(t.userId)],
);

/** What a patient chose. No row means the starting choices: care on, app updates on, offers off, quiet 9 pm to 8 am, no reminder time. */
export const notificationSettings = pgTable("notification_settings", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  clinicId: uuid("clinic_id")
    .notNull()
    .references(() => clinics.id),
  care: boolean("care").notNull().default(true),
  offers: boolean("offers").notNull().default(false),
  /** "The app has been updated". Its own switch, on until the patient turns it off (approved 28 Dec 2026). */
  updates: boolean("updates").notNull().default(true),
  /** The patient's own exercise time, minutes after midnight India time. Empty: no daily reminder. */
  reminderMinute: integer("reminder_minute"),
  quietStart: integer("quiet_start").notNull().default(1260),
  quietEnd: integer("quiet_end").notNull().default(480),
  /** Kynex's own question ("Shall I remind you each day?"): did they say yes, how often they said "Not now", and when last. */
  saidYes: boolean("said_yes").notNull().default(false),
  notNowCount: integer("not_now_count").notNull().default(0),
  askedAt: timestamp("asked_at", { withTimezone: true }),
  /** Offers the patient pressed "Hide" on. */
  hiddenOffers: text("hidden_offers").array().notNull().default(sql`'{}'::text[]`),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Every time a patient turned care reminders, app updates or offers on or off, and the wording they saw. Rows are only added. */
export const notificationChoices = pgTable(
  "notification_choices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** care, updates or offers. */
    purpose: text("purpose").$type<"care" | "updates" | "offers">().notNull(),
    granted: boolean("granted").notNull(),
    version: text("version").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("notification_choices_user_idx").on(t.userId, t.createdAt)],
);

export const NOTIFICATION_STATUSES = ["waiting", "sending", "sent", "skipped", "failed"] as const;
export type NotificationStatus = (typeof NOTIFICATION_STATUSES)[number];

/** The send queue and the patient's list in one: a row waits, is sent or skipped, and (for most kinds) stays in the list. */
export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** One of the templates in the API (notify/templates.ts). The words are never stored, only what fills them. */
    kind: text("kind").notNull(),
    params: jsonb("params").$type<Record<string, string>>().notNull().default({}),
    /** Where a tap goes, always a page of our own ("/visits"). */
    link: text("link").notNull().default("/"),
    /** The same thing is never queued twice for one person. */
    dedupeKey: text("dedupe_key").notNull(),
    status: text("status").$type<NotificationStatus>().notNull().default("waiting"),
    /** Why it was not sent: offers_off, limit, quiet_too_late ... */
    reason: text("reason"),
    sendAfter: timestamp("send_after", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    attempts: integer("attempts").notNull().default(0),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    /** When it appeared in the patient's list; empty for kinds that are not listed. */
    listedAt: timestamp("listed_at", { withTimezone: true }),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("notifications_user_dedupe").on(t.userId, t.dedupeKey),
    index("notifications_due_idx").on(t.status, t.sendAfter),
    index("notifications_list_idx").on(t.userId, t.listedAt),
  ],
);
