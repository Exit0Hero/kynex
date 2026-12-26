import { date, index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { clinics } from "./clinics.ts";

/** Roles, checked by the API (text column, not a Postgres enum, so adding one needs no migration). */
export const USER_ROLES = ["patient", "clinician", "admin", "family"] as const;
export type UserRole = (typeof USER_ROLES)[number];

/** Everyone who can sign in: patients, clinicians, admins and family members of a patient. */
export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    /** Staff sign in with email; patients sign in with their mobile number (email stays empty). Always stored lower-case. */
    email: text("email").unique(),
    /** Patients: mobile number in E.164 form (+919876543210). Unique when set. */
    mobile: text("mobile").unique(),
    displayName: text("display_name").notNull(),
    role: text("role").$type<UserRole>().notNull(),
    /** scrypt hash: "scrypt$<salt>$<hash>" (never the password itself). Empty for mobile-only patients. */
    passwordHash: text("password_hash"),
    /** Wrong passwords in a row; 5 locks the account for 15 minutes. */
    failedSignIns: integer("failed_sign_ins").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    /** Patients: profile from the signup journey (empty until saved). */
    dateOfBirth: date("date_of_birth", { mode: "string" }),
    gender: text("gender"),
    /** Patients: optional email the clinic gave, for invites and reminders (not a sign-in). */
    contactEmail: text("contact_email"),
    city: text("city"),
    /** The PIN code of where they live, when it is known from what they said (sign-up, "Where do you live?"). */
    homePin: text("home_pin"),
    /** How they chose to be treated there: "centre" (they will visit one) or "app". Empty until they choose. */
    journey: text("journey").$type<"centre" | "app">(),
    /** The QI Spine centre they chose (an id from the API's centres/list.ts). */
    centreId: text("centre_id"),
    /** en or hi for now; other launch languages come with their translations. */
    language: text("language").notNull().default("en"),
    /** When the profile step was saved. Empty means the profile is still to do. */
    profileSavedAt: timestamp("profile_saved_at", { withTimezone: true }),
    /** direct (signed up in the app) or centre (added by a physio at a centre). Centre patients skip the questionnaire. */
    origin: text("origin").notNull().default("direct"),
    /** When the questionnaire was finished. Empty means it is still to do. */
    questionnaireDoneAt: timestamp("questionnaire_done_at", { withTimezone: true }),
    /** When "Remind me later" was tapped on the dashboard sheet (hidden for a day). */
    planPromptDismissedAt: timestamp("plan_prompt_dismissed_at", { withTimezone: true }),
    lastSignInAt: timestamp("last_sign_in_at", { withTimezone: true }),
    /** When the account was created or last reset by an admin to start the journey again. */
    freshSince: timestamp("fresh_since", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("users_clinic_idx").on(t.clinicId)],
);
