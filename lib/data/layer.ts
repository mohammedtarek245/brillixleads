import type {
  DashboardSummary,
  DataSource,
  ExportPreset,
  ExportRecord,
  Lead,
  LeadDetail,
  LeadFilters,
  ScrapeRun,
  Settings,
  Suppression,
  Warmth,
} from "../types";

/**
 * What a store has to provide. Postgres implements it in pg.ts; declaring it
 * separately is what lets a second implementation — a cache, a read replica,
 * a test double — be swapped in at the seam without a component changing.
 */
export interface DataLayer {
  getDashboard(): Promise<DashboardSummary>;

  listLeads(filters: LeadFilters): Promise<{
    rows: Lead[];
    total: number;
    grandTotal: number;
  }>;

  getLead(id: string): Promise<LeadDetail | null>;

  getLeadNeighbours(
    id: string,
    filters: LeadFilters,
  ): Promise<{
    prev: string | null;
    next: string | null;
    index: number;
    of: number;
  }>;

  listSources(): Promise<DataSource[]>;
  getSource(id: string): Promise<DataSource | null>;
  listRuns(sourceId?: string): Promise<ScrapeRun[]>;
  getRun(id: string): Promise<ScrapeRun | null>;

  getSettings(): Promise<Settings>;
  saveSettings(next: Settings): Promise<void>;

  listSuppressions(): Promise<Suppression[]>;
  addSuppression(
    kind: Suppression["kind"],
    value: string,
    reason: Suppression["reason"],
  ): Promise<void>;
  removeSuppression(id: string): Promise<void>;

  listExports(): Promise<ExportRecord[]>;
  recordExport(
    record: {
      filters: Record<string, string>;
      preset: ExportPreset;
      columns: string[];
      rowCount: number;
      fileName: string;
    },
    leadIds: string[],
  ): Promise<void>;

  getFilterFacets(): Promise<{
    specialties: string[];
    states: string[];
    sources: { id: string; name: string }[];
  }>;

  setWarmth(leadId: string, warmth: Warmth, note?: string): Promise<void>;
  toggleQualified(
    leadId: string,
    key: keyof Lead["qualified"],
  ): Promise<void>;
  addNote(leadId: string, note: string): Promise<void>;
  suppressLead(leadId: string, reason: Suppression["reason"]): Promise<void>;
  requeueEnrichment(leadIds: string[]): Promise<void>;
}
