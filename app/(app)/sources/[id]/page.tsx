import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Button,
  EmptyState,
  LinkButton,
  PageHeader,
  Panel,
  RunStatusDot,
  Tag,
} from "@/components/ui";
import { getSource, listRuns } from "@/lib/data";
import { formatDate, formatDateTime } from "@/lib/format";
import type { CsvConfig, NpiConfig } from "@/lib/types";

export default async function SourcePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const source = await getSource(id);
  if (!source) notFound();
  const runs = await listRuns(id);

  const npi = source.type === "npi" ? (source.config as NpiConfig) : null;
  const csv = source.type === "csv" ? (source.config as CsvConfig) : null;

  return (
    <>
      <PageHeader
        title={source.name}
        subtitle={
          <span className="flex items-center gap-2">
            <Tag tone={source.type === "csv" ? "neutral" : "accent"}>
              {source.type === "csv" ? "CSV upload" : "NPI Registry"}
            </Tag>
            <span>
              {source.recordsFetched.toLocaleString()} records fetched ·{" "}
              {source.leadsTotal} leads · last run {formatDate(source.lastRunAt)}
            </span>
          </span>
        }
        actions={
          <>
            <LinkButton href={`/leads?source=${source.id}`}>
              See its leads
            </LinkButton>
            <Button tone="primary">Scrape again</Button>
          </>
        }
      />

      <div className="grid gap-3 xl:grid-cols-3">
        <div className="space-y-3 xl:col-span-2">
          <Panel title="Runs" flush>
            {runs.length === 0 ? (
              <div className="p-4">
                <EmptyState title="This source has never run. Press Scrape again." />
              </div>
            ) : (
              <ul className="hairline-grid">
                {runs.map((run) => (
                  <li key={run.id}>
                    <Link
                      href={`/sources/${source.id}/runs/${run.id}`}
                      className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 hover:bg-sunken"
                    >
                      <span className="w-[150px] shrink-0">
                        <RunStatusDot status={run.status} />
                      </span>
                      <span className="tnum flex-1 text-[11px] text-ink-50">
                        {run.queriesDone}/{run.queriesPlanned} queries ·{" "}
                        {run.recordsFetched.toLocaleString()} records
                      </span>
                      <span className="tnum text-[11px] text-ok">
                        +{run.leadsNew} new
                      </span>
                      <span className="tnum text-[11px] text-ink-50">
                        ~{run.leadsUpdated} updated
                      </span>
                      <span className="tnum w-[104px] text-right text-[11px] text-ink-30">
                        {formatDateTime(run.startedAt)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          {csv && (
            <Panel title="Saved column mapping" flush>
              <table className="w-full text-[12px]">
                <tbody className="divide-y divide-line-soft">
                  {Object.entries(csv.mapping).map(([header, field]) => (
                    <tr key={header}>
                      <td className="w-1/2 px-4 py-2 font-medium">{header}</td>
                      <td
                        className={
                          field === "ignore"
                            ? "px-4 py-2 text-ink-30"
                            : "px-4 py-2 text-ink-70"
                        }
                      >
                        → {field}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="border-t border-line-soft px-4 py-2.5 text-[11px] text-ink-50">
                Next month's file from the same place needs no setup.
              </p>
            </Panel>
          )}
        </div>

        <div className="space-y-3">
          <Panel title="Filters">
            {npi && (
              <dl className="divide-y divide-line-soft text-[12px]">
                <Row label="Provider type">
                  {npi.providerType === "both"
                    ? "Organisations and individuals"
                    : npi.providerType === "org"
                      ? "Organisations (NPI-2)"
                      : "Individuals (NPI-1)"}
                </Row>
                <Row label="Specialties">
                  {npi.specialties.length ? (
                    <span className="flex flex-wrap gap-1">
                      {npi.specialties.map((s) => (
                        <Tag key={s}>{s}</Tag>
                      ))}
                    </span>
                  ) : (
                    <span className="text-ink-30">all</span>
                  )}
                </Row>
                <Row label="States">
                  <span className="flex flex-wrap gap-1">
                    {npi.states.map((s) => (
                      <Tag key={s}>{s}</Tag>
                    ))}
                  </span>
                </Row>
                <Row label="ZIP prefixes">
                  {npi.zipPrefixes.length ? (
                    <span className="tnum">
                      {npi.zipPrefixes.map((z) => `${z}*`).join(", ")}
                    </span>
                  ) : (
                    <span className="text-ink-30">none</span>
                  )}
                </Row>
                <Row label="Address type">
                  {npi.addressType === "practice"
                    ? "Practice location"
                    : "Mailing"}
                </Row>
              </dl>
            )}
            {csv && (
              <dl className="divide-y divide-line-soft text-[12px]">
                <Row label="File">{csv.fileName}</Row>
                <Row label="Separator">
                  <span className="font-mono">{csv.delimiter}</span>
                </Row>
                <Row label="Duplicates">{csv.duplicates}</Row>
              </dl>
            )}
            <div className="mt-3 border-t border-line-soft pt-3">
              <Button size="sm">Edit filters</Button>
            </div>
          </Panel>

          <Panel title="Raw records">
            <p className="text-[12px] leading-relaxed text-ink-70">
              Every response is kept exactly as the source returned it, so
              fields can be re-mapped later without scraping again. Leads are
              matched on NPI number, which is why running a source twice
              updates leads instead of creating duplicates.
            </p>
          </Panel>
        </div>
      </div>
    </>
  );
}

function Row({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 py-2">
      <dt className="w-[96px] shrink-0 text-ink-50">{label}</dt>
      <dd className="min-w-0 flex-1">{children}</dd>
    </div>
  );
}
