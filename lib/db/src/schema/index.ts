// Table definitions, one file per area, re-exported from here.
//
// Rules every table follows (see docs/ARCHITECTURE.md):
// - id: uuid primary key, generated randomly (never 1, 2, 3...)
// - clinic_id on every row that belongs to a clinic
// - created_at / updated_at timestamps, created_by where a person made it
// - status-like fields are text checked by the API, not Postgres enums
export * from "./clinics.ts";
export * from "./login-sessions.ts";
export * from "./sign-in-codes.ts";
export * from "./consents.ts";
export * from "./questions.ts";
export * from "./questionnaire.ts";
export * from "./users.ts";
export * from "./exercises.ts";
export * from "./care.ts";
export * from "./sessions.ts";
export * from "./bookings.ts";
export * from "./invite-codes.ts";
export * from "./ai.ts";
export * from "./family.ts";
export * from "./scans.ts";
export * from "./shop.ts";
export * from "./notifications.ts";
export * from "./app-updates.ts";
export * from "./mobility.ts";
