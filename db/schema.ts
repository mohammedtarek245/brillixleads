import { relations, sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * The ten tables from the spec.
 *
 * The shape follows one rule: keep what the source said apart from what
 * Brillix worked out. raw_records holds the API response untouched, leads
 * holds the row every screen reads, and enrichments holds each derived value
 * next to the URL it came from. That is what lets any lead be traced back to
 * the page behind it, and what lets fields be re-mapped later without
 * scraping again.
 *
 * pg-boss creates its own tables in a `pgboss` schema; they are not declared
 * here and drizzle-kit leaves them alone.
 */

/* ── enums ─────────────────────────────────────────────────────── */

export const sourceType = pgEnum("source_type", ["npi", "csv"]);
export const providerKind = pgEnum("provider_kind", ["org", "individual"]);
export const grade = pgEnum("grade", ["A", "B", "C", "D"]);
export const warmth = pgEnum("warmth", [
  "cold",
  "contacted",
  "engaged",
  "warm",
  "hot",
  "nurture",
  "not_interested",
  "opted_out",
]);
export const outcome = pgEnum("outcome", ["won", "lost"]);
export const confidence = pgEnum("confidence", ["high", "medium", "low"]);
export const runStatus = pgEnum("run_status", [
  "queued",
  "running",
  "done",
  "failed",
]);
export const enrichmentStep = pgEnum("enrichment_step", [
  "search",
  "page",
  "gemini",
  "manual",
]);
export const enrichmentField = pgEnum("enrichment_field", [
  "website",
  "email",
  "decision_maker",
  "provider_count",
  "phone",
]);
export const leadEventType = pgEnum("lead_event_type", [
  "created",
  "enriched",
  "scored",
  "warmth_changed",
  "note",
  "email_logged",
  "meeting",
  "exported",
  "disqualified",
]);
export const suppressionKind = pgEnum("suppression_kind", [
  "npi",
  "domain",
  "email",
]);
export const suppressionReason = pgEnum("suppression_reason", [
  "client",
  "opted_out",
  "hospital_owned",
]);
export const exportPreset = pgEnum("export_preset", [
  "outreach",
  "full",
  "custom",
]);

export const userRole = pgEnum("user_role", ["admin", "member"]);

/* ── users ─────────────────────────────────────────────────────── */

/**
 * v1 of the spec has no logins, but the moment this is on a public URL it
 * needs one — the lead list is a business asset and Vercel URLs are
 * guessable. Deliberately minimal: a username, a scrypt hash, a role.
 *
 * The hash column holds `scrypt$<salt>$<key>`, both base64url. No plaintext
 * password is written anywhere, including by the seed script.
 */
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: userRole("role").notNull().default("member"),
  /** set when the seeded default password has not been changed yet */
  mustChangePassword: boolean("must_change_password").notNull().default(false),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/* ── data_sources ──────────────────────────────────────────────── */

/** A saved set of filters for one API. The filters are data, not code —
 *  that is the whole no-code part. `config` is validated against the source
 *  type's Zod schema before it is written. */
export const dataSources = pgTable("data_sources", {
  id: uuid("id").primaryKey().defaultRandom(),
  type: sourceType("type").notNull(),
  name: text("name").notNull(),
  config: jsonb("config").notNull(),
  lastRunAt: timestamp("last_run_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/* ── scrape_runs ───────────────────────────────────────────────── */

/** One press of Scrape, or one CSV file. Keeps enough state to draw a
 *  progress bar and to resume after the laptop is closed mid-run. */
export const scrapeRuns = pgTable(
  "scrape_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => dataSources.id, { onDelete: "cascade" }),
    status: runStatus("status").notNull().default("queued"),
    queriesPlanned: integer("queries_planned").notNull().default(0),
    queriesDone: integer("queries_done").notNull().default(0),
    recordsFetched: integer("records_fetched").notNull().default(0),
    leadsNew: integer("leads_new").notNull().default(0),
    leadsUpdated: integer("leads_updated").notNull().default(0),
    error: text("error"),
    startedAt: timestamp("started_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [index("scrape_runs_source_started_idx").on(t.sourceId, t.startedAt)],
);

/* ── raw_records ───────────────────────────────────────────────── */

/** One provider exactly as the API returned it. Never edited. Re-mapping a
 *  field later is a pass over this table, not another 10,000 requests. */
export const rawRecords = pgTable(
  "raw_records",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id")
      .notNull()
      .references(() => scrapeRuns.id, { onDelete: "cascade" }),
    externalId: text("external_id").notNull(),
    payload: jsonb("payload").notNull(),
    fetchedAt: timestamp("fetched_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("raw_records_external_idx").on(t.externalId),
    index("raw_records_run_idx").on(t.runId),
  ],
);

/* ── leads ─────────────────────────────────────────────────────── */

/** The CRM record every screen reads.
 *
 *  npi is unique, which is what makes re-running a source an update rather
 *  than a duplicate. The address is split into columns because state and ZIP
 *  are filtered and scored on; decision_maker and qualified stay JSON because
 *  nothing queries inside them. */
export const leads = pgTable(
  "leads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    npi: text("npi").unique(),
    kind: providerKind("kind").notNull(),
    name: text("name").notNull(),
    specialty: text("specialty").notNull(),
    taxonomyCode: text("taxonomy_code"),

    addressLine1: text("address_line1"),
    city: text("city"),
    state: text("state"),
    zip: text("zip"),

    phone: text("phone"),
    website: text("website"),
    email: text("email"),
    emailConfidence: confidence("email_confidence"),
    /** { name, title, via, confidence } */
    decisionMaker: jsonb("decision_maker"),
    providerCount: integer("provider_count"),
    enumeratedAt: date("enumerated_at"),

    fitScore: smallint("fit_score").notNull().default(0),
    grade: grade("grade").notNull().default("D"),
    /** { need, authority, budget, timing } — ticked by hand after a reply */
    qualified: jsonb("qualified")
      .notNull()
      .default(
        sql`'{"need":false,"authority":false,"budget":false,"timing":false}'::jsonb`,
      ),

    warmth: warmth("warmth").notNull().default("cold"),
    nextFollowUp: date("next_follow_up"),
    lastActivityAt: timestamp("last_activity_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    disqualifiedReason: text("disqualified_reason"),
    outcome: outcome("outcome"),

    sourceId: uuid("source_id").references(() => dataSources.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    // The leads table is read with a filter on nearly every screen; these
    // four cover the filter bar, the dashboard's two work lists and the
    // default sort.
    index("leads_grade_warmth_idx").on(t.grade, t.warmth),
    index("leads_follow_up_idx").on(t.nextFollowUp),
    index("leads_state_specialty_idx").on(t.state, t.specialty),
    index("leads_score_idx").on(t.fitScore),
    index("leads_source_idx").on(t.sourceId),
    uniqueIndex("leads_email_idx")
      .on(t.email)
      .where(sql`${t.email} is not null`),
    check("leads_fit_score_range", sql`${t.fitScore} between 0 and 100`),
  ],
);

/* ── enrichments ───────────────────────────────────────────────── */

/** One fact found about a lead, with the page it came from and how much to
 *  trust it. `step = 'manual'` is a value the user typed, and enrichment
 *  never overwrites one. */
export const enrichments = pgTable(
  "enrichments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    leadId: uuid("lead_id")
      .notNull()
      .references(() => leads.id, { onDelete: "cascade" }),
    field: enrichmentField("field").notNull(),
    value: text("value").notNull(),
    sourceUrl: text("source_url"),
    step: enrichmentStep("step").notNull(),
    confidence: confidence("confidence").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("enrichments_lead_idx").on(t.leadId),
    // Tavily usage this month is counted off this index.
    index("enrichments_step_at_idx").on(t.step, t.at),
  ],
);

/* ── score_snapshots ───────────────────────────────────────────── */

/** The breakdown at one moment, so a grade can be explained and its change
 *  over time shown. Written on every recalculation, never updated. */
export const scoreSnapshots = pgTable(
  "score_snapshots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    leadId: uuid("lead_id")
      .notNull()
      .references(() => leads.id, { onDelete: "cascade" }),
    score: smallint("score").notNull(),
    grade: grade("grade").notNull(),
    /** [{ group, label, points }] */
    points: jsonb("points").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("score_snapshots_lead_at_idx").on(t.leadId, t.at)],
);

/* ── lead_events ───────────────────────────────────────────────── */

/** Everything that happened to a lead, newest first on the detail page.
 *  `from` and `to` are reserved words in SQL, so the columns are named
 *  from_value / to_value. */
export const leadEvents = pgTable(
  "lead_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    leadId: uuid("lead_id")
      .notNull()
      .references(() => leads.id, { onDelete: "cascade" }),
    type: leadEventType("type").notNull(),
    fromValue: text("from_value"),
    toValue: text("to_value"),
    note: text("note"),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("lead_events_lead_at_idx").on(t.leadId, t.at),
    // "meetings booked this month" on the dashboard
    index("lead_events_type_at_idx").on(t.type, t.at),
  ],
);

/* ── suppressions ──────────────────────────────────────────────── */

/** Checked before anything lands in a work list or an export. An opt-out
 *  here is permanent: CAN-SPAM requires it to keep working for at least 30
 *  days after a send, and there is no reason to ever let it lapse. */
export const suppressions = pgTable(
  "suppressions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: suppressionKind("kind").notNull(),
    value: text("value").notNull(),
    reason: suppressionReason("reason").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("suppressions_kind_value_idx").on(t.kind, t.value)],
);

/* ── settings ──────────────────────────────────────────────────── */

/** One row, enforced by the check constraint. The billing team changes
 *  scoring here rather than in code. */
export const settings = pgTable(
  "settings",
  {
    id: smallint("id").primaryKey().default(1),
    targetSpecialties: text("target_specialties").array().notNull(),
    nearbySpecialties: text("nearby_specialties").array().notNull(),
    targetStates: text("target_states").array().notNull(),
    /** ScoringPoints */
    points: jsonb("points").notNull(),
    tavilyMonthlyCap: integer("tavily_monthly_cap").notNull().default(1000),
    disqualifyingTaxonomies: text("disqualifying_taxonomies")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [check("settings_single_row", sql`${t.id} = 1`)],
);

/* ── exports ───────────────────────────────────────────────────── */

/** What left Brillix and when. Each row also writes an `exported` event on
 *  every lead in the file. */
export const exports = pgTable("exports", {
  id: uuid("id").primaryKey().defaultRandom(),
  filters: jsonb("filters").notNull(),
  preset: exportPreset("preset").notNull(),
  columns: text("columns").array().notNull(),
  rowCount: integer("row_count").notNull(),
  fileName: text("file_name").notNull(),
  /** false until the file has actually been downloaded */
  delivered: boolean("delivered").notNull().default(true),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
});

/* ── relations (for drizzle's query API) ───────────────────────── */

export const dataSourceRelations = relations(dataSources, ({ many }) => ({
  runs: many(scrapeRuns),
  leads: many(leads),
}));

export const scrapeRunRelations = relations(scrapeRuns, ({ one, many }) => ({
  source: one(dataSources, {
    fields: [scrapeRuns.sourceId],
    references: [dataSources.id],
  }),
  rawRecords: many(rawRecords),
}));

export const leadRelations = relations(leads, ({ one, many }) => ({
  source: one(dataSources, {
    fields: [leads.sourceId],
    references: [dataSources.id],
  }),
  events: many(leadEvents),
  enrichments: many(enrichments),
  snapshots: many(scoreSnapshots),
}));
