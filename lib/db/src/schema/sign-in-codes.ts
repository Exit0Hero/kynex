import { index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * One row per one-time code sent to a mobile number. Only a hash of the code is kept.
 * Not tied to a clinic: a number can be new to every clinic.
 */
export const signInCodes = pgTable(
  "sign_in_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** E.164 mobile number the code was sent to. */
    mobile: text("mobile").notNull(),
    /** SHA-256 of the code plus the row id; never the code itself. */
    codeHash: text("code_hash").notNull(),
    /** Wrong entries against this code. Five wrong entries locks the number. */
    wrongTries: integer("wrong_tries").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    /** Set once the code has been used to sign in, so it can't be used twice. */
    usedAt: timestamp("used_at", { withTimezone: true }),
    /** Set when five wrong entries lock the number for 15 minutes. */
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("sign_in_codes_mobile_idx").on(t.mobile, t.createdAt)],
);
