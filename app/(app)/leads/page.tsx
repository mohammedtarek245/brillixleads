import { FilterBar } from "@/components/leads/filter-bar";
import { LeadsTable } from "@/components/leads/leads-table";
import { PageHeader } from "@/components/ui";
import { getFilterFacets, listLeads } from "@/lib/data";
import { parseFilters, toQuery } from "@/lib/filters";
import { todayIso } from "@/lib/format";

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const filters = parseFilters(params);
  const [{ rows, total, grandTotal }, facets] = await Promise.all([
    listLeads(filters),
    getFilterFacets(),
  ]);

  const query = toQuery(filters);
  const filtersForLog = Object.fromEntries(
    new URLSearchParams(query.replace(/^\?/, "")).entries(),
  );

  return (
    <>
      <PageHeader
        title="Leads"
        subtitle="One row per practice or provider. Filters live in the URL, so a list worth coming back to can be bookmarked."
      />

      <FilterBar filters={filters} facets={facets} />

      <LeadsTable
        rows={rows}
        today={todayIso()}
        total={total}
        grandTotal={grandTotal}
        filterQuery={query}
        filtersForLog={filtersForLog}
        dHidden={filters.grade.length === 0}
      />
    </>
  );
}
