import { formatDate, formatDateTime, formatPhone, hostOf } from "@/lib/format";
import type {
  Enrichment,
  Lead,
  LeadEvent,
  ScoreSnapshot,
} from "@/lib/types";
import { cn, ConfidenceMeter, MeterBar, Panel, Tag } from "../ui";

/* ── contact card ──────────────────────────────────────────────── */

function Row({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 py-2">
      <span className="w-[108px] shrink-0 text-[11px] text-ink-50">
        {label}
      </span>
      <span className="min-w-0 flex-1 text-[13px]">{children}</span>
    </div>
  );
}

const ExternalLink = ({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) => (
  <a
    href={href}
    target="_blank"
    rel="noreferrer noopener"
    className="text-accent-ink underline decoration-line underline-offset-2 hover:decoration-accent"
  >
    {children}
  </a>
);

export function ContactCard({
  lead,
  enrichments,
}: {
  lead: Lead;
  enrichments: Enrichment[];
}) {
  const sourceFor = (field: Enrichment["field"]) =>
    enrichments.find((e) => e.field === field);

  const website = sourceFor("website");
  const email = sourceFor("email");
  const dm = sourceFor("decision_maker");

  return (
    <Panel
      title="Contact"
      hint="every value links to the page it came from"
      flush
    >
      <div className="divide-y divide-line-soft px-4 py-1">
        <Row label="Website">
          {lead.website ? (
            <span className="flex flex-wrap items-center gap-2">
              <ExternalLink href={lead.website}>
                {hostOf(lead.website)}
              </ExternalLink>
              {website && <ConfidenceMeter level={website.confidence} />}
              {website?.step && <Tag>{website.step}</Tag>}
            </span>
          ) : (
            <span className="text-ink-30">
              not found — 1 Tavily search will be spent on the next run
            </span>
          )}
        </Row>

        <Row label="Email">
          {lead.email ? (
            <span className="flex flex-wrap items-center gap-2">
              <a
                href={`mailto:${lead.email}`}
                className="text-accent-ink underline decoration-line underline-offset-2 hover:decoration-accent"
              >
                {lead.email}
              </a>
              {lead.emailConfidence && (
                <ConfidenceMeter level={lead.emailConfidence} />
              )}
              {email?.sourceUrl && (
                <ExternalLink href={email.sourceUrl}>
                  <span className="text-[11px]">source page</span>
                </ExternalLink>
              )}
              {email?.step === "gemini" && <Tag tone="warn">gemini</Tag>}
            </span>
          ) : (
            <span className="text-ink-30">
              none found on the site or by the fallback
            </span>
          )}
        </Row>

        <Row label="Phone">
          <span className="tnum">{formatPhone(lead.phone)}</span>
          <span className="ml-2 text-[11px] text-ink-30">from NPI record</span>
        </Row>

        <Row label="Decision maker">
          {lead.decisionMaker ? (
            <span className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{lead.decisionMaker.name}</span>
              <span className="text-ink-50">{lead.decisionMaker.title}</span>
              <ConfidenceMeter level={lead.decisionMaker.confidence} label={false} />
              {dm?.sourceUrl ? (
                <ExternalLink href={dm.sourceUrl}>
                  <span className="text-[11px]">
                    {hostOf(dm.sourceUrl)}
                  </span>
                </ExternalLink>
              ) : (
                <span className="text-[11px] text-ink-30">
                  {lead.decisionMaker.via}
                </span>
              )}
            </span>
          ) : (
            <span className="text-ink-30">
              nobody identified — the authorized official is the fallback
            </span>
          )}
        </Row>

        <Row label="Address">
          <span>
            {lead.address.line1}
            <br />
            {lead.address.city}, {lead.address.state} {lead.address.zip}
          </span>
        </Row>

        <Row label="Practice size">
          {lead.providerCount ? (
            <span>
              <span className="tnum font-medium">{lead.providerCount}</span>{" "}
              individual NPIs at this address
              <span className="block text-[11px] text-ink-30">
                counted from the individuals scraped in the same area
              </span>
            </span>
          ) : (
            <span className="text-ink-30">unknown</span>
          )}
        </Row>

        <Row label="Enumerated">
          <span className="tnum">{formatDate(lead.enumeratedAt)}</span>
        </Row>

        <Row label="Taxonomy">
          <span className="tnum text-ink-70">{lead.taxonomyCode}</span>
          <span className="ml-2 text-ink-50">{lead.specialty}</span>
        </Row>
      </div>
    </Panel>
  );
}

/* ── score breakdown ───────────────────────────────────────────── */

export function ScoreBreakdown({
  snapshot,
  previous,
}: {
  snapshot: ScoreSnapshot;
  previous: ScoreSnapshot | null;
}) {
  const delta = previous ? snapshot.score - previous.score : 0;

  return (
    <Panel
      title="Why this grade"
      hint="recalculated after every scrape and enrichment"
      action={
        delta !== 0 ? (
          <span
            className={cn(
              "text-[11px] font-medium",
              delta > 0 ? "text-ok" : "text-bad",
            )}
          >
            {delta > 0 ? "+" : ""}
            {delta} since {formatDate(previous!.at)}
          </span>
        ) : null
      }
    >
      <div className="mb-3 flex items-end gap-3">
        <span className="tnum text-[32px] leading-none font-semibold tracking-[-0.03em]">
          {snapshot.score}
        </span>
        <span className="pb-1 text-[12px] text-ink-50">out of 100</span>
      </div>
      <MeterBar
        height={8}
        segments={[
          { key: "score", value: snapshot.score, className: "bg-ink" },
          {
            key: "rest",
            value: 100 - snapshot.score,
            className: "",
          },
        ]}
      />

      <ul className="mt-3 divide-y divide-line-soft">
        {snapshot.points.map((p) => (
          <li
            key={p.group}
            className="flex items-baseline justify-between gap-3 py-1.5"
          >
            <span className="text-[12px]">{p.label}</span>
            <span className="tnum text-[12px] font-semibold">+{p.points}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[11px] leading-relaxed text-ink-30">
        Within a group only the best row counts — provider type, specialty,
        size and contact each cap at one. The point values live in Settings.
      </p>
    </Panel>
  );
}

/* ── timeline ──────────────────────────────────────────────────── */

const EVENT_LABEL: Record<string, string> = {
  created: "Created",
  enriched: "Enriched",
  scored: "Scored",
  warmth_changed: "Warmth changed",
  note: "Note",
  email_logged: "Email logged",
  meeting: "Meeting",
  exported: "Exported",
  disqualified: "Disqualified",
};

const EVENT_TONE: Record<string, string> = {
  warmth_changed: "bg-accent",
  meeting: "bg-ok",
  disqualified: "bg-bad",
  note: "bg-ink",
};

export function Timeline({ events }: { events: LeadEvent[] }) {
  return (
    <Panel title="Timeline" hint="newest first" flush>
      <ol className="px-4 py-3">
        {events.map((e, i) => (
          <li key={e.id} className="relative flex gap-3 pb-3.5 last:pb-0">
            {i < events.length - 1 && (
              <span className="absolute top-3 bottom-0 left-[3.5px] w-px bg-line-soft" />
            )}
            <span
              className={cn(
                "relative mt-[5px] h-2 w-2 shrink-0 rounded-full",
                EVENT_TONE[e.type] ?? "bg-ink-30",
              )}
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-[12px] font-medium">
                  {EVENT_LABEL[e.type] ?? e.type}
                </span>
                {e.type === "warmth_changed" && (
                  <span className="text-[12px] text-ink-50">
                    {e.from?.replace("_", " ")} → {e.to?.replace("_", " ")}
                  </span>
                )}
                {e.type === "scored" && (
                  <span className="tnum text-[12px] text-ink-50">
                    {e.to} points
                  </span>
                )}
                <span className="tnum ml-auto text-[11px] text-ink-30">
                  {formatDateTime(e.at)}
                </span>
              </div>
              {e.note && (
                <p className="mt-0.5 text-[12px] leading-relaxed text-ink-70">
                  {e.note}
                </p>
              )}
            </div>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
