/**
 * ─────────────────────────────────────────────────────────────────
 *  THE SEAM.
 * ─────────────────────────────────────────────────────────────────
 * Every screen reads and writes through this module and nothing else.
 *
 * There is one store: Postgres, through Drizzle, in pg.ts. It implements the
 * DataLayer interface in layer.ts, so a second store — a cache, a read
 * replica, a test double — can be dropped in here without a component
 * noticing. There are no fixtures: an empty database shows the empty states,
 * which is the honest thing for a CRM to do on day one.
 */

import type { DataLayer } from "./layer";
import { pgLayer } from "./pg";

const impl: DataLayer = pgLayer;

export const getDashboard: DataLayer["getDashboard"] = () =>
  impl.getDashboard();

export const listLeads: DataLayer["listLeads"] = (f) => impl.listLeads(f);

export const getLead: DataLayer["getLead"] = (id) => impl.getLead(id);

export const getLeadNeighbours: DataLayer["getLeadNeighbours"] = (id, f) =>
  impl.getLeadNeighbours(id, f);

export const listSources: DataLayer["listSources"] = () => impl.listSources();

export const getSource: DataLayer["getSource"] = (id) => impl.getSource(id);

export const listRuns: DataLayer["listRuns"] = (sourceId) =>
  impl.listRuns(sourceId);

export const getRun: DataLayer["getRun"] = (id) => impl.getRun(id);

export const getSettings: DataLayer["getSettings"] = () => impl.getSettings();

export const saveSettings: DataLayer["saveSettings"] = (next) =>
  impl.saveSettings(next);

export const listSuppressions: DataLayer["listSuppressions"] = () =>
  impl.listSuppressions();

export const addSuppression: DataLayer["addSuppression"] = (k, v, r) =>
  impl.addSuppression(k, v, r);

export const removeSuppression: DataLayer["removeSuppression"] = (id) =>
  impl.removeSuppression(id);

export const listExports: DataLayer["listExports"] = () => impl.listExports();

export const recordExport: DataLayer["recordExport"] = (record, ids) =>
  impl.recordExport(record, ids);

export const getFilterFacets: DataLayer["getFilterFacets"] = () =>
  impl.getFilterFacets();

export const setWarmth: DataLayer["setWarmth"] = (id, w, note) =>
  impl.setWarmth(id, w, note);

export const toggleQualified: DataLayer["toggleQualified"] = (id, key) =>
  impl.toggleQualified(id, key);

export const addNote: DataLayer["addNote"] = (id, note) =>
  impl.addNote(id, note);

export const suppressLead: DataLayer["suppressLead"] = (id, reason) =>
  impl.suppressLead(id, reason);

export const requeueEnrichment: DataLayer["requeueEnrichment"] = (ids) =>
  impl.requeueEnrichment(ids);

export type { DataLayer };
