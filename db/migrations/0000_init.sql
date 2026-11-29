CREATE TYPE "public"."confidence" AS ENUM('high', 'medium', 'low');--> statement-breakpoint
CREATE TYPE "public"."enrichment_field" AS ENUM('website', 'email', 'decision_maker', 'provider_count', 'phone');--> statement-breakpoint
CREATE TYPE "public"."enrichment_step" AS ENUM('search', 'page', 'gemini', 'manual');--> statement-breakpoint
CREATE TYPE "public"."export_preset" AS ENUM('outreach', 'full', 'custom');--> statement-breakpoint
CREATE TYPE "public"."grade" AS ENUM('A', 'B', 'C', 'D');--> statement-breakpoint
CREATE TYPE "public"."lead_event_type" AS ENUM('created', 'enriched', 'scored', 'warmth_changed', 'note', 'email_logged', 'meeting', 'exported', 'disqualified');--> statement-breakpoint
CREATE TYPE "public"."outcome" AS ENUM('won', 'lost');--> statement-breakpoint
CREATE TYPE "public"."provider_kind" AS ENUM('org', 'individual');--> statement-breakpoint
CREATE TYPE "public"."run_status" AS ENUM('queued', 'running', 'done', 'failed');--> statement-breakpoint
CREATE TYPE "public"."source_type" AS ENUM('npi', 'csv');--> statement-breakpoint
CREATE TYPE "public"."suppression_kind" AS ENUM('npi', 'domain', 'email');--> statement-breakpoint
CREATE TYPE "public"."suppression_reason" AS ENUM('client', 'opted_out', 'hospital_owned');--> statement-breakpoint
CREATE TYPE "public"."warmth" AS ENUM('cold', 'contacted', 'engaged', 'warm', 'hot', 'nurture', 'not_interested', 'opted_out');--> statement-breakpoint
CREATE TABLE "data_sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"type" "source_type" NOT NULL,
	"name" text NOT NULL,
	"config" jsonb NOT NULL,
	"last_run_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "enrichments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lead_id" uuid NOT NULL,
	"field" "enrichment_field" NOT NULL,
	"value" text NOT NULL,
	"source_url" text,
	"step" "enrichment_step" NOT NULL,
	"confidence" "confidence" NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "exports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"filters" jsonb NOT NULL,
	"preset" "export_preset" NOT NULL,
	"columns" text[] NOT NULL,
	"row_count" integer NOT NULL,
	"file_name" text NOT NULL,
	"delivered" boolean DEFAULT true NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lead_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lead_id" uuid NOT NULL,
	"type" "lead_event_type" NOT NULL,
	"from_value" text,
	"to_value" text,
	"note" text,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "leads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"npi" text,
	"kind" "provider_kind" NOT NULL,
	"name" text NOT NULL,
	"specialty" text NOT NULL,
	"taxonomy_code" text,
	"address_line1" text,
	"city" text,
	"state" text,
	"zip" text,
	"phone" text,
	"website" text,
	"email" text,
	"email_confidence" "confidence",
	"decision_maker" jsonb,
	"provider_count" integer,
	"enumerated_at" date,
	"fit_score" smallint DEFAULT 0 NOT NULL,
	"grade" "grade" DEFAULT 'D' NOT NULL,
	"qualified" jsonb DEFAULT '{"need":false,"authority":false,"budget":false,"timing":false}'::jsonb NOT NULL,
	"warmth" "warmth" DEFAULT 'cold' NOT NULL,
	"next_follow_up" date,
	"last_activity_at" timestamp with time zone DEFAULT now() NOT NULL,
	"disqualified_reason" text,
	"outcome" "outcome",
	"source_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "leads_npi_unique" UNIQUE("npi"),
	CONSTRAINT "leads_fit_score_range" CHECK ("leads"."fit_score" between 0 and 100)
);
--> statement-breakpoint
CREATE TABLE "raw_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"external_id" text NOT NULL,
	"payload" jsonb NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "score_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lead_id" uuid NOT NULL,
	"score" smallint NOT NULL,
	"grade" "grade" NOT NULL,
	"points" jsonb NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scrape_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_id" uuid NOT NULL,
	"status" "run_status" DEFAULT 'queued' NOT NULL,
	"queries_planned" integer DEFAULT 0 NOT NULL,
	"queries_done" integer DEFAULT 0 NOT NULL,
	"records_fetched" integer DEFAULT 0 NOT NULL,
	"leads_new" integer DEFAULT 0 NOT NULL,
	"leads_updated" integer DEFAULT 0 NOT NULL,
	"error" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"target_specialties" text[] NOT NULL,
	"nearby_specialties" text[] NOT NULL,
	"target_states" text[] NOT NULL,
	"points" jsonb NOT NULL,
	"tavily_monthly_cap" integer DEFAULT 1000 NOT NULL,
	"disqualifying_taxonomies" text[] DEFAULT '{}'::text[] NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "settings_single_row" CHECK ("settings"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE "suppressions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "suppression_kind" NOT NULL,
	"value" text NOT NULL,
	"reason" "suppression_reason" NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "enrichments" ADD CONSTRAINT "enrichments_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_events" ADD CONSTRAINT "lead_events_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "raw_records" ADD CONSTRAINT "raw_records_run_id_scrape_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."scrape_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "score_snapshots" ADD CONSTRAINT "score_snapshots_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrape_runs" ADD CONSTRAINT "scrape_runs_source_id_data_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."data_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "enrichments_lead_idx" ON "enrichments" USING btree ("lead_id");--> statement-breakpoint
CREATE INDEX "enrichments_step_at_idx" ON "enrichments" USING btree ("step","at");--> statement-breakpoint
CREATE INDEX "lead_events_lead_at_idx" ON "lead_events" USING btree ("lead_id","at");--> statement-breakpoint
CREATE INDEX "lead_events_type_at_idx" ON "lead_events" USING btree ("type","at");--> statement-breakpoint
CREATE INDEX "leads_grade_warmth_idx" ON "leads" USING btree ("grade","warmth");--> statement-breakpoint
CREATE INDEX "leads_follow_up_idx" ON "leads" USING btree ("next_follow_up");--> statement-breakpoint
CREATE INDEX "leads_state_specialty_idx" ON "leads" USING btree ("state","specialty");--> statement-breakpoint
CREATE INDEX "leads_score_idx" ON "leads" USING btree ("fit_score");--> statement-breakpoint
CREATE INDEX "leads_source_idx" ON "leads" USING btree ("source_id");--> statement-breakpoint
CREATE UNIQUE INDEX "leads_email_idx" ON "leads" USING btree ("email") WHERE "leads"."email" is not null;--> statement-breakpoint
CREATE INDEX "raw_records_external_idx" ON "raw_records" USING btree ("external_id");--> statement-breakpoint
CREATE INDEX "raw_records_run_idx" ON "raw_records" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "score_snapshots_lead_at_idx" ON "score_snapshots" USING btree ("lead_id","at");--> statement-breakpoint
CREATE INDEX "scrape_runs_source_started_idx" ON "scrape_runs" USING btree ("source_id","started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "suppressions_kind_value_idx" ON "suppressions" USING btree ("kind","value");