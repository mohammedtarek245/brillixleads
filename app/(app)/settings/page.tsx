import { SettingsForm } from "@/components/settings/settings-form";
import { SuppressionList } from "@/components/settings/suppression-list";
import { PageHeader, Panel, Tag } from "@/components/ui";
import { DISQUALIFYING_TAXONOMIES } from "@/lib/constants";
import { getSettings, listExports, listSuppressions } from "@/lib/data";
import { formatDateTime } from "@/lib/format";

const DISQUALIFIERS = [
  {
    label: "Hospitals, labs, pharmacies, equipment suppliers, ambulance services",
    how: "Matched on taxonomy code, automatically",
  },
  {
    label: "Cash-only, concierge or direct primary care practices",
    how: "Found by words on the website, confirmed by you",
  },
  {
    label: "Practices owned by a hospital or health system",
    how: "Marked by you — they usually bill in-house",
  },
  {
    label: "Existing clients of the billing company",
    how: "Their NPIs or domains go on the suppression list",
  },
  {
    label: "Anyone who asked not to be contacted",
    how: "Opt-out is final",
  },
];

export default async function SettingsPage() {
  const [settings, suppressions, exports] = await Promise.all([
    getSettings(),
    listSuppressions(),
    listExports(),
  ]);

  return (
    <>
      <PageHeader
        title="Settings"
        subtitle="The specialty lists, states and point values all live here, so the billing team can change what counts as a good lead without touching code."
      />

      <div className="grid gap-3 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <SettingsForm initial={settings} />
        </div>

        <div className="space-y-3">
          <SuppressionList items={suppressions} />

          <Panel title="Disqualified, whatever the score" flush>
            <ul className="divide-y divide-line-soft">
              {DISQUALIFIERS.map((d) => (
                <li key={d.label} className="px-4 py-2.5">
                  <p className="text-[12px] font-medium">{d.label}</p>
                  <p className="mt-0.5 text-[11px] text-ink-50">{d.how}</p>
                </li>
              ))}
            </ul>
            <div className="border-t border-line-soft px-4 py-3">
              <span className="eyebrow mb-1.5 block">
                Taxonomy codes that disqualify
              </span>
              <div className="flex flex-wrap gap-1">
                {DISQUALIFYING_TAXONOMIES.map((code) => (
                  <Tag key={code}>{code}</Tag>
                ))}
              </div>
              <p className="mt-2 text-[11px] text-ink-50">
                A disqualified lead keeps its record and its reason. It never
                shows in a work list.
              </p>
            </div>
          </Panel>

          <Panel title="Export log" flush>
            <ul className="divide-y divide-line-soft">
              {exports.map((e) => (
                <li key={e.id} className="px-4 py-2.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="tnum truncate text-[12px] font-medium">
                      {e.fileName}
                    </span>
                    <span className="tnum shrink-0 text-[11px] text-ink-30">
                      {e.rowCount} rows
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-baseline justify-between gap-2 text-[11px] text-ink-50">
                    <span>
                      {e.preset} columns ·{" "}
                      {Object.entries(e.filters)
                        .map(([k, v]) => `${k}=${v}`)
                        .join(", ") || "no filters"}
                    </span>
                    <span className="tnum shrink-0 text-ink-30">
                      {formatDateTime(e.at)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
            <p className="border-t border-line-soft px-4 py-2.5 text-[11px] text-ink-50">
              Each export is logged with its filters, columns and row count,
              and shows up on every lead's timeline.
            </p>
          </Panel>
        </div>
      </div>
    </>
  );
}
