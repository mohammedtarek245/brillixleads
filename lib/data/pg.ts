import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lte,
  ne,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { db } from "@/db/client";
import {
  dataSources,
  enrichments,
  exports as exportsTable,
  leadEvents,
  leads,
  scoreSnapshots,
  scrapeRuns,
  settings as settingsTable,
  suppressions,
} from "@/db/schema";
import {
  DEFAULT_SETTINGS,
  GOING_COLD_DAYS,
  GRADES,
  QUALIFIED_THRESHOLD,
  TAVILY_STOP_AT,
  WARMTH,
} from "../constants";
import { todayIso } from "../format";
import type {
  DashboardSummary,
  DataSource,
  DecisionMaker,
  ExportRecord,
  Grade,
  Lead,
  LeadDetail,
  LeadEvent,
  LeadFilters,
  SalesQualified,
  ScrapeRun,
  Settings,
  Suppression,
  Warmth,
} from "../types";
import type { DataLayer } from "./layer";

/**
 * The Postgres store. Every screen's query lives here and nowhere else.
 *
 * The filtering rules are the same ones lib/filters.ts applies in memory —
 * opted-out and disqualified leads are excluded unless asked for, and grade
 * D is hidden until a grade chip is on. Keeping the two in step is what lets
 * the fixtures stand in for the database without the screens noticing.
 */

type LeadRow = typeof leads.$inferSelect;

const iso = (d: Date | null) => (d ? d.toISOString() : null);

function toLead(r: LeadRow): Lead {
  return {
    id: r.id,
    npi: r.npi ?? "",
    kind: r.kind,
    name: r.name,
    specialty: r.specialty,
    taxonomyCode: r.taxonomyCode ?? "",
    address: {
      line1: r.addressLine1 ?? "",
      city: r.city ?? "",
      state: r.state ?? "",
      zip: r.zip ?? "",
    },
    phone: r.phone,
    website: r.website,
    email: r.email,
    emailConfidence: r.emailConfidence,
    decisionMaker: (r.decisionMaker as DecisionMaker | null) ?? null,
    providerCount: r.providerCount,
    enumeratedAt: r.enumeratedAt ?? r.createdAt.toISOString().slice(0, 10),
    fitScore: r.fitScore,
    grade: r.grade,
    qualified: r.qualified as SalesQualified,
    warmth: r.warmth,
    nextFollowUp: r.nextFollowUp,
    lastActivityAt: r.lastActivityAt.toISOString(),
    disqualifiedReason: r.disqualifiedReason,
    outcome: r.outcome ?? null,
    sourceId: r.sourceId ?? "",
    createdAt: r.createdAt.toISOString(),
  };
}

function toEvent(r: typeof leadEvents.$inferSelect): LeadEvent {
  return {
    id: r.id,
    leadId: r.leadId,
    type: r.type,
    from: r.fromValue,
    to: r.toValue,
    note: r.note,
    at: r.at.toISOString(),
  };
}

/** How many of the four boxes are ticked, computed in SQL so the
 *  sales-qualified filter does not have to load every row. */
const qualifiedCount = sql<number>`(
  (${leads.qualified}->>'need')::boolean::int +
  (${leads.qualified}->>'authority')::boolean::int +
  (${leads.qualified}->>'budget')::boolean::int +
  (${leads.qualified}->>'timing')::boolean::int
)`;

function whereFor(f: LeadFilters): SQL | undefined {
  const parts: (SQL | undefined)[] = [];

  // Opted-out leads never appear in a work list unless asked for by name.
  if (!f.warmth.includes("opted_out")) {
    parts.push(ne(leads.warmth, "opted_out"));
  }
  if (!f.showDisqualified) parts.push(isNull(leads.disqualifiedReason));

  // Grade D is hidden by default; ticking the D chip asks for it.
  if (f.grade.length) parts.push(inArray(leads.grade, f.grade));
  else parts.push(ne(leads.grade, "D"));

  if (f.warmth.length) parts.push(inArray(leads.warmth, f.warmth));
  if (f.qualified === "yes")
    parts.push(gte(qualifiedCount, QUALIFIED_THRESHOLD));
  if (f.qualified === "no")
    parts.push(sql`${qualifiedCount} < ${QUALIFIED_THRESHOLD}`);
  if (f.specialty) parts.push(eq(leads.specialty, f.specialty));
  if (f.state) parts.push(eq(leads.state, f.state));
  if (f.hasEmail === "yes") parts.push(isNotNull(leads.email));
  if (f.hasEmail === "no") parts.push(isNull(leads.email));
  if (f.sourceId) parts.push(eq(leads.sourceId, f.sourceId));
  if (f.q) {
    const needle = `%${f.q}%`;
    parts.push(
      or(
        ilike(leads.name, needle),
        ilike(leads.npi, needle),
        ilike(leads.specialty, needle),
        ilike(leads.city, needle),
        ilike(leads.email, needle),
        sql`${leads.decisionMaker}->>'name' ilike ${needle}`,
      ),
    );
  }

  return and(...parts.filter(Boolean));
}

function orderFor(sort: string) {
  switch (sort) {
    case "score_asc":
      return [asc(leads.fitScore), asc(leads.name)];
    case "name_asc":
      return [asc(leads.name)];
    case "followup_asc":
      return [sql`${leads.nextFollowUp} asc nulls last`, asc(leads.name)];
    case "newest":
      return [desc(leads.createdAt)];
    default:
      return [desc(leads.fitScore), asc(leads.name)];
  }
}

/* ── reads ─────────────────────────────────────────────────────── */

async function getDashboard(): Promise<DashboardSummary> {
  const today = todayIso();
  const live = and(
    isNull(leads.disqualifiedReason),
    ne(leads.warmth, "opted_out"),
  );

  const [byWarmth, byGrade, dueRows, coldRows, runRows, meetings, searches] =
    await Promise.all([
      db
        .select({ warmth: leads.warmth, n: count() })
        .from(leads)
        .where(live)
        .groupBy(leads.warmth),

      db
        .select({ grade: leads.grade, n: count() })
        .from(leads)
        .where(live)
        .groupBy(leads.grade),

      db
        .select()
        .from(leads)
        .where(and(live, isNotNull(leads.nextFollowUp), lte(leads.nextFollowUp, today)))
        .orderBy(asc(leads.nextFollowUp))
        .limit(12),

      db
        .select()
        .from(leads)
        .where(
          and(
            live,
            eq(leads.warmth, "warm"),
            sql`${leads.lastActivityAt} <= now() - make_interval(days => ${GOING_COLD_DAYS})`,
          ),
        )
        .orderBy(asc(leads.lastActivityAt))
        .limit(8),

      db
        .select({
          run: scrapeRuns,
          sourceName: dataSources.name,
        })
        .from(scrapeRuns)
        .leftJoin(dataSources, eq(scrapeRuns.sourceId, dataSources.id))
        .orderBy(desc(scrapeRuns.startedAt))
        .limit(5),

      db
        .select({ n: count() })
        .from(leadEvents)
        .where(
          and(
            eq(leadEvents.type, "meeting"),
            sql`${leadEvents.at} >= date_trunc('month', now())`,
          ),
        ),

      // The only metered resource: one Tavily search per website lookup.
      db
        .select({ n: count() })
        .from(enrichments)
        .where(
          and(
            eq(enrichments.step, "search"),
            sql`${enrichments.at} >= date_trunc('month', now())`,
          ),
        ),
    ]);

  const warmthCount = (w: Warmth) =>
    byWarmth.find((r) => r.warmth === w)?.n ?? 0;

  const { tavilyMonthlyCap } = await getSettings();

  return {
    totals: {
      leads: byWarmth.reduce((s, r) => s + r.n, 0),
      gradeA: byGrade.find((r) => r.grade === "A")?.n ?? 0,
      engagedOrWarmer:
        warmthCount("engaged") + warmthCount("warm") + warmthCount("hot"),
      meetingsThisMonth: meetings[0]?.n ?? 0,
    },
    funnel: WARMTH.filter((w) => w.inFunnel).map((w) => ({
      warmth: w.key,
      count: warmthCount(w.key),
    })),
    grades: GRADES.map((g) => ({
      grade: g.key,
      count: byGrade.find((r) => r.grade === g.key)?.n ?? 0,
    })),
    dueToday: dueRows.map(toLead),
    goingCold: coldRows.map(toLead),
    recentRuns: runRows.map((r) => toRun(r.run, r.sourceName)),
    tavily: {
      used: searches[0]?.n ?? 0,
      cap: tavilyMonthlyCap,
      stopAt: Math.max(0, tavilyMonthlyCap - (1000 - TAVILY_STOP_AT)),
    },
  };
}

async function listLeads(f: LeadFilters) {
  const [rows, grand] = await Promise.all([
    db
      .select()
      .from(leads)
      .where(whereFor(f))
      .orderBy(...orderFor(f.sort))
      .limit(500),
    db
      .select({ n: count() })
      .from(leads)
      .where(isNull(leads.disqualifiedReason)),
  ]);

  return {
    rows: rows.map(toLead),
    total: rows.length,
    grandTotal: grand[0]?.n ?? 0,
  };
}

async function getLead(id: string): Promise<LeadDetail | null> {
  const [row] = await db.select().from(leads).where(eq(leads.id, id)).limit(1);
  if (!row) return null;

  const [events, enrichRows, snaps, source] = await Promise.all([
    db
      .select()
      .from(leadEvents)
      .where(eq(leadEvents.leadId, id))
      .orderBy(desc(leadEvents.at)),
    db.select().from(enrichments).where(eq(enrichments.leadId, id)),
    db
      .select()
      .from(scoreSnapshots)
      .where(eq(scoreSnapshots.leadId, id))
      .orderBy(desc(scoreSnapshots.at))
      .limit(2),
    row.sourceId
      ? db
          .select()
          .from(dataSources)
          .where(eq(dataSources.id, row.sourceId))
          .limit(1)
      : Promise.resolve([]),
  ]);

  const lead = toLead(row);
  const snapshot = snaps[0]
    ? {
        id: snaps[0].id,
        leadId: id,
        score: snaps[0].score,
        grade: snaps[0].grade,
        points: snaps[0].points as LeadDetail["snapshot"]["points"],
        at: snaps[0].at.toISOString(),
      }
    : // A lead with no snapshot yet still has to render a breakdown.
      {
        id: `${id}-current`,
        leadId: id,
        score: lead.fitScore,
        grade: lead.grade,
        points: [],
        at: lead.createdAt,
      };

  return {
    lead,
    source: source[0] ? toSource(source[0], 0, 0) : null,
    events: events.map(toEvent),
    enrichments: enrichRows.map((e) => ({
      id: e.id,
      leadId: e.leadId,
      field: e.field,
      value: e.value,
      sourceUrl: e.sourceUrl,
      step: e.step,
      confidence: e.confidence,
      at: e.at.toISOString(),
    })),
    snapshot,
    previousSnapshot: snaps[1]
      ? {
          id: snaps[1].id,
          leadId: id,
          score: snaps[1].score,
          grade: snaps[1].grade,
          points: snaps[1].points as LeadDetail["snapshot"]["points"],
          at: snaps[1].at.toISOString(),
        }
      : null,
  };
}

async function getLeadNeighbours(id: string, f: LeadFilters) {
  const rows = await db
    .select({ id: leads.id })
    .from(leads)
    .where(whereFor(f))
    .orderBy(...orderFor(f.sort))
    .limit(500);

  const i = rows.findIndex((r) => r.id === id);
  if (i === -1) return { prev: null, next: null, index: 0, of: rows.length };
  return {
    prev: i > 0 ? rows[i - 1]!.id : null,
    next: i < rows.length - 1 ? rows[i + 1]!.id : null,
    index: i + 1,
    of: rows.length,
  };
}

function toSource(
  r: typeof dataSources.$inferSelect,
  recordsFetched: number,
  leadsTotal: number,
): DataSource {
  return {
    id: r.id,
    type: r.type,
    name: r.name,
    config: r.config as DataSource["config"],
    lastRunAt: iso(r.lastRunAt),
    recordsFetched,
    leadsTotal,
  };
}

function toRun(
  r: typeof scrapeRuns.$inferSelect,
  sourceName: string | null,
): ScrapeRun {
  return {
    id: r.id,
    sourceId: r.sourceId,
    sourceName: sourceName ?? "Deleted source",
    status: r.status,
    queriesPlanned: r.queriesPlanned,
    queriesDone: r.queriesDone,
    recordsFetched: r.recordsFetched,
    leadsNew: r.leadsNew,
    leadsUpdated: r.leadsUpdated,
    error: r.error,
    startedAt: r.startedAt.toISOString(),
    finishedAt: iso(r.finishedAt),
  };
}

async function listSources(): Promise<DataSource[]> {
  // Records and leads are counted rather than stored, so the numbers on the
  // list can never drift from the tables they describe.
  const rows = await db
    .select({
      source: dataSources,
      // Correlated subqueries need their own aliases: drizzle interpolates a
      // table reference unqualified, and "id" would be ambiguous against the
      // outer data_sources row.
      records: sql<number>`(
        select count(*) from "raw_records" rr
        join "scrape_runs" sr on sr."id" = rr."run_id"
        where sr."source_id" = "data_sources"."id"
      )`,
      leadCount: sql<number>`(
        select count(*) from "leads" l where l."source_id" = "data_sources"."id"
      )`,
    })
    .from(dataSources)
    .orderBy(desc(dataSources.lastRunAt));

  return rows.map((r) =>
    toSource(r.source, Number(r.records), Number(r.leadCount)),
  );
}

async function getSource(id: string): Promise<DataSource | null> {
  const all = await listSources();
  return all.find((s) => s.id === id) ?? null;
}

async function listRuns(sourceId?: string): Promise<ScrapeRun[]> {
  const rows = await db
    .select({ run: scrapeRuns, sourceName: dataSources.name })
    .from(scrapeRuns)
    .leftJoin(dataSources, eq(scrapeRuns.sourceId, dataSources.id))
    .where(sourceId ? eq(scrapeRuns.sourceId, sourceId) : undefined)
    .orderBy(desc(scrapeRuns.startedAt))
    .limit(50);
  return rows.map((r) => toRun(r.run, r.sourceName));
}

async function getRun(id: string): Promise<ScrapeRun | null> {
  const [row] = await db
    .select({ run: scrapeRuns, sourceName: dataSources.name })
    .from(scrapeRuns)
    .leftJoin(dataSources, eq(scrapeRuns.sourceId, dataSources.id))
    .where(eq(scrapeRuns.id, id))
    .limit(1);
  return row ? toRun(row.run, row.sourceName) : null;
}

async function getSettings(): Promise<Settings> {
  const [row] = await db
    .select()
    .from(settingsTable)
    .where(eq(settingsTable.id, 1))
    .limit(1);
  if (!row) return DEFAULT_SETTINGS;
  return {
    targetSpecialties: row.targetSpecialties,
    nearbySpecialties: row.nearbySpecialties,
    targetStates: row.targetStates,
    points: row.points as Settings["points"],
    tavilyMonthlyCap: row.tavilyMonthlyCap,
    disqualifyingTaxonomies: row.disqualifyingTaxonomies,
  };
}

async function saveSettings(next: Settings): Promise<void> {
  await db
    .insert(settingsTable)
    .values({
      id: 1,
      targetSpecialties: next.targetSpecialties,
      nearbySpecialties: next.nearbySpecialties,
      targetStates: next.targetStates,
      points: next.points,
      tavilyMonthlyCap: next.tavilyMonthlyCap,
      disqualifyingTaxonomies: next.disqualifyingTaxonomies,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: settingsTable.id,
      set: {
        targetSpecialties: next.targetSpecialties,
        nearbySpecialties: next.nearbySpecialties,
        targetStates: next.targetStates,
        points: next.points,
        tavilyMonthlyCap: next.tavilyMonthlyCap,
        disqualifyingTaxonomies: next.disqualifyingTaxonomies,
        updatedAt: new Date(),
      },
    });
  // Scores are recalculated by the worker on the next scrape or enrichment;
  // nothing is rewritten here.
}

async function listSuppressions(): Promise<Suppression[]> {
  const rows = await db
    .select()
    .from(suppressions)
    .orderBy(desc(suppressions.at));
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    value: r.value,
    reason: r.reason,
    at: r.at.toISOString(),
  }));
}

async function addSuppression(
  kind: Suppression["kind"],
  value: string,
  reason: Suppression["reason"],
): Promise<void> {
  if (!value.trim()) return;
  await db
    .insert(suppressions)
    .values({ kind, value: value.trim(), reason })
    .onConflictDoNothing();
}

async function removeSuppression(id: string): Promise<void> {
  // An opt-out is permanent under CAN-SPAM; only the other kinds can go.
  await db
    .delete(suppressions)
    .where(and(eq(suppressions.id, id), ne(suppressions.reason, "opted_out")));
}

async function listExports(): Promise<ExportRecord[]> {
  const rows = await db
    .select()
    .from(exportsTable)
    .orderBy(desc(exportsTable.at))
    .limit(20);
  return rows.map((r) => ({
    id: r.id,
    filters: r.filters as Record<string, string>,
    preset: r.preset,
    columns: r.columns,
    rowCount: r.rowCount,
    fileName: r.fileName,
    at: r.at.toISOString(),
  }));
}

async function recordExport(
  record: {
    filters: Record<string, string>;
    preset: ExportRecord["preset"];
    columns: string[];
    rowCount: number;
    fileName: string;
  },
  leadIds: string[],
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.insert(exportsTable).values(record);
    if (leadIds.length) {
      await tx.insert(leadEvents).values(
        leadIds.map((leadId) => ({
          leadId,
          type: "exported" as const,
          toValue: record.fileName,
          note: `${record.preset} columns`,
        })),
      );
    }
  });
}

async function getFilterFacets() {
  const [specialties, states, sources] = await Promise.all([
    db.selectDistinct({ v: leads.specialty }).from(leads).orderBy(asc(leads.specialty)),
    db
      .selectDistinct({ v: leads.state })
      .from(leads)
      .where(isNotNull(leads.state))
      .orderBy(asc(leads.state)),
    db
      .select({ id: dataSources.id, name: dataSources.name })
      .from(dataSources)
      .orderBy(asc(dataSources.name)),
  ]);

  return {
    specialties: specialties.map((r) => r.v).filter(Boolean),
    states: states.map((r) => r.v!).filter(Boolean),
    sources,
  };
}

/* ── writes ────────────────────────────────────────────────────── */

async function setWarmth(
  leadId: string,
  warmth: Warmth,
  note?: string,
): Promise<void> {
  const meta = WARMTH.find((w) => w.key === warmth);
  const followUp = meta?.followUpDays
    ? new Date(Date.now() + meta.followUpDays * 86_400_000)
        .toISOString()
        .slice(0, 10)
    : null;

  await db.transaction(async (tx) => {
    const [before] = await tx
      .select({ warmth: leads.warmth })
      .from(leads)
      .where(eq(leads.id, leadId))
      .limit(1);
    if (!before || before.warmth === warmth) return;

    await tx
      .update(leads)
      .set({
        warmth,
        nextFollowUp: followUp,
        lastActivityAt: new Date(),
      })
      .where(eq(leads.id, leadId));

    await tx.insert(leadEvents).values({
      leadId,
      type: "warmth_changed",
      fromValue: before.warmth,
      toValue: warmth,
      note: note ?? null,
    });
  });
}

async function toggleQualified(
  leadId: string,
  key: keyof Lead["qualified"],
): Promise<void> {
  await db.transaction(async (tx) => {
    const [row] = await tx
      .select({ qualified: leads.qualified })
      .from(leads)
      .where(eq(leads.id, leadId))
      .limit(1);
    if (!row) return;

    const current = row.qualified as SalesQualified;
    const next = { ...current, [key]: !current[key] };
    const was = Object.values(current).filter(Boolean).length;
    const now = Object.values(next).filter(Boolean).length;

    await tx.update(leads).set({ qualified: next }).where(eq(leads.id, leadId));

    const crossed =
      (was >= QUALIFIED_THRESHOLD) !== (now >= QUALIFIED_THRESHOLD);
    if (crossed) {
      await tx.insert(leadEvents).values({
        leadId,
        type: "note",
        note:
          now >= QUALIFIED_THRESHOLD
            ? "Sales-qualified: three of four boxes ticked"
            : "No longer sales-qualified",
      });
    }
  });
}

async function addNote(leadId: string, note: string): Promise<void> {
  if (!note.trim()) return;
  await db.transaction(async (tx) => {
    await tx
      .insert(leadEvents)
      .values({ leadId, type: "note", note: note.trim() });
    await tx
      .update(leads)
      .set({ lastActivityAt: new Date() })
      .where(eq(leads.id, leadId));
  });
}

async function suppressLead(
  leadId: string,
  reason: Suppression["reason"],
): Promise<void> {
  await db.transaction(async (tx) => {
    const [row] = await tx
      .select({ npi: leads.npi, email: leads.email })
      .from(leads)
      .where(eq(leads.id, leadId))
      .limit(1);
    if (!row) return;

    const value = row.npi ?? row.email;
    if (value) {
      await tx
        .insert(suppressions)
        .values({ kind: row.npi ? "npi" : "email", value, reason })
        .onConflictDoNothing();
    }

    const why =
      reason === "client"
        ? "Existing client of the billing company"
        : reason === "hospital_owned"
          ? "Owned by a hospital system — bills in-house"
          : "Asked not to be contacted";

    await tx
      .update(leads)
      .set({
        disqualifiedReason: why,
        ...(reason === "opted_out" ? { warmth: "opted_out" as const } : {}),
        lastActivityAt: new Date(),
      })
      .where(eq(leads.id, leadId));

    await tx
      .insert(leadEvents)
      .values({ leadId, type: "disqualified", note: why });
  });
}

async function requeueEnrichment(leadIds: string[]): Promise<void> {
  if (!leadIds.length) return;
  // The worker owns the real job; this records the intent on the timeline.
  await db.insert(leadEvents).values(
    leadIds.map((leadId) => ({
      leadId,
      type: "enriched" as const,
      note: "Queued for re-enrichment",
    })),
  );
}

export const pgLayer: DataLayer = {
  getDashboard,
  listLeads,
  getLead,
  getLeadNeighbours,
  listSources,
  getSource,
  listRuns,
  getRun,
  getSettings,
  saveSettings,
  listSuppressions,
  addSuppression,
  removeSuppression,
  listExports,
  recordExport,
  getFilterFacets,
  setWarmth,
  toggleQualified,
  addNote,
  suppressLead,
  requeueEnrichment,
};
