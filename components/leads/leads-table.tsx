"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import {
  recordExportAction,
  requeueEnrichmentAction,
  setWarmthBulkAction,
  suppressLeadsAction,
} from "@/app/actions";
import { EXPORT_COLUMNS, EXPORT_PRESETS, WARMTH_SELECTABLE, warmthMeta } from "@/lib/constants";
import { buildCsv, downloadCsv, exportableLeads, exportFileName } from "@/lib/csv";
import { isSalesQualified } from "@/lib/filters";
import { formatDue, hostOf } from "@/lib/format";
import type { Lead, Warmth } from "@/lib/types";
import {
  Button,
  cn,
  ConfidenceMeter,
  GradeBadge,
  SELECT_ARROW,
  selectClass,
  WarmthPill,
} from "../ui";

export function LeadsTable({
  rows,
  today,
  total,
  grandTotal,
  filterQuery,
  filtersForLog,
  dHidden,
}: {
  rows: Lead[];
  today: string;
  total: number;
  grandTotal: number;
  filterQuery: string;
  filtersForLog: Record<string, string>;
  /** true when no grade chip is on, so grade D is being left out */
  dHidden: boolean;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, startTransition] = useTransition();
  const [exportOpen, setExportOpen] = useState(false);
  const [customColumns, setCustomColumns] = useState<string[]>(
    EXPORT_PRESETS.outreach,
  );
  const [flash, setFlash] = useState<string | null>(null);

  const allSelected = rows.length > 0 && selected.size === rows.length;
  const selectedLeads = useMemo(
    () => rows.filter((r) => selected.has(r.id)),
    [rows, selected],
  );

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const toggleAll = () =>
    setSelected(allSelected ? new Set() : new Set(rows.map((r) => r.id)));

  const say = (msg: string) => {
    setFlash(msg);
    setTimeout(() => setFlash(null), 3200);
  };

  const runExport = (preset: "outreach" | "full" | "custom") => {
    const columns =
      preset === "custom" ? customColumns : EXPORT_PRESETS[preset];
    const source = selectedLeads.length ? selectedLeads : rows;
    const exportable = exportableLeads(source);
    const fileName = exportFileName(today);
    downloadCsv(buildCsv(exportable, columns), fileName);
    setExportOpen(false);
    startTransition(async () => {
      await recordExportAction({
        filters: filtersForLog,
        preset,
        columns,
        rowCount: exportable.length,
        fileName,
        leadIds: exportable.map((l) => l.id),
      });
    });
    const skipped = source.length - exportable.length;
    say(
      `Exported ${exportable.length} lead${exportable.length === 1 ? "" : "s"} to ${fileName}` +
        (skipped ? ` · ${skipped} opted-out or disqualified left out` : ""),
    );
  };

  const bulkWarmth = (warmth: Warmth) => {
    const ids = [...selected];
    startTransition(async () => {
      await setWarmthBulkAction(ids, warmth);
      setSelected(new Set());
    });
    say(`${ids.length} lead(s) set to ${warmthMeta(warmth).label}`);
  };

  return (
    <div className="panel overflow-hidden">
      {/* toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft px-3 py-2.5">
        <div className="text-[12px] text-ink-50">
          <span className="tnum font-medium text-ink">{total}</span> of{" "}
          <span className="tnum">{grandTotal}</span> leads
          {filterQuery && <span className="text-ink-30"> · filtered</span>}
          {dHidden && (
            <Link
              href="/leads?grade=A,B,C,D"
              className="text-ink-30 underline decoration-line underline-offset-2 hover:text-ink-50"
              title="Grade D scores under 30 and is hidden by default"
            >
              {" "}
              · grade D hidden
            </Link>
          )}
        </div>

        <div className="relative flex items-center gap-2">
          {flash && (
            <span className="max-w-[420px] truncate text-[12px] text-ok">
              {flash}
            </span>
          )}
          <Button
            size="sm"
            onClick={() => setExportOpen((v) => !v)}
            disabled={rows.length === 0}
          >
            Export CSV
            <svg
              viewBox="0 0 10 6"
              className="h-1.5 w-2.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            >
              <path d="M1 1l4 4 4-4" />
            </svg>
          </Button>

          {exportOpen && (
            <div className="panel absolute top-9 right-0 z-20 w-[300px] p-3 shadow-[0_8px_24px_rgba(10,10,10,0.1)]">
              <div className="eyebrow mb-2">
                Export {selectedLeads.length ? "selection" : "this list"}
              </div>
              <button
                onClick={() => runExport("outreach")}
                className="w-full rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-sunken"
              >
                <span className="font-medium">Outreach</span>
                <span className="block text-[11px] text-ink-50">
                  Name, contact, email, phone, city, grade, warmth
                </span>
              </button>
              <button
                onClick={() => runExport("full")}
                className="w-full rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-sunken"
              >
                <span className="font-medium">Full</span>
                <span className="block text-[11px] text-ink-50">
                  Every column plus the score
                </span>
              </button>

              <div className="mt-2 border-t border-line-soft pt-2">
                <div className="eyebrow mb-1.5">Custom</div>
                <div className="max-h-44 overflow-auto pr-1">
                  {EXPORT_COLUMNS.map((c) => (
                    <label
                      key={c.key}
                      className="flex items-center gap-2 py-0.5 text-[12px]"
                    >
                      <input
                        type="checkbox"
                        checked={customColumns.includes(c.key)}
                        onChange={(e) =>
                          setCustomColumns((prev) =>
                            e.target.checked
                              ? [...prev, c.key]
                              : prev.filter((k) => k !== c.key),
                          )
                        }
                        className="h-3.5 w-3.5 accent-[var(--color-accent)]"
                      />
                      {c.label}
                    </label>
                  ))}
                </div>
                <Button
                  size="sm"
                  tone="primary"
                  className="mt-2 w-full"
                  disabled={customColumns.length === 0}
                  onClick={() => runExport("custom")}
                >
                  Export {customColumns.length} columns
                </Button>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-ink-30">
                UTF-8 with a BOM so Excel opens it correctly. Opted-out and
                disqualified leads are never exported.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* bulk bar */}
      {selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-line-soft bg-accent-wash px-3 py-2">
          <span className="text-[12px] font-medium text-accent-ink">
            {selected.size} selected
          </span>
          <select
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) bulkWarmth(e.target.value as Warmth);
              e.currentTarget.value = "";
            }}
            className={cn(selectClass, "h-7 w-[150px] text-[12px]")}
            style={SELECT_ARROW}
          >
            <option value="">Set warmth…</option>
            {WARMTH_SELECTABLE.map((w) => (
              <option key={w} value={w}>
                {warmthMeta(w).label}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            disabled={pending}
            onClick={() => {
              const ids = [...selected];
              startTransition(async () => {
                await requeueEnrichmentAction(ids);
                setSelected(new Set());
              });
              say(`${ids.length} lead(s) queued for re-enrichment`);
            }}
          >
            Enrich again
          </Button>
          <Button
            size="sm"
            tone="danger"
            disabled={pending}
            onClick={() => {
              const ids = [...selected];
              startTransition(async () => {
                await suppressLeadsAction(ids, "opted_out");
                setSelected(new Set());
              });
              say(`${ids.length} lead(s) added to the suppression list`);
            }}
          >
            Add to suppression list
          </Button>
          <Button
            size="sm"
            tone="quiet"
            onClick={() => setSelected(new Set())}
            className="ml-auto"
          >
            Clear
          </Button>
        </div>
      )}

      {/* table */}
      {rows.length === 0 ? (
        <div className="px-4 py-10 text-center">
          <p className="text-[13px] text-ink-50">
            No leads match these filters.
          </p>
          <Link
            href="/leads"
            className="mt-2 inline-block text-[13px] text-accent-ink underline underline-offset-2"
          >
            Clear the filters
          </Link>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1180px] border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-line bg-sunken/60">
                <Th className="w-9 pl-3">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleAll}
                    aria-label="Select all"
                    className="h-3.5 w-3.5 accent-[var(--color-accent)]"
                  />
                </Th>
                <Th className="min-w-[236px]">Name</Th>
                <Th className="w-[132px]">Specialty</Th>
                <Th className="w-[148px]">Location</Th>
                <Th className="w-14 text-center">Grade</Th>
                <Th className="w-16 text-right">Fit</Th>
                <Th className="w-[118px]">Warmth</Th>
                <Th>Email</Th>
                <Th className="w-[162px]">Decision maker</Th>
                <Th className="w-[108px]">Follow-up</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((lead) => {
                const due = formatDue(lead.nextFollowUp, today);
                const dq = Boolean(lead.disqualifiedReason);
                return (
                  <tr
                    key={lead.id}
                    className={cn(
                      "border-b border-line-soft last:border-0 hover:bg-sunken/70",
                      selected.has(lead.id) && "bg-accent-wash/50",
                      dq && "opacity-55",
                    )}
                  >
                    <Td className="pl-3">
                      <input
                        type="checkbox"
                        checked={selected.has(lead.id)}
                        onChange={() => toggle(lead.id)}
                        aria-label={`Select ${lead.name}`}
                        className="h-3.5 w-3.5 accent-[var(--color-accent)]"
                      />
                    </Td>
                    <Td>
                      <Link
                        href={`/leads/${lead.id}${filterQuery}`}
                        className="font-medium hover:text-accent-ink hover:underline hover:underline-offset-2"
                      >
                        {lead.name}
                      </Link>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] whitespace-nowrap text-ink-30">
                        <span>{lead.kind === "org" ? "NPI-2" : "NPI-1"}</span>
                        {lead.providerCount ? (
                          <span>· {lead.providerCount} providers</span>
                        ) : null}
                        {isSalesQualified(lead) && (
                          <span className="text-ok">· sales-qualified</span>
                        )}
                        {dq && (
                          <span
                            className="text-bad"
                            title={lead.disqualifiedReason ?? ""}
                          >
                            · disqualified
                          </span>
                        )}
                      </div>
                    </Td>
                    <Td className="text-ink-70">{lead.specialty}</Td>
                    <Td className="whitespace-nowrap text-ink-70">
                      {lead.address.city}, {lead.address.state}
                      <span className="tnum block text-[11px] text-ink-30">
                        {lead.address.zip}
                      </span>
                    </Td>
                    <Td className="text-center">
                      <GradeBadge grade={lead.grade} title />
                    </Td>
                    <Td className="tnum text-right font-medium">
                      {lead.fitScore}
                    </Td>
                    <Td>
                      <WarmthPill warmth={lead.warmth} dense />
                    </Td>
                    <Td>
                      {lead.email ? (
                        <span className="flex items-center gap-2">
                          <span className="max-w-[190px] truncate text-ink-70">
                            {lead.email}
                          </span>
                          {lead.emailConfidence && (
                            <ConfidenceMeter
                              level={lead.emailConfidence}
                              label={false}
                            />
                          )}
                        </span>
                      ) : lead.website ? (
                        <span className="block max-w-[230px] truncate text-[12px] whitespace-nowrap text-ink-30">
                          {hostOf(lead.website)} · no email
                        </span>
                      ) : (
                        <span className="text-[12px] text-ink-30">
                          not enriched
                        </span>
                      )}
                    </Td>
                    <Td>
                      {lead.decisionMaker ? (
                        <>
                          <span className="block truncate text-ink-70">
                            {lead.decisionMaker.name}
                          </span>
                          <span className="block truncate text-[11px] text-ink-30">
                            {lead.decisionMaker.title}
                          </span>
                        </>
                      ) : (
                        <span className="text-[12px] text-ink-30">—</span>
                      )}
                    </Td>
                    <Td
                      className={cn(
                        "text-[12px]",
                        due.late ? "font-medium text-bad" : "text-ink-50",
                      )}
                    >
                      {due.label}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Th({
  children,
  className,
}: {
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <th
      className={cn(
        "px-2.5 py-2 text-left align-middle text-[10px] font-semibold tracking-[0.08em] whitespace-nowrap text-ink-50 uppercase",
        className,
      )}
    >
      {children}
    </th>
  );
}

function Td({
  children,
  className,
}: {
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <td className={cn("px-2.5 py-2.5 align-top", className)}>{children}</td>
  );
}
