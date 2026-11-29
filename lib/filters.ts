import { QUALIFIED_THRESHOLD } from "./constants";
import type { Grade, Lead, LeadFilters, Warmth } from "./types";

/**
 * Filters live in the URL, so a filtered list can be bookmarked and shared.
 * parse() reads Next's searchParams; toQuery() writes them back. Both sides
 * use the same key names, which are also what an export logs.
 */

export const EMPTY_FILTERS: LeadFilters = {
  grade: [],
  warmth: [],
  qualified: "any",
  specialty: null,
  state: null,
  hasEmail: "any",
  sourceId: null,
  showDisqualified: false,
  q: null,
  sort: "score_desc",
};

type RawParams = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined): string | null =>
  Array.isArray(v) ? (v[0] ?? null) : (v ?? null);

const many = (v: string | string[] | undefined): string[] => {
  if (!v) return [];
  const list = Array.isArray(v) ? v : [v];
  return list.flatMap((item) => item.split(",")).filter(Boolean);
};

export function parseFilters(params: RawParams): LeadFilters {
  const qualified = one(params.qualified);
  const hasEmail = one(params.hasEmail);
  return {
    grade: many(params.grade).filter((g): g is Grade =>
      ["A", "B", "C", "D"].includes(g),
    ),
    warmth: many(params.warmth) as Warmth[],
    qualified: qualified === "yes" || qualified === "no" ? qualified : "any",
    specialty: one(params.specialty),
    state: one(params.state),
    hasEmail: hasEmail === "yes" || hasEmail === "no" ? hasEmail : "any",
    sourceId: one(params.source),
    showDisqualified: one(params.disqualified) === "1",
    q: one(params.q),
    sort: one(params.sort) ?? "score_desc",
  };
}

export function toQuery(f: LeadFilters): string {
  const p = new URLSearchParams();
  if (f.grade.length) p.set("grade", f.grade.join(","));
  if (f.warmth.length) p.set("warmth", f.warmth.join(","));
  if (f.qualified !== "any") p.set("qualified", f.qualified);
  if (f.specialty) p.set("specialty", f.specialty);
  if (f.state) p.set("state", f.state);
  if (f.hasEmail !== "any") p.set("hasEmail", f.hasEmail);
  if (f.sourceId) p.set("source", f.sourceId);
  if (f.showDisqualified) p.set("disqualified", "1");
  if (f.q) p.set("q", f.q);
  if (f.sort !== "score_desc") p.set("sort", f.sort);
  const s = p.toString();
  return s ? `?${s}` : "";
}

export const isSalesQualified = (lead: Lead): boolean =>
  Object.values(lead.qualified).filter(Boolean).length >= QUALIFIED_THRESHOLD;

export function activeFilterCount(f: LeadFilters): number {
  let n = 0;
  if (f.grade.length) n++;
  if (f.warmth.length) n++;
  if (f.qualified !== "any") n++;
  if (f.specialty) n++;
  if (f.state) n++;
  if (f.hasEmail !== "any") n++;
  if (f.sourceId) n++;
  if (f.showDisqualified) n++;
  if (f.q) n++;
  return n;
}

/** The in-memory twin of the WHERE clause in lib/data/pg.ts. Nothing in the
 *  app calls it now that Postgres does the filtering, but it is the readable
 *  statement of the rules the SQL has to match, and what a test would check
 *  that SQL against. */
export function applyFilters(leads: Lead[], f: LeadFilters): Lead[] {
  const out = leads.filter((lead) => {
    if (lead.warmth === "opted_out" && !f.warmth.includes("opted_out")) {
      // Opted-out leads never appear in a work list unless asked for.
      return false;
    }
    if (lead.disqualifiedReason && !f.showDisqualified) return false;
    // Grade D is hidden by default; ticking the D chip asks for it.
    if (!f.grade.length && lead.grade === "D") return false;
    if (f.grade.length && !f.grade.includes(lead.grade)) return false;
    if (f.warmth.length && !f.warmth.includes(lead.warmth)) return false;
    if (f.qualified !== "any") {
      const q = isSalesQualified(lead);
      if (f.qualified === "yes" && !q) return false;
      if (f.qualified === "no" && q) return false;
    }
    if (f.specialty && lead.specialty !== f.specialty) return false;
    if (f.state && lead.address.state !== f.state) return false;
    if (f.hasEmail === "yes" && !lead.email) return false;
    if (f.hasEmail === "no" && lead.email) return false;
    if (f.sourceId && lead.sourceId !== f.sourceId) return false;
    if (f.q) {
      const needle = f.q.toLowerCase();
      const hay = [
        lead.name,
        lead.npi,
        lead.specialty,
        lead.address.city,
        lead.email ?? "",
        lead.decisionMaker?.name ?? "",
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    return true;
  });

  return sortLeads(out, f.sort);
}

export function sortLeads(leads: Lead[], sort: string): Lead[] {
  const copy = [...leads];
  switch (sort) {
    case "score_asc":
      return copy.sort((a, b) => a.fitScore - b.fitScore);
    case "name_asc":
      return copy.sort((a, b) => a.name.localeCompare(b.name));
    case "followup_asc":
      return copy.sort((a, b) => {
        if (!a.nextFollowUp) return 1;
        if (!b.nextFollowUp) return -1;
        return a.nextFollowUp.localeCompare(b.nextFollowUp);
      });
    case "newest":
      return copy.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    case "score_desc":
    default:
      return copy.sort(
        (a, b) => b.fitScore - a.fitScore || a.name.localeCompare(b.name),
      );
  }
}

export const SORT_OPTIONS = [
  { key: "score_desc", label: "Fit score, high to low" },
  { key: "score_asc", label: "Fit score, low to high" },
  { key: "followup_asc", label: "Follow-up due first" },
  { key: "name_asc", label: "Name A–Z" },
  { key: "newest", label: "Newest first" },
];
