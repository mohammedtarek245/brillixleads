import Link from "next/link";
import {
  EmptyState,
  LinkButton,
  PageHeader,
  Panel,
  RunStatusDot,
  Tag,
} from "@/components/ui";
import { listRuns, listSources } from "@/lib/data";
import { formatDate, formatDateTime } from "@/lib/format";
import type { CsvConfig, DataSource, NpiConfig } from "@/lib/types";

const describe = (source: DataSource): string => {
  if (source.type === "csv") {
    const c = source.config as CsvConfig;
    const mapped = Object.values(c.mapping).filter((v) => v !== "ignore");
    return `${c.fileName} · ${mapped.length} columns mapped · duplicates: ${c.duplicates}`;
  }
  const c = source.config as NpiConfig;
  const parts = [
    c.providerType === "both"
      ? "organisations and individuals"
      : c.providerType === "org"
        ? "organisations (NPI-2)"
        : "individuals (NPI-1)",
    c.specialties.length ? c.specialties.join(", ") : "all specialties",
    c.states.join(", "),
  ];
  if (c.zipPrefixes.length) parts.push(`ZIP ${c.zipPrefixes.join(", ")}*`);
  return parts.join(" · ");
};

export default async function SourcesPage() {
  const [sources, runs] = await Promise.all([listSources(), listRuns()]);

  return (
    <>
      <PageHeader
        title="Data sources"
        subtitle="A data source is a saved set of filters for one API. Build it in a form, press Scrape, and the worker fetches every matching record."
        actions={
          <>
            <LinkButton href="/sources/import">Upload CSV</LinkButton>
            <LinkButton href="/sources/new" tone="primary">
              New NPI source
            </LinkButton>
          </>
        }
      />

      <div className="grid gap-3 xl:grid-cols-3">
        <div className="space-y-3 xl:col-span-2">
          <Panel title="Saved sources" flush>
            {sources.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title="No data sources yet. Add one and press Scrape."
                  href="/sources/new"
                  actionLabel="New NPI source"
                />
              </div>
            ) : (
              <ul className="hairline-grid">
                {sources.map((source) => (
                  <li key={source.id}>
                    <Link
                      href={`/sources/${source.id}`}
                      className="block px-4 py-3 hover:bg-sunken"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-[13px] font-medium">
                              {source.name}
                            </span>
                            <Tag tone={source.type === "csv" ? "neutral" : "accent"}>
                              {source.type === "csv" ? "CSV" : "NPI Registry"}
                            </Tag>
                          </div>
                          <p className="mt-1 truncate text-[11px] text-ink-50">
                            {describe(source)}
                          </p>
                        </div>
                        <div className="tnum shrink-0 text-right text-[11px] text-ink-50">
                          <div>
                            {source.recordsFetched.toLocaleString()} records
                          </div>
                          <div>{source.leadsTotal} leads</div>
                          <div className="text-ink-30">
                            last run {formatDate(source.lastRunAt)}
                          </div>
                        </div>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Run history" flush>
            <ul className="hairline-grid">
              {runs.map((run) => (
                <li key={run.id}>
                  <Link
                    href={`/sources/${run.sourceId}/runs/${run.id}`}
                    className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 hover:bg-sunken"
                  >
                    <span className="w-[160px] shrink-0">
                      <RunStatusDot status={run.status} />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[12px] font-medium">
                      {run.sourceName}
                    </span>
                    <span className="tnum text-[11px] text-ink-50">
                      {run.queriesDone}/{run.queriesPlanned} queries
                    </span>
                    <span className="tnum text-[11px] text-ink-50">
                      {run.recordsFetched.toLocaleString()} records
                    </span>
                    <span className="tnum text-[11px] text-ok">
                      +{run.leadsNew}
                    </span>
                    <span className="tnum w-[104px] text-right text-[11px] text-ink-30">
                      {formatDateTime(run.startedAt)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        </div>

        <div className="space-y-3">
          <Panel title="How a source stays no-code">
            <p className="text-[12px] leading-relaxed text-ink-70">
              Each source type is one small file holding a Zod schema of its
              filters. The form on the next screen is drawn from that schema,
              so the user only ever sees fields. Adding a source type later
              means one new file, not a new screen.
            </p>
            <div className="mt-3 border-t border-line-soft pt-3">
              <div className="eyebrow mb-1.5">Shipping in v1</div>
              <div className="flex flex-wrap gap-1.5">
                <Tag tone="accent">NPI Registry</Tag>
                <Tag>CSV upload</Tag>
              </div>
              <div className="eyebrow mt-3 mb-1.5">Later</div>
              <p className="text-[11px] text-ink-50">
                Paid data sources and paid enrichment APIs are deliberately
                out of v1 — everything here costs $0 a month.
              </p>
            </div>
          </Panel>

          <Panel title="The round trip">
            <p className="text-[12px] leading-relaxed text-ink-70">
              Export the Outreach list, send the emails from any tool, then
              update the warmth column and import the file back. Matching on
              Brillix ID updates warmth on every lead in one go, and each
              change is logged on that lead's timeline.
            </p>
            <div className="mt-3">
              <LinkButton href="/sources/import" size="sm">
                Import a file back
              </LinkButton>
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}
