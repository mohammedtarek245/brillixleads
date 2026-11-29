"use server";

/**
 * Server actions. These are the only writes the UI performs, and each one is
 * a thin wrapper over lib/data, so a screen never holds a query and the
 * revalidation for a change lives next to the change itself.
 */

import { revalidatePath } from "next/cache";
import * as data from "@/lib/data";
import type {
  ExportPreset,
  Lead,
  Settings,
  Suppression,
  Warmth,
} from "@/lib/types";

export async function saveSettingsAction(next: Settings) {
  await data.saveSettings(next);
  revalidatePath("/settings");
  revalidatePath("/leads");
  revalidatePath("/");
}

export async function setWarmthAction(
  leadId: string,
  warmth: Warmth,
  note?: string,
) {
  await data.setWarmth(leadId, warmth, note);
  revalidatePath("/leads");
  revalidatePath(`/leads/${leadId}`);
  revalidatePath("/");
}

export async function setWarmthBulkAction(leadIds: string[], warmth: Warmth) {
  for (const id of leadIds) await data.setWarmth(id, warmth);
  revalidatePath("/leads");
  revalidatePath("/");
}

export async function toggleQualifiedAction(
  leadId: string,
  key: keyof Lead["qualified"],
) {
  await data.toggleQualified(leadId, key);
  revalidatePath(`/leads/${leadId}`);
}

export async function addNoteAction(leadId: string, note: string) {
  await data.addNote(leadId, note);
  revalidatePath(`/leads/${leadId}`);
}

export async function suppressLeadsAction(
  leadIds: string[],
  reason: Suppression["reason"],
) {
  for (const id of leadIds) await data.suppressLead(id, reason);
  revalidatePath("/leads");
  revalidatePath("/settings");
  revalidatePath("/");
}

export async function requeueEnrichmentAction(leadIds: string[]) {
  await data.requeueEnrichment(leadIds);
  revalidatePath("/leads");
}

export async function addSuppressionAction(
  kind: Suppression["kind"],
  value: string,
  reason: Suppression["reason"],
) {
  await data.addSuppression(kind, value, reason);
  revalidatePath("/settings");
}

export async function removeSuppressionAction(id: string) {
  await data.removeSuppression(id);
  revalidatePath("/settings");
}

export async function recordExportAction(args: {
  filters: Record<string, string>;
  preset: ExportPreset;
  columns: string[];
  rowCount: number;
  fileName: string;
  leadIds: string[];
}) {
  const { leadIds, ...record } = args;
  await data.recordExport(record, leadIds);
  revalidatePath("/settings");
}
