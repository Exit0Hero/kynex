-- PR 1 (Sprint 1): patients sign in with a mobile number and a one-time code.
-- Staff keep email and password. Written to be safe to run again (IF NOT EXISTS), like every Kynex migration.
ALTER TABLE "users" ALTER COLUMN "email" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "mobile" text;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "users_mobile_key" ON "users" ("mobile");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sign_in_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"mobile" text NOT NULL,
	"code_hash" text NOT NULL,
	"wrong_tries" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"locked_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sign_in_codes_mobile_idx" ON "sign_in_codes" ("mobile","created_at");
