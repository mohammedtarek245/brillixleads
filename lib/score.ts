import { gradeFor } from "./constants";
import type { Grade, Lead, ScorePoint, Settings } from "./types";

/**
 * Fit score. One pure function, so the number on the Leads table, the
 * breakdown on the lead page and the worker's recalculation after a scrape
 * can never disagree with each other.
 *
 * Within a group only the highest row counts (spec: provider type, specialty,
 * size and contact each cap at their best row), which is what keeps the
 * maximum at 100.
 */

export type ScorableLead = Pick<
  Lead,
  | "kind"
  | "specialty"
  | "taxonomyCode"
  | "address"
  | "phone"
  | "email"
  | "website"
  | "decisionMaker"
  | "providerCount"
  | "enumeratedAt"
>;

export interface ScoreResult {
  score: number;
  grade: Grade;
  points: ScorePoint[];
  /** every group, including the ones that scored nothing, for the breakdown */
  misses: ScorePoint[];
}

const monthsSince = (iso: string, now: Date): number => {
  const then = new Date(iso);
  return (
    (now.getFullYear() - then.getFullYear()) * 12 +
    (now.getMonth() - then.getMonth())
  );
};

/** An email on the practice's own domain, as opposed to Gmail or Yahoo. */
export const isEmailOnOwnDomain = (
  email: string | null,
  website: string | null,
): boolean => {
  if (!email) return false;
  const domain = email.split("@")[1]?.toLowerCase();
  if (!domain) return false;
  const free = [
    "gmail.com",
    "yahoo.com",
    "hotmail.com",
    "outlook.com",
    "aol.com",
    "icloud.com",
  ];
  if (free.includes(domain)) return false;
  if (!website) return true;
  const host = website
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0]
    .toLowerCase();
  return host.endsWith(domain) || domain.endsWith(host);
};

export function scoreLead(
  lead: ScorableLead,
  settings: Settings,
  now: Date = new Date(),
): ScoreResult {
  const p = settings.points;
  const hit: ScorePoint[] = [];
  const miss: ScorePoint[] = [];

  const group = (
    key: string,
    rows: { label: string; points: number; when: boolean }[],
  ) => {
    const won = rows
      .filter((r) => r.when)
      .sort((a, b) => b.points - a.points)[0];
    if (won) {
      hit.push({ group: key, label: won.label, points: won.points });
    } else {
      miss.push({ group: key, label: rows[0].label, points: 0 });
    }
  };

  const inGroup = (lead.providerCount ?? 1) > 1;

  group("provider_type", [
    {
      label: "Organisation NPI (NPI-2)",
      points: p.orgNpi,
      when: lead.kind === "org",
    },
    {
      label: "Individual NPI inside a group",
      points: p.individualInGroup,
      when: lead.kind === "individual" && inGroup,
    },
    {
      label: "Solo individual NPI",
      points: p.soloIndividual,
      when: lead.kind === "individual" && !inGroup,
    },
  ]);

  group("specialty", [
    {
      label: `Target specialty (${lead.specialty})`,
      points: p.targetSpecialty,
      when: settings.targetSpecialties.includes(lead.specialty),
    },
    {
      label: `Nearby specialty (${lead.specialty})`,
      points: p.nearbySpecialty,
      when: settings.nearbySpecialties.includes(lead.specialty),
    },
  ]);

  const count = lead.providerCount ?? 0;
  group("size", [
    {
      label: "2 to 20 providers at the address",
      points: p.size2to20,
      when: count >= 2 && count <= 20,
    },
    {
      label: "21 to 50 providers",
      points: p.size21to50,
      when: count >= 21 && count <= 50,
    },
  ]);

  group("recency", [
    {
      label: "Enumerated in the last 24 months",
      points: p.recentlyEnumerated,
      when: monthsSince(lead.enumeratedAt, now) <= 24,
    },
  ]);

  group("state", [
    {
      label: `In a target state (${lead.address.state})`,
      points: p.targetState,
      when: settings.targetStates.includes(lead.address.state),
    },
  ]);

  group("contact", [
    {
      label: "Email found at the practice's domain",
      points: p.emailOnDomain,
      when: isEmailOnOwnDomain(lead.email, lead.website),
    },
    {
      label: "Phone only, no email",
      points: p.phoneOnly,
      when: !lead.email && Boolean(lead.phone),
    },
  ]);

  group("decision_maker", [
    {
      label: "Decision maker identified",
      points: p.decisionMaker,
      when: Boolean(lead.decisionMaker),
    },
  ]);

  const score = Math.min(
    100,
    hit.reduce((sum, row) => sum + row.points, 0),
  );

  return { score, grade: gradeFor(score), points: hit, misses: miss };
}

/** Disqualified whatever the score. Taxonomy is automatic; the rest are
 *  marked by the user or confirmed from the website. */
export function taxonomyDisqualifier(
  lead: Pick<Lead, "taxonomyCode">,
  settings: Settings,
): string | null {
  return settings.disqualifyingTaxonomies.includes(lead.taxonomyCode)
    ? "Taxonomy is a hospital, lab, pharmacy, equipment supplier or ambulance service"
    : null;
}
