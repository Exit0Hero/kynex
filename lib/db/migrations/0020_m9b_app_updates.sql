-- App updates: which published versions had news, who has read it, and the "App updates" switch (28 Dec 2026).
-- Written to be safe to run again (IF NOT EXISTS).
CREATE TABLE IF NOT EXISTS "app_update_seen" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"version" text NOT NULL,
	"seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "app_updates" (
	"version" text PRIMARY KEY NOT NULL,
	"live_at" timestamp with time zone DEFAULT now() NOT NULL,
	"queued_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "notification_settings" ADD COLUMN IF NOT EXISTS "updates" boolean DEFAULT true NOT NULL;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "app_update_seen" ADD CONSTRAINT "app_update_seen_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
