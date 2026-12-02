-- Sprint 1 PR 4: the questionnaire, imported from the Questions sheet. Each import that passes every
-- check is stored as a new version. Written to be safe to run again (IF NOT EXISTS).
CREATE TABLE IF NOT EXISTS "question_sets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" integer NOT NULL,
	"active_count" integer NOT NULL,
	"published_by" uuid,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "question_sets_version_key" UNIQUE("version")
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"set_id" uuid NOT NULL,
	"question_id" text NOT NULL,
	"sort_order" integer NOT NULL,
	"chapter_no" integer NOT NULL,
	"chapter" text NOT NULL,
	"screen" integer NOT NULL,
	"prompt" text NOT NULL,
	"answer_type" text NOT NULL,
	"options" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"min_value" integer,
	"max_value" integer,
	"unit" text DEFAULT '' NOT NULL,
	"required" boolean NOT NULL,
	"show_only_if" text DEFAULT '' NOT NULL,
	"safety_action" text DEFAULT '' NOT NULL,
	"reask_every" text DEFAULT '' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"active" boolean NOT NULL
);--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "questions" ADD CONSTRAINT "questions_set_id_question_sets_id_fk" FOREIGN KEY ("set_id") REFERENCES "question_sets"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "questions_set_idx" ON "questions" ("set_id");
