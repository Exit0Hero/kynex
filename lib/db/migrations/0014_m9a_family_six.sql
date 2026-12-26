-- Kin: who last decided a person's access, the patient or the test app (26 Dec 2026).
-- Written to be safe to run again (IF NOT EXISTS).
ALTER TABLE "family_links" ADD COLUMN IF NOT EXISTS "decided_by" text;
