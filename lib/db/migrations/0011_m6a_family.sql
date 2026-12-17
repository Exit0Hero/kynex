-- Kin: the four fixed family places of each patient, and the cheers family members send.
-- Written to be safe to run again (IF NOT EXISTS).
CREATE TABLE IF NOT EXISTS "family_cheers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinic_id" uuid NOT NULL,
	"link_id" uuid NOT NULL,
	"patient_id" uuid NOT NULL,
	"text" text NOT NULL,
	"thanked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "family_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clinic_id" uuid NOT NULL,
	"patient_id" uuid NOT NULL,
	"slot" text NOT NULL,
	"relation" text NOT NULL,
	"name" text NOT NULL,
	"mobile" text,
	"member_user_id" uuid,
	"access" boolean DEFAULT false NOT NULL,
	"requested" boolean DEFAULT false NOT NULL,
	"requested_at" timestamp with time zone,
	"perm_progress" boolean DEFAULT false NOT NULL,
	"perm_reports" boolean DEFAULT false NOT NULL,
	"perm_messages" boolean DEFAULT false NOT NULL,
	"allowed_at" timestamp with time zone,
	"joined_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "family_links_patient_slot" UNIQUE("patient_id","slot")
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "family_cheers" ADD CONSTRAINT "family_cheers_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "family_cheers" ADD CONSTRAINT "family_cheers_link_id_family_links_id_fk" FOREIGN KEY ("link_id") REFERENCES "public"."family_links"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "family_cheers" ADD CONSTRAINT "family_cheers_patient_id_users_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "family_links" ADD CONSTRAINT "family_links_clinic_id_clinics_id_fk" FOREIGN KEY ("clinic_id") REFERENCES "public"."clinics"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "family_links" ADD CONSTRAINT "family_links_patient_id_users_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "family_links" ADD CONSTRAINT "family_links_member_user_id_users_id_fk" FOREIGN KEY ("member_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "family_cheers_patient_idx" ON "family_cheers" USING btree ("patient_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "family_links_mobile_idx" ON "family_links" USING btree ("mobile");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "family_links_member_idx" ON "family_links" USING btree ("member_user_id");