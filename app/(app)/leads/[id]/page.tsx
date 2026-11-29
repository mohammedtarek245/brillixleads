import Link from "next/link";
import { notFound } from "next/navigation";
import {
  MeetingOutcome,
  NoteBox,
  QualifiedChecklist,
  WarmthSelector,
} from "@/components/lead/actions";
import { LifecycleStrip } from "@/components/lead/lifecycle-strip";
import { ContactCard, ScoreBreakdown, Timeline } from "@/components/lead/panels";
import { GradeBadge, Tag, cn } from "@/components/ui";
import { gradeMeta } from "@/lib/constants";
import { getLead, getLeadNeighbours } from "@/lib/data";
import { parseFilters, toQuery } from "@/lib/filters";
import { formatNpi, todayIso } from "@/lib/format";

export default async function LeadPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, rawParams] = await Promise.all([params, searchParams]);
  const detail = await getLead(id);
  if (!detail) notFound();

  const filters = parseFilters(rawParams);
  const query = toQuery(filters);
  const nav = await getLeadNeighbours(id, filters);
  const { lead, events, enrichments, snapshot, previousSnapshot, source } =
    detail;
  const today = todayIso();

  return (
    <>
      {/* header */}
      <div className="mb-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <Link
            href={`/leads${query}`}
            className="inline-flex items-center gap-1.5 text-[12px] text-ink-50 hover:text-ink"
          >
            <svg
              viewBox="0 0 10 10"
              className="h-2.5 w-2.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
            >
              <path d="M6 1L2 5l4 4" />
            </svg>
            Back to leads
          </Link>

          {nav.of > 0 && (
            <div className="flex items-center gap-1 text-[12px] text-ink-50">
              <span className="tnum mr-1">
                {nav.index} of {nav.of}
              </span>
              <NavLink href={nav.prev ? `/leads/${nav.prev}${query}` : null}>
                Prev
              </NavLink>
              <NavLink href={nav.next ? `/leads/${nav.next}${query}` : null}>
                Next
              </NavLink>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <GradeBadge grade={lead.grade} />
              <h1 className="truncate text-[22px] font-semibold tracking-[-0.02em]">
                {lead.name}
              </h1>
              <Tag>{lead.kind === "org" ? "NPI-2 organisation" : "NPI-1 individual"}</Tag>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink-50">
              <span className="tnum">NPI {formatNpi(lead.npi)}</span>
              <span>{lead.specialty}</span>
              <span>
                {lead.address.city}, {lead.address.state}
              </span>
              {source && (
                <Link
                  href={`/leads?source=${source.id}`}
                  className="underline decoration-line underline-offset-2 hover:text-ink"
                >
                  {source.name}
                </Link>
              )}
            </div>
          </div>

          <div className="flex items-end gap-5">
            <div className="text-right">
              <div className="eyebrow">Fit score</div>
              <div className="tnum text-[26px] leading-none font-semibold tracking-[-0.03em]">
                {lead.fitScore}
                <span className="text-[13px] font-normal text-ink-30">
                  /100
                </span>
              </div>
              <div className="mt-0.5 text-[11px] text-ink-50">
                {gradeMeta(lead.grade).action}
              </div>
            </div>
          </div>
        </div>

        {lead.disqualifiedReason && (
          <div className="mt-3 rounded-md border border-bad/30 bg-bad-wash px-3 py-2 text-[12px] text-ink-70">
            <span className="font-medium text-bad">Disqualified.</span>{" "}
            {lead.disqualifiedReason}. The record and its reason are kept, but
            it never shows in a work list.
          </div>
        )}
      </div>

      <LifecycleStrip lead={lead} events={events} />

      <div className="mt-3 grid gap-3 xl:grid-cols-3">
        <div className="space-y-3 xl:col-span-2">
          <ContactCard lead={lead} enrichments={enrichments} />
          <NoteBox leadId={lead.id} />
          <Timeline events={events} />
        </div>

        <div className="space-y-3">
          <WarmthSelector lead={lead} today={today} />
          <MeetingOutcome lead={lead} />
          <QualifiedChecklist lead={lead} />
          <ScoreBreakdown snapshot={snapshot} previous={previousSnapshot} />
        </div>
      </div>
    </>
  );
}

function NavLink({
  href,
  children,
}: {
  href: string | null;
  children: React.ReactNode;
}) {
  const base =
    "inline-flex h-7 items-center rounded-md border px-2 text-[12px]";
  if (!href) {
    return (
      <span className={cn(base, "border-line-soft text-ink-30")}>
        {children}
      </span>
    );
  }
  return (
    <Link
      href={href}
      className={cn(base, "border-line bg-surface hover:border-ink-30")}
    >
      {children}
    </Link>
  );
}
