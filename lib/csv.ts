import { EXPORT_COLUMNS } from "./constants";
import { isSalesQualified } from "./filters";
import type { Lead } from "./types";

/**
 * CSV export. Three rules from the spec live here and nowhere else:
 *  1. UTF-8 with a byte-order mark, so Excel opens it correctly.
 *  2. A cell starting with = + - or @ gets a leading apostrophe, so a
 *     scraped value cannot run as a formula.
 *  3. Opted-out and suppressed leads are never exported.
 */

export const BOM = "﻿";

const cellFor = (lead: Lead, key: string): string => {
  switch (key) {
    case "name":
      return lead.name;
    case "decisionMaker":
      return lead.decisionMaker?.name ?? "";
    case "decisionMakerTitle":
      return lead.decisionMaker?.title ?? "";
    case "email":
      return lead.email ?? "";
    case "phone":
      return lead.phone ?? "";
    case "website":
      return lead.website ?? "";
    case "city":
      return lead.address.city;
    case "state":
      return lead.address.state;
    case "zip":
      return lead.address.zip;
    case "grade":
      return lead.grade;
    case "warmth":
      return lead.warmth;
    case "npi":
      return lead.npi;
    case "kind":
      return lead.kind;
    case "specialty":
      return lead.specialty;
    case "providerCount":
      return lead.providerCount == null ? "" : String(lead.providerCount);
    case "fitScore":
      return String(lead.fitScore);
    case "qualified":
      return isSalesQualified(lead) ? "yes" : "no";
    case "nextFollowUp":
      return lead.nextFollowUp ?? "";
    case "emailConfidence":
      return lead.emailConfidence ?? "";
    case "enumeratedAt":
      return lead.enumeratedAt.slice(0, 10);
    case "brillixId":
      return lead.id;
    default:
      return "";
  }
};

/** Neutralise a cell that Excel would otherwise treat as a formula. */
export const escapeCell = (value: string): string => {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export const labelFor = (key: string): string =>
  EXPORT_COLUMNS.find((c) => c.key === key)?.label ?? key;

export function exportableLeads(leads: Lead[]): Lead[] {
  return leads.filter(
    (l) => l.warmth !== "opted_out" && !l.disqualifiedReason,
  );
}

export function buildCsv(leads: Lead[], columns: string[]): string {
  const rows = exportableLeads(leads);
  const header = columns.map((c) => escapeCell(labelFor(c))).join(",");
  const body = rows.map((lead) =>
    columns.map((c) => escapeCell(cellFor(lead, c))).join(","),
  );
  return BOM + [header, ...body].join("\r\n") + "\r\n";
}

export function exportFileName(today: string): string {
  return `brillix-leads-${today}.csv`;
}

/** Browser-side download. Nothing touches the server. */
export function downloadCsv(contents: string, fileName: string): void {
  const blob = new Blob([contents], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}
