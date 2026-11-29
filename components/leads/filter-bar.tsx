"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState, useTransition } from "react";
import { GRADES, WARMTH } from "@/lib/constants";
import { activeFilterCount } from "@/lib/filters";
import { SORT_OPTIONS } from "@/lib/filters";
import type { Grade, LeadFilters, Warmth } from "@/lib/types";
import {
  Button,
  cn,
  GradeBadge,
  inputClass,
  SELECT_ARROW,
  selectClass,
} from "../ui";

/**
 * Filters are the URL. Every control rewrites the query string and lets the
 * server re-render the list, so a filtered view can be bookmarked, shared or
 * reloaded, and the Back button does what it should.
 */
export function FilterBar({
  filters,
  facets,
}: {
  filters: LeadFilters;
  facets: {
    specialties: string[];
    states: string[];
    sources: { id: string; name: string }[];
  };
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useState(filters.q ?? "");

  const push = useCallback(
    (mutate: (p: URLSearchParams) => void) => {
      const next = new URLSearchParams(params.toString());
      mutate(next);
      const qs = next.toString();
      startTransition(() => {
        router.push(qs ? `/leads?${qs}` : "/leads", { scroll: false });
      });
    },
    [params, router],
  );

  const setParam = (key: string, value: string | null) =>
    push((p) => {
      if (value === null || value === "") p.delete(key);
      else p.set(key, value);
    });

  const toggleList = (key: string, value: string) =>
    push((p) => {
      const current = (p.get(key) ?? "").split(",").filter(Boolean);
      const next = current.includes(value)
        ? current.filter((v) => v !== value)
        : [...current, value];
      if (next.length) p.set(key, next.join(","));
      else p.delete(key);
    });

  // Debounce the search box so typing does not fire a request per keystroke.
  useEffect(() => {
    const current = filters.q ?? "";
    if (query === current) return;
    const t = setTimeout(() => setParam("q", query || null), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const active = activeFilterCount(filters);

  return (
    <div
      className={cn(
        "panel mb-3 divide-y divide-line-soft transition-opacity",
        pending && "opacity-60",
      )}
    >
      {/* search + sort */}
      <div className="flex flex-wrap items-center gap-2 p-3">
        <div className="relative min-w-[240px] flex-1">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, NPI, city, email or contact"
            className={cn(inputClass, "w-full pl-8")}
          />
          <svg
            viewBox="0 0 16 16"
            className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-30"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
          >
            <circle cx="7" cy="7" r="4.5" />
            <path d="M10.5 10.5L14 14" />
          </svg>
        </div>

        <select
          value={filters.sort}
          onChange={(e) => setParam("sort", e.target.value)}
          className={cn(selectClass, "w-[200px]")}
          style={SELECT_ARROW}
          aria-label="Sort"
        >
          {SORT_OPTIONS.map((o) => (
            <option key={o.key} value={o.key}>
              {o.label}
            </option>
          ))}
        </select>

        {active > 0 && (
          <Button tone="quiet" size="sm" onClick={() => router.push("/leads")}>
            Clear {active} filter{active === 1 ? "" : "s"}
          </Button>
        )}
      </div>

      {/* grade + warmth chips */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 p-3">
        <div className="flex items-center gap-2">
          <span className="eyebrow w-[52px]">Grade</span>
          <div className="flex gap-1">
            {GRADES.map((g) => {
              const on = filters.grade.includes(g.key as Grade);
              return (
                <button
                  key={g.key}
                  onClick={() => toggleList("grade", g.key)}
                  title={g.action}
                  className={cn(
                    "flex h-7 items-center gap-1.5 rounded-md border px-2 text-[12px] transition-colors",
                    on
                      ? "border-accent bg-accent-wash text-accent-ink"
                      : "border-line bg-surface hover:border-ink-30",
                  )}
                >
                  <GradeBadge grade={g.key} size="sm" />
                  {g.key}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-start gap-2">
          <span className="eyebrow mt-2 w-[52px]">Warmth</span>
          <div className="flex flex-wrap gap-1">
            {WARMTH.map((w) => {
              const on = filters.warmth.includes(w.key as Warmth);
              return (
                <button
                  key={w.key}
                  onClick={() => toggleList("warmth", w.key)}
                  title={w.nextStep}
                  className={cn(
                    "h-7 rounded-md border px-2 text-[12px] transition-colors",
                    on
                      ? "border-accent bg-accent-wash text-accent-ink"
                      : "border-line bg-surface text-ink-70 hover:border-ink-30 hover:text-ink",
                  )}
                >
                  {w.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* dropdowns */}
      <div className="flex flex-wrap items-end gap-2 p-3">
        <Dropdown
          label="Specialty"
          value={filters.specialty ?? ""}
          onChange={(v) => setParam("specialty", v || null)}
          options={facets.specialties.map((s) => ({ value: s, label: s }))}
          anyLabel="Any specialty"
          width={200}
        />
        <Dropdown
          label="State"
          value={filters.state ?? ""}
          onChange={(v) => setParam("state", v || null)}
          options={facets.states.map((s) => ({ value: s, label: s }))}
          anyLabel="Any state"
          width={120}
        />
        <Dropdown
          label="Source"
          value={filters.sourceId ?? ""}
          onChange={(v) => setParam("source", v || null)}
          options={facets.sources.map((s) => ({
            value: s.id,
            label: s.name,
          }))}
          anyLabel="Any source"
          width={240}
        />
        <Dropdown
          label="Email"
          value={filters.hasEmail}
          onChange={(v) => setParam("hasEmail", v === "any" ? null : v)}
          options={[
            { value: "yes", label: "Has email" },
            { value: "no", label: "No email" },
          ]}
          anyLabel="Any"
          anyValue="any"
          width={140}
        />
        <Dropdown
          label="Sales-qualified"
          value={filters.qualified}
          onChange={(v) => setParam("qualified", v === "any" ? null : v)}
          options={[
            { value: "yes", label: "Qualified" },
            { value: "no", label: "Not yet" },
          ]}
          anyLabel="Any"
          anyValue="any"
          width={140}
        />

        <label className="ml-auto flex h-9 items-center gap-2 text-[12px] text-ink-70">
          <input
            type="checkbox"
            checked={filters.showDisqualified}
            onChange={(e) =>
              setParam("disqualified", e.target.checked ? "1" : null)
            }
            className="h-3.5 w-3.5 accent-[var(--color-accent)]"
          />
          Show disqualified
        </label>
      </div>
    </div>
  );
}

function Dropdown({
  label,
  value,
  onChange,
  options,
  anyLabel,
  anyValue = "",
  width,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  anyLabel: string;
  anyValue?: string;
  width: number;
}) {
  return (
    <label className="block" style={{ width }}>
      <span className="eyebrow mb-1 block">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(selectClass, "w-full")}
        style={SELECT_ARROW}
      >
        <option value={anyValue}>{anyLabel}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
