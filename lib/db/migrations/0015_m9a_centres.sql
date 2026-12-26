-- Where the patient lives, the journey and centre they chose, and visits booked at a QI Spine centre (26 Dec 2026).
-- Written to be safe to run again.
ALTER TABLE "appointments" ALTER COLUMN "clinician_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "home_pin" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "journey" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "centre_id" text;--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "centre_id" text;--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "test" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "appointments_centre_time_unique" ON "appointments" USING btree ("centre_id","starts_at") WHERE centre_id is not null and status in ('booked', 'confirmed', 'arrived');--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "appointments" ADD CONSTRAINT "appointments_who_check" CHECK (clinician_id is not null or centre_id is not null);
EXCEPTION WHEN duplicate_object THEN null; END $$;
