import Link from "next/link";
import { GRADES, WARMTH, warmthMeta } from "@/lib/constants";
import { formatDateTime, formatDue, daysQuiet, pct } from "@/lib/format";
import type { DashboardSummary, Lead } from "@/lib/types";
import {
  cn,
  ConfidenceMeter,
  EmptyState,
  GradeBadge,
  MeterBar,
  Panel,
  RunStatusDot,
  WarmthPill,
} from "./ui";

/* ── warmth funnel ─────────────────────────────────────────────── */

export function WarmthFunnel({
  funnel,
}: {
  funnel: DashboardSummary["funnel"];
}) {
  const max = Math.max(...funnel.map((f) => f.count), 1);
  const total = funnel.reduce((s, f) => s + f.count, 0);

  return (
    <Panel
      title="Warmth funnel"
      hint="click a stage to open the list"
      flush
    >
      <div className="hairline-grid">
        {funnel.map((row) => {
          const meta = warmthMeta(row.warmth);
          const fill =
            meta.tone === "ok"
              ? "bg-ok"
              : meta.tone === "accent"
                ? "bg-accent"
                : "bg-ink-30";
          return (
            <Link
              key={row.warmth}
              href={`/leads?warmth=${row.warmth}`}
              className="group flex items-center gap-4 px-4 py-2.5 hover:bg-sunken"
            >
              <span className="w-[72px] shrink-0 text-[12px] font-medium">
                {meta.label}
              </span>
              <span className="relative h-5 flex-1 overflow-hidden rounded-sm bg-sunken">
                <span
                  className={cn("absolute inset-y-0 left-0 rounded-sm", fill)}
                  style={{
                    width:
                      row.count === 0
                        ? 0
                        : `${Math.max(2, (row.count / max) * 100)}%`,
                  }}
                />
              </span>
              <span className="tnum w-8 shrink-0 text-right text-[13px] font-semibold">
                {row.count}
              </span>
              <span className="tnum w-9 shrink-0 text-right text-[11px] text-ink-30">
                {pct(row.count, total)}%
              </span>
            </Link>
          );
        })}
      </div>
    </Panel>
  );
}

/* ── grade split ───────────────────────────────────────────────── */

export function GradeSplit({ grades }: { grades: DashboardSummary["grades"] }) {
  const total = grades.reduce((s, g) => s + g.count, 0);
  const fills: Record<string, string> = {
    A: "bg-ink",
    B: "bg-ink-70",
    C: "bg-ink-30",
    D: "bg-line",
  };

  return (
    <Panel title="Leads by grade">
      <MeterBar
        height={14}
        segments={grades.map((g) => ({
          key: g.grade,
          value: g.count,
          className: fills[g.grade]!,
          title: `${g.grade}: ${g.count}`,
        }))}
      />
      <div className="mt-3 grid grid-cols-4 gap-2">
        {grades.map((g) => {
          const meta = GRADES.find((x) => x.key === g.grade)!;
          return (
            <Link
              key={g.grade}
              href={`/leads?grade=${g.grade}${g.grade === "D" ? "" : ""}`}
              className="group rounded-md px-1 py-1 hover:bg-sunken"
            >
              <div className="flex items-center gap-1.5">
                <GradeBadge grade={g.grade} size="sm" />
                <span className="tnum text-[15px] font-semibold">
                  {g.count}
                </span>
              </div>
              <div className="mt-1 text-[11px] leading-tight text-ink-50">
                {meta.action}
              </div>
            </Link>
          );
        })}
      </div>
    </Panel>
  );
}

/* ── work lists ────────────────────────────────────────────────── */

export function DueToday({
  leads,
  today,
}: {
  leads: Lead[];
  today: string;
}) {
  return (
    <Panel
      title="Due today"
      hint={`${leads.length} follow-up${leads.length === 1 ? "" : "s"}, oldest first`}
      flush
    >
      {leads.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Nothing is due. Work the A list while it is quiet."
            href="/leads?grade=A"
            actionLabel="Open A-grade leads"
          />
        </div>
      ) : (
        <ul className="hairline-grid">
          {leads.map((lead) => {
            const due = formatDue(lead.nextFollowUp, today);
            return (
              <li key={lead.id}>
                <Link
                  href={`/leads/${lead.id}`}
                  className="flex items-center gap-3 px-4 py-2.5 hover:bg-sunken"
                >
                  <GradeBadge grade={lead.grade} size="sm" />
                  <span className="min-w-0 flex-1 truncate text-[13px] font-medium">
                    {lead.name}
                  </span>
                  <WarmthPill warmth={lead.warmth} dense />
                  <span
                    className={cn(
                      "w-20 shrink-0 text-right text-[12px]",
                      due.late ? "font-medium text-bad" : "text-ink-50",
                    )}
                  >
                    {due.label}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

export function GoingCold({
  leads,
  today,
}: {
  leads: Lead[];
  today: string;
}) {
  return (
    <Panel
      title="Going cold"
      hint="Warm, no activity for 14 days or more"
      flush
    >
      {leads.length === 0 ? (
        <div className="p-4">
          <EmptyState title="No warm lead has gone quiet. Keep it that way." />
        </div>
      ) : (
        <ul className="hairline-grid">
          {leads.map((lead) => {
            const quiet = daysQuiet(lead.lastActivityAt, today);
            return (
              <li key={lead.id}>
                <Link
                  href={`/leads/${lead.id}`}
                  className="flex items-center gap-3 px-4 py-2.5 hover:bg-sunken"
                >
                  <GradeBadge grade={lead.grade} size="sm" />
                  <span className="min-w-0 flex-1 truncate text-[13px] font-medium">
                    {lead.name}
                  </span>
                  <span
                    className={cn(
                      "w-[88px] shrink-0 text-right text-[12px]",
                      quiet >= 21 ? "font-medium text-warn" : "text-ink-50",
                    )}
                  >
                    quiet {quiet} days
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

/* ── runs and quota ────────────────────────────────────────────── */

export function RecentRuns({ runs }: { runs: DashboardSummary["recentRuns"] }) {
  return (
    <Panel title="Last 5 scrape runs" flush>
      {runs.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="No scrape has run yet. Add a data source and press Scrape."
            href="/sources/new"
            actionLabel="Add a data source"
          />
        </div>
      ) : (
        <ul className="hairline-grid">
          {runs.map((run) => (
            <li key={run.id}>
              <Link
                href={`/sources/${run.sourceId}/runs/${run.id}`}
                className="block px-4 py-2.5 hover:bg-sunken"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="min-w-0 truncate text-[12px] font-medium">
                    {run.sourceName}
                  </span>
                  <RunStatusDot status={run.status} />
                </div>
                <div className="tnum mt-1 flex items-center gap-3 text-[11px] text-ink-50">
                  <span>{formatDateTime(run.startedAt)}</span>
                  <span>{run.recordsFetched.toLocaleString()} records</span>
                  <span className="text-ok">+{run.leadsNew}</span>
                  {run.leadsUpdated > 0 && (
                    <span>~{run.leadsUpdated} updated</span>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export function TavilyQuota({ tavily }: { tavily: DashboardSummary["tavily"] }) {
  const used = pct(tavily.used, tavily.cap);
  const stopped = tavily.used >= tavily.stopAt;
  return (
    <Panel title="Tavily searches this month">
      <div className="flex items-baseline justify-between">
        <div className="tnum text-[22px] font-semibold tracking-[-0.02em]">
          {tavily.used.toLocaleString()}
          <span className="ml-1 text-[13px] font-normal text-ink-50">
            / {tavily.cap.toLocaleString()}
          </span>
        </div>
        <span className={cn("text-[12px]", stopped ? "text-bad" : "text-ink-50")}>
          {used}%
        </span>
      </div>
      <div className="mt-2.5">
        <MeterBar
          height={8}
          segments={[
            {
              key: "used",
              value: tavily.used,
              className: stopped ? "bg-bad" : used > 80 ? "bg-warn" : "bg-accent",
            },
            { key: "left", value: tavily.cap - tavily.used, className: "" },
          ]}
        />
      </div>
      <p className="mt-2.5 text-[11px] leading-relaxed text-ink-50">
        Enrichment stops at {tavily.stopAt.toLocaleString()}, leaving a margin
        for manual checks. One search finds one practice website; reading the
        site and the Gemini fallback cost nothing.
      </p>
    </Panel>
  );
}

/* ── small helper used by the lead page too ────────────────────── */

export function ValueWithConfidence({
  value,
  confidence,
  href,
}: {
  value: string;
  confidence?: string | null;
  href?: string | null;
}) {
  return (
    <span className="inline-flex items-center gap-2">
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noreferrer noopener"
          className="text-accent-ink underline decoration-line underline-offset-2 hover:decoration-accent"
        >
          {value}
        </a>
      ) : (
        <span>{value}</span>
      )}
      {confidence && (
        <ConfidenceMeter
          level={confidence as "high" | "medium" | "low"}
          label={false}
        />
      )}
    </span>
  );
}

export const WARMTH_FOR_LEGEND = WARMTH;
