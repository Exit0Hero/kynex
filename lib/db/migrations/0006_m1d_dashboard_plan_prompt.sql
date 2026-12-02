-- Sprint 1 PR 3: where a patient came from (direct sign-up or a centre), whether the questionnaire is
-- done, and when "Remind me later" was tapped on the dashboard sheet.
-- Written to be safe to run again (IF NOT EXISTS), like every Kynex migration.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "origin" text DEFAULT 'direct' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "questionnaire_done_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "plan_prompt_dismissed_at" timestamp with time zone;
