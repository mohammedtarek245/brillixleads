/**
 * Domain types. These mirror the ten tables in the spec one-for-one, so a
 * Drizzle row can be returned from lib/data without reshaping. Anything the
 * screens need that is not a column (a lead's event list, a run's progress
 * percentage) is a separate type below, never smuggled onto the row.
 */

export type SourceType = "npi" | "csv";

export type ProviderKind = "org" | "individual";

export type Grade = "A" | "B" | "C" | "D";

export type Warmth =
  | "cold"
  | "contacted"
  | "engaged"
  | "warm"
  | "hot"
  | "nurture"
  | "not_interested"
  | "opted_out";

export type Outcome = "won" | "lost" | null;

export type EnrichmentStep = "search" | "page" | "gemini" | "manual";

export type Confidence = "high" | "medium" | "low";

export type RunStatus = "queued" | "running" | "done" | "failed";

export type LeadEventType =
  | "created"
  | "enriched"
  | "scored"
  | "warmth_changed"
  | "note"
  | "email_logged"
  | "meeting"
  | "exported"
  | "disqualified";

/* ── data_sources ──────────────────────────────────────────────── */

/** Filters for the NPI Registry source. Zod schema lives beside the
 *  source type in the worker; this is the shape the form produces. */
export interface NpiConfig {
  providerType: "org" | "individual" | "both";
  specialties: string[];
  states: string[];
  zipPrefixes: string[];
  addressType: "practice" | "mailing";
}

/** Column mapping for a CSV source, saved so next month's file needs no setup. */
export interface CsvConfig {
  fileName: string;
  delimiter: "," | ";";
  /** csv header → lead field, or "ignore" */
  mapping: Record<string, string>;
  duplicates: "fill" | "overwrite" | "skip";
}

export interface DataSource {
  id: string;
  type: SourceType;
  name: string;
  config: NpiConfig | CsvConfig;
  lastRunAt: string | null;
  /** denormalised for the list screen */
  recordsFetched: number;
  leadsTotal: number;
}

/* ── scrape_runs ───────────────────────────────────────────────── */

export interface ScrapeRun {
  id: string;
  sourceId: string;
  sourceName: string;
  status: RunStatus;
  queriesPlanned: number;
  queriesDone: number;
  recordsFetched: number;
  leadsNew: number;
  leadsUpdated: number;
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
}

/* ── leads ─────────────────────────────────────────────────────── */

export interface Address {
  line1: string;
  city: string;
  state: string;
  zip: string;
}

export interface DecisionMaker {
  name: string;
  title: string;
  /** "NPI authorized official" or the page it was read from */
  via: string;
  confidence: Confidence;
}

export interface SalesQualified {
  need: boolean;
  authority: boolean;
  budget: boolean;
  timing: boolean;
}

export interface Lead {
  id: string;
  npi: string;
  kind: ProviderKind;
  name: string;
  specialty: string;
  taxonomyCode: string;
  address: Address;
  phone: string | null;
  website: string | null;
  email: string | null;
  emailConfidence: Confidence | null;
  decisionMaker: DecisionMaker | null;
  /** individual NPIs sharing the organisation's practice address */
  providerCount: number | null;
  /** NPI enumeration date — a recent one means billing is being set up now */
  enumeratedAt: string;
  fitScore: number;
  grade: Grade;
  qualified: SalesQualified;
  warmth: Warmth;
  nextFollowUp: string | null;
  lastActivityAt: string;
  disqualifiedReason: string | null;
  outcome: Outcome;
  sourceId: string;
  createdAt: string;
}

/* ── enrichments ───────────────────────────────────────────────── */

export interface Enrichment {
  id: string;
  leadId: string;
  field: "website" | "email" | "decision_maker" | "provider_count" | "phone";
  value: string;
  sourceUrl: string | null;
  step: EnrichmentStep;
  confidence: Confidence;
  at: string;
}

/* ── score_snapshots ───────────────────────────────────────────── */

export interface ScorePoint {
  /** stable key, e.g. "provider_type" — one row per group in the spec */
  group: string;
  label: string;
  points: number;
}

export interface ScoreSnapshot {
  id: string;
  leadId: string;
  score: number;
  grade: Grade;
  points: ScorePoint[];
  at: string;
}

/* ── lead_events ───────────────────────────────────────────────── */

export interface LeadEvent {
  id: string;
  leadId: string;
  type: LeadEventType;
  from: string | null;
  to: string | null;
  note: string | null;
  at: string;
}

/* ── suppressions ──────────────────────────────────────────────── */

export interface Suppression {
  id: string;
  kind: "npi" | "domain" | "email";
  value: string;
  reason: "client" | "opted_out" | "hospital_owned";
  at: string;
}

/* ── settings ──────────────────────────────────────────────────── */

export interface ScoringPoints {
  orgNpi: number;
  individualInGroup: number;
  soloIndividual: number;
  targetSpecialty: number;
  nearbySpecialty: number;
  size2to20: number;
  size21to50: number;
  recentlyEnumerated: number;
  targetState: number;
  emailOnDomain: number;
  phoneOnly: number;
  decisionMaker: number;
}

export interface Settings {
  targetSpecialties: string[];
  nearbySpecialties: string[];
  targetStates: string[];
  points: ScoringPoints;
  tavilyMonthlyCap: number;
  /** taxonomy codes that disqualify whatever the score */
  disqualifyingTaxonomies: string[];
}

/* ── exports ───────────────────────────────────────────────────── */

export type ExportPreset = "outreach" | "full" | "custom";

export interface ExportRecord {
  id: string;
  filters: Record<string, string>;
  preset: ExportPreset;
  columns: string[];
  rowCount: number;
  fileName: string;
  at: string;
}

/* ── view models (not tables) ──────────────────────────────────── */

export interface LeadFilters {
  grade: Grade[];
  warmth: Warmth[];
  qualified: "any" | "yes" | "no";
  specialty: string | null;
  state: string | null;
  hasEmail: "any" | "yes" | "no";
  sourceId: string | null;
  showDisqualified: boolean;
  q: string | null;
  sort: string;
}

export interface DashboardSummary {
  totals: {
    leads: number;
    gradeA: number;
    engagedOrWarmer: number;
    meetingsThisMonth: number;
  };
  funnel: { warmth: Warmth; count: number }[];
  grades: { grade: Grade; count: number }[];
  dueToday: Lead[];
  goingCold: Lead[];
  recentRuns: ScrapeRun[];
  tavily: { used: number; cap: number; stopAt: number };
}

export interface LeadDetail {
  lead: Lead;
  source: DataSource | null;
  events: LeadEvent[];
  enrichments: Enrichment[];
  snapshot: ScoreSnapshot;
  previousSnapshot: ScoreSnapshot | null;
}
