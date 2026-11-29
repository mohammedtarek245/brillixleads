import type { Grade, Settings, Warmth } from "./types";

/* ── warmth ────────────────────────────────────────────────────── */

export interface WarmthMeta {
  key: Warmth;
  label: string;
  /** what the user does next, straight from the spec table */
  nextStep: string;
  /** follow-up window in days, null when there is none */
  followUpDays: number | null;
  /** warmth stages in the funnel, in order; exits sit outside it */
  inFunnel: boolean;
  tone: "neutral" | "accent" | "ok" | "warn" | "bad";
}

export const WARMTH: WarmthMeta[] = [
  {
    key: "cold",
    label: "Cold",
    nextStep: "Send the first email",
    followUpDays: null,
    inFunnel: true,
    tone: "neutral",
  },
  {
    key: "contacted",
    label: "Contacted",
    nextStep: "Up to 3 follow-ups",
    followUpDays: 4,
    inFunnel: true,
    tone: "neutral",
  },
  {
    key: "engaged",
    label: "Engaged",
    nextStep: "Answer within one working day",
    followUpDays: 1,
    inFunnel: true,
    tone: "accent",
  },
  {
    key: "warm",
    label: "Warm",
    nextStep: "Propose meeting times",
    followUpDays: 2,
    inFunnel: true,
    tone: "accent",
  },
  {
    key: "hot",
    label: "Hot",
    nextStep: "Run the meeting, then tick the checklist",
    followUpDays: null,
    inFunnel: true,
    tone: "ok",
  },
  {
    key: "nurture",
    label: "Nurture",
    nextStep: "Contact again on the date set",
    followUpDays: 90,
    inFunnel: false,
    tone: "warn",
  },
  {
    key: "not_interested",
    label: "Not interested",
    nextStep: "None",
    followUpDays: null,
    inFunnel: false,
    tone: "neutral",
  },
  {
    key: "opted_out",
    label: "Opted out",
    nextStep: "Never contact again",
    followUpDays: null,
    inFunnel: false,
    tone: "bad",
  },
];

export const warmthMeta = (key: Warmth): WarmthMeta =>
  WARMTH.find((w) => w.key === key) ?? WARMTH[0];

export const FUNNEL_ORDER: Warmth[] = WARMTH.filter((w) => w.inFunnel).map(
  (w) => w.key,
);

/** Warmth stages the user can click to, in order. Opt-out is final and is
 *  confirmed separately, so it is not offered as a plain next stage. */
export const WARMTH_SELECTABLE: Warmth[] = [
  "cold",
  "contacted",
  "engaged",
  "warm",
  "hot",
  "nurture",
  "not_interested",
];

/** A Warm lead with no activity for this long drops back to Engaged. */
export const COOLING_DAYS = 21;
/** The dashboard flags a Warm lead this quiet before it actually cools. */
export const GOING_COLD_DAYS = 14;

/* ── grades ────────────────────────────────────────────────────── */

export interface GradeMeta {
  key: Grade;
  min: number;
  label: string;
  action: string;
}

export const GRADES: GradeMeta[] = [
  { key: "A", min: 70, label: "A", action: "Contact this week" },
  { key: "B", min: 50, label: "B", action: "Contact after the A list" },
  { key: "C", min: 30, label: "C", action: "Keep, enrich again later" },
  { key: "D", min: 0, label: "D", action: "Hidden by default" },
];

export const gradeFor = (score: number): Grade =>
  (GRADES.find((g) => score >= g.min) ?? GRADES[GRADES.length - 1]).key;

export const gradeMeta = (key: Grade): GradeMeta =>
  GRADES.find((g) => g.key === key) ?? GRADES[GRADES.length - 1];

/* ── lifecycle ─────────────────────────────────────────────────── */

/** The four automatic steps Brillix performs on its own, then the warmth
 *  stages the user clicks through. Drawn as one line on the lead page. */
export const LIFECYCLE_AUTOMATIC = [
  { key: "scraped", label: "Scraped" },
  { key: "stored", label: "Deduped" },
  { key: "enriched", label: "Enriched" },
  { key: "graded", label: "Graded" },
] as const;

export const LIFECYCLE_MANUAL = [
  { key: "cold", label: "Cold" },
  { key: "contacted", label: "Contacted" },
  { key: "engaged", label: "Engaged" },
  { key: "warm", label: "Warm" },
  { key: "hot", label: "Hot" },
  { key: "won", label: "Won" },
] as const;

/* ── sales-qualified checklist ─────────────────────────────────── */

export const QUALIFIED_ITEMS = [
  {
    key: "need" as const,
    label: "Need",
    detail:
      "Has a billing problem: denials, slow payment, staff turnover, or a new practice with no setup",
  },
  {
    key: "authority" as const,
    label: "Authority",
    detail: "The person talking can decide, or has named who does",
  },
  {
    key: "budget" as const,
    label: "Budget",
    detail: "Open to paying a percentage of collections or a monthly fee",
  },
  {
    key: "timing" as const,
    label: "Timing",
    detail: "Willing to change within about 90 days",
  },
];

/** Three of four ticked makes the lead sales-qualified. */
export const QUALIFIED_THRESHOLD = 3;

/* ── taxonomy reference ────────────────────────────────────────── */

export const SPECIALTY_OPTIONS = [
  "Neurology",
  "Orthopaedic Surgery",
  "Cardiology",
  "Gastroenterology",
  "Pain Medicine",
  "Dermatology",
  "Urology",
  "Ophthalmology",
  "Internal Medicine",
  "Family Medicine",
  "Podiatry",
  "Physical Therapy",
  "Obstetrics & Gynecology",
  "Psychiatry",
];

export const STATE_OPTIONS = [
  "FL",
  "GA",
  "TX",
  "NC",
  "SC",
  "TN",
  "AZ",
  "NV",
  "OH",
  "PA",
];

/** Matched on taxonomy code: never a billing-services buyer. */
export const DISQUALIFYING_TAXONOMIES = [
  "282N00000X", // General acute care hospital
  "291U00000X", // Clinical medical laboratory
  "333600000X", // Pharmacy
  "332B00000X", // Durable medical equipment & supplies
  "3416L0300X", // Ambulance, land transport
];

export const DEFAULT_SETTINGS: Settings = {
  targetSpecialties: [
    "Neurology",
    "Orthopaedic Surgery",
    "Cardiology",
    "Gastroenterology",
    "Pain Medicine",
  ],
  nearbySpecialties: [
    "Dermatology",
    "Internal Medicine",
    "Family Medicine",
    "Podiatry",
    "Urology",
  ],
  targetStates: ["FL"],
  points: {
    orgNpi: 20,
    individualInGroup: 10,
    soloIndividual: 5,
    targetSpecialty: 25,
    nearbySpecialty: 10,
    size2to20: 15,
    size21to50: 8,
    recentlyEnumerated: 10,
    targetState: 10,
    emailOnDomain: 10,
    phoneOnly: 5,
    decisionMaker: 10,
  },
  tavilyMonthlyCap: 1000,
  disqualifyingTaxonomies: DISQUALIFYING_TAXONOMIES,
};

/** Enrichment stops here, leaving a margin for manual checks. */
export const TAVILY_STOP_AT = 950;

/* ── CSV import ────────────────────────────────────────────────── */

export const IMPORT_FIELDS = [
  { key: "npi", label: "NPI", note: "10 digits and a valid check digit" },
  { key: "name", label: "Name or organisation", note: "Required unless NPI is present" },
  { key: "email", label: "Email", note: "Valid format; MX checked during enrichment" },
  { key: "phone", label: "Phone", note: "Format only" },
  { key: "website", label: "Website", note: "Cleaned to its domain" },
  { key: "address", label: "Address", note: "" },
  { key: "city", label: "City", note: "" },
  { key: "state", label: "State", note: "2-letter" },
  { key: "zip", label: "ZIP", note: "5-digit" },
  { key: "specialty", label: "Specialty", note: "Matched to taxonomy names" },
  { key: "warmth", label: "Warmth", note: "One of the warmth stages" },
  { key: "opted_out", label: "Opted out", note: "yes or no" },
  { key: "notes", label: "Notes", note: "Added to the lead's timeline" },
  { key: "brillix_id", label: "Brillix ID", note: "Matches an existing lead" },
  { key: "ignore", label: "— ignore this column —", note: "" },
];

/* ── CSV export presets ────────────────────────────────────────── */

export const EXPORT_COLUMNS: { key: string; label: string }[] = [
  { key: "name", label: "Name" },
  { key: "decisionMaker", label: "Decision maker" },
  { key: "decisionMakerTitle", label: "Title" },
  { key: "email", label: "Email" },
  { key: "phone", label: "Phone" },
  { key: "website", label: "Website" },
  { key: "city", label: "City" },
  { key: "state", label: "State" },
  { key: "grade", label: "Grade" },
  { key: "warmth", label: "Warmth" },
  { key: "npi", label: "NPI" },
  { key: "kind", label: "Kind" },
  { key: "specialty", label: "Specialty" },
  { key: "zip", label: "ZIP" },
  { key: "providerCount", label: "Providers" },
  { key: "fitScore", label: "Fit score" },
  { key: "qualified", label: "Sales-qualified" },
  { key: "nextFollowUp", label: "Next follow-up" },
  { key: "emailConfidence", label: "Email confidence" },
  { key: "enumeratedAt", label: "Enumerated" },
  { key: "brillixId", label: "Brillix ID" },
];

export const EXPORT_PRESETS: Record<"outreach" | "full", string[]> = {
  outreach: [
    "name",
    "decisionMaker",
    "decisionMakerTitle",
    "email",
    "phone",
    "website",
    "city",
    "state",
    "grade",
    "warmth",
    "brillixId",
  ],
  full: EXPORT_COLUMNS.map((c) => c.key),
};
