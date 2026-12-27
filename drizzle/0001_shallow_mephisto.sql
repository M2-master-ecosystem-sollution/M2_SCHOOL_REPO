CREATE TABLE "auth_credentials" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"password_hash" text NOT NULL,
	"salt" text NOT NULL,
	"algorithm" text DEFAULT 'Argon2id' NOT NULL,
	"failed_attempts" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"last_login_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auth_credentials_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "school_configurations" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"has_nursery" boolean DEFAULT true NOT NULL,
	"has_primary" boolean DEFAULT true NOT NULL,
	"has_secondary" boolean DEFAULT true NOT NULL,
	"has_vocational" boolean DEFAULT false NOT NULL,
	"current_academic_year" text DEFAULT '2024/2025' NOT NULL,
	"academic_terms_json" text DEFAULT '["Term 1","Term 2","Term 3"]' NOT NULL,
	"class_levels_json" text DEFAULT '["JSS 1","JSS 2","JSS 3","SSS 1","SSS 2","SSS 3"]' NOT NULL,
	"grading_scale" text DEFAULT 'Standard A-F' NOT NULL,
	"currency" text DEFAULT 'USD' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "school_configurations_school_id_unique" UNIQUE("school_id")
);
--> statement-breakpoint
CREATE TABLE "student_class_transfers" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"student_id" text NOT NULL,
	"from_class" text NOT NULL,
	"to_class" text NOT NULL,
	"transfer_date" text NOT NULL,
	"academic_year" text NOT NULL,
	"reason" text,
	"authorized_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"school_id" text NOT NULL,
	"session_token" text NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_sessions_session_token_unique" UNIQUE("session_token")
);
--> statement-breakpoint
CREATE TABLE "user_tenants" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"school_id" text NOT NULL,
	"role_id" text NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "parents_guardians" DROP CONSTRAINT "parents_guardians_student_id_students_id_fk";
--> statement-breakpoint
ALTER TABLE "parents_guardians" ADD COLUMN "alternative_phone" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "registration_number" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "logo_url" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "school_type" text DEFAULT 'k12' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "status" text DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE "students" ADD COLUMN "first_name" text;--> statement-breakpoint
ALTER TABLE "students" ADD COLUMN "middle_name" text;--> statement-breakpoint
ALTER TABLE "students" ADD COLUMN "surname" text;--> statement-breakpoint
ALTER TABLE "students" ADD COLUMN "admission_date" text;--> statement-breakpoint
ALTER TABLE "students" ADD COLUMN "academic_starting_year" text;--> statement-breakpoint
ALTER TABLE "students" ADD COLUMN "photo_url" text;--> statement-breakpoint
ALTER TABLE "students" ADD COLUMN "section_category" text DEFAULT 'Secondary' NOT NULL;--> statement-breakpoint
ALTER TABLE "students" ADD COLUMN "grade_level" text DEFAULT 'Grade 10' NOT NULL;--> statement-breakpoint
ALTER TABLE "students" ADD COLUMN "stream" text DEFAULT 'Stream A' NOT NULL;--> statement-breakpoint
ALTER TABLE "auth_credentials" ADD CONSTRAINT "auth_credentials_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_configurations" ADD CONSTRAINT "school_configurations_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_class_transfers" ADD CONSTRAINT "student_class_transfers_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_class_transfers" ADD CONSTRAINT "student_class_transfers_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_tenants" ADD CONSTRAINT "user_tenants_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_tenants" ADD CONSTRAINT "user_tenants_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_tenants" ADD CONSTRAINT "user_tenants_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cred_user_idx" ON "auth_credentials" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "school_config_school_idx" ON "school_configurations" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "transfer_school_student_idx" ON "student_class_transfers" USING btree ("school_id","student_id");--> statement-breakpoint
CREATE INDEX "sess_user_idx" ON "user_sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sess_school_idx" ON "user_sessions" USING btree ("school_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sess_token_idx" ON "user_sessions" USING btree ("session_token");--> statement-breakpoint
CREATE INDEX "user_tenant_user_idx" ON "user_tenants" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "user_tenant_school_idx" ON "user_tenants" USING btree ("school_id");--> statement-breakpoint
CREATE UNIQUE INDEX "user_school_binding_idx" ON "user_tenants" USING btree ("user_id","school_id");--> statement-breakpoint
ALTER TABLE "parents_guardians" ADD CONSTRAINT "parents_guardians_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "school_status_idx" ON "schools" USING btree ("status");--> statement-breakpoint
CREATE INDEX "student_section_idx" ON "students" USING btree ("school_id","section_category");