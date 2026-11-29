"use client";

import { useMemo, useState, useTransition } from "react";
import { saveSettingsAction } from "@/app/actions";
import { SPECIALTY_OPTIONS, STATE_OPTIONS } from "@/lib/constants";
import type { ScoringPoints, Settings } from "@/lib/types";
import { Button, cn, Field, inputClass, Panel, Tag } from "../ui";

/** The groups the fit score is built from. Within a group only the best row
 *  counts, so the maximum is the sum of each group's biggest value. */
const GROUPS: {
  key: string;
  label: string;
  why: string;
  rows: { key: keyof ScoringPoints; label: string }[];
}[] = [
  {
    key: "provider_type",
    label: "Provider type",
    why: "A group practice buys services; a solo provider rarely does.",
    rows: [
      { key: "orgNpi", label: "Organisation NPI (NPI-2)" },
      { key: "individualInGroup", label: "Individual inside a group" },
      { key: "soloIndividual", label: "Solo individual NPI" },
    ],
  },
  {
    key: "specialty",
    label: "Specialty",
    why: "High-value or complex claims, where billing errors cost the most.",
    rows: [
      { key: "targetSpecialty", label: "Target specialty" },
      { key: "nearbySpecialty", label: "Nearby specialty" },
    ],
  },
  {
    key: "size",
    label: "Practice size",
    why: "Large enough to have billing pain, too small for an in-house team.",
    rows: [
      { key: "size2to20", label: "2 to 20 providers" },
      { key: "size21to50", label: "21 to 50 providers" },
    ],
  },
  {
    key: "recency",
    label: "Recency",
    why: "New practices are setting up billing now.",
    rows: [
      { key: "recentlyEnumerated", label: "Enumerated in the last 24 months" },
    ],
  },
  {
    key: "state",
    label: "State",
    why: "Where the billing company wants to sell first.",
    rows: [{ key: "targetState", label: "In a target state" }],
  },
  {
    key: "contact",
    label: "Contact",
    why: "A lead you cannot reach is not a lead.",
    rows: [
      { key: "emailOnDomain", label: "Email at the practice's domain" },
      { key: "phoneOnly", label: "Phone only, no email" },
    ],
  },
  {
    key: "decision_maker",
    label: "Decision maker",
    why: "Someone who can say yes.",
    rows: [{ key: "decisionMaker", label: "Decision maker identified" }],
  },
];

export function SettingsForm({ initial }: { initial: Settings }) {
  const [form, setForm] = useState<Settings>(initial);
  const [pending, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);

  const maxScore = useMemo(
    () =>
      GROUPS.reduce(
        (sum, g) =>
          sum + Math.max(...g.rows.map((r) => Number(form.points[r.key]) || 0)),
        0,
      ),
    [form.points],
  );

  const setPoint = (key: keyof ScoringPoints, value: number) =>
    setForm((f) => ({ ...f, points: { ...f.points, [key]: value } }));

  /** A specialty is target, nearby or neither — never two at once. */
  const cycleSpecialty = (s: string) => {
    setForm((f) => {
      const isTarget = f.targetSpecialties.includes(s);
      const isNearby = f.nearbySpecialties.includes(s);
      if (isTarget) {
        return {
          ...f,
          targetSpecialties: f.targetSpecialties.filter((x) => x !== s),
          nearbySpecialties: [...f.nearbySpecialties, s],
        };
      }
      if (isNearby) {
        return {
          ...f,
          nearbySpecialties: f.nearbySpecialties.filter((x) => x !== s),
        };
      }
      return { ...f, targetSpecialties: [...f.targetSpecialties, s] };
    });
  };

  const toggleState = (s: string) =>
    setForm((f) => ({
      ...f,
      targetStates: f.targetStates.includes(s)
        ? f.targetStates.filter((x) => x !== s)
        : [...f.targetStates, s],
    }));

  const save = () =>
    startTransition(async () => {
      await saveSettingsAction(form);
      setSaved(true);
      setTimeout(() => setSaved(false), 2600);
    });

  const dirty = JSON.stringify(form) !== JSON.stringify(initial);

  return (
    <div className="space-y-3">
      <Panel
        title="Targeting"
        hint="click once for target, twice for nearby, three times for neither"
      >
        <div className="mb-4">
          <span className="eyebrow mb-2 block">Specialties</span>
          <div className="flex flex-wrap gap-1.5">
            {SPECIALTY_OPTIONS.map((s) => {
              const target = form.targetSpecialties.includes(s);
              const nearby = form.nearbySpecialties.includes(s);
              return (
                <button
                  key={s}
                  onClick={() => cycleSpecialty(s)}
                  className={cn(
                    "h-7 rounded-md border px-2.5 text-[12px] transition-colors",
                    target &&
                      "border-accent bg-accent font-medium text-white",
                    nearby &&
                      "border-accent/30 bg-accent-wash text-accent-ink",
                    !target &&
                      !nearby &&
                      "border-line bg-surface text-ink-50 hover:border-ink-30",
                  )}
                >
                  {s}
                  {target && (
                    <span className="tnum ml-1.5 opacity-70">
                      +{form.points.targetSpecialty}
                    </span>
                  )}
                  {nearby && (
                    <span className="tnum ml-1.5 opacity-70">
                      +{form.points.nearbySpecialty}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-[11px] text-ink-50">
            {form.targetSpecialties.length} target ·{" "}
            {form.nearbySpecialties.length} nearby · the rest score nothing on
            specialty
          </p>
        </div>

        <div>
          <span className="eyebrow mb-2 block">Target states</span>
          <div className="flex flex-wrap gap-1.5">
            {STATE_OPTIONS.map((s) => {
              const on = form.targetStates.includes(s);
              return (
                <button
                  key={s}
                  onClick={() => toggleState(s)}
                  className={cn(
                    "h-7 w-10 rounded-md border text-[12px] transition-colors",
                    on
                      ? "border-accent bg-accent font-medium text-white"
                      : "border-line bg-surface text-ink-50 hover:border-ink-30",
                  )}
                >
                  {s}
                </button>
              );
            })}
          </div>
        </div>
      </Panel>

      <Panel
        title="Point values"
        hint="the billing team changes the rules here, not in code"
        action={
          <span
            className={cn(
              "text-[11px]",
              maxScore === 100 ? "text-ink-50" : "text-warn",
            )}
          >
            maximum possible: <span className="tnum font-medium">{maxScore}</span>
            {maxScore !== 100 && " — grades assume 100"}
          </span>
        }
      >
        <div className="grid gap-x-6 gap-y-4 md:grid-cols-2">
          {GROUPS.map((g) => (
            <div key={g.key}>
              <div className="mb-1.5 flex items-baseline gap-2">
                <span className="text-[12px] font-semibold">{g.label}</span>
                <Tag>
                  {g.rows.length === 1
                    ? "one row"
                    : `best of ${g.rows.length} counts`}
                </Tag>
              </div>
              <p className="mb-2 text-[11px] text-ink-50">{g.why}</p>
              <div className="space-y-1.5">
                {g.rows.map((row) => (
                  <label
                    key={row.key}
                    className="flex items-center justify-between gap-3"
                  >
                    <span className="text-[12px] text-ink-70">{row.label}</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={form.points[row.key]}
                      onChange={(e) =>
                        setPoint(row.key, Number(e.target.value))
                      }
                      className={cn(inputClass, "tnum h-7 w-16 text-right")}
                    />
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Panel>

      <Panel title="Enrichment budget">
        <div className="grid gap-4 md:grid-cols-2">
          <Field
            label="Tavily searches a month"
            hint="free plan is 1,000"
          >
            <input
              type="number"
              min={0}
              value={form.tavilyMonthlyCap}
              onChange={(e) =>
                setForm({ ...form, tavilyMonthlyCap: Number(e.target.value) })
              }
              className={cn(inputClass, "tnum w-32")}
            />
          </Field>
          <div className="text-[11px] leading-relaxed text-ink-50">
            One search finds one practice website. Reading the site, the
            Gemini fallback and the MX check all cost nothing, so this is the
            only number that limits how many leads can be enriched in a month.
            Enrichment stops 50 short of the cap, leaving a margin for manual
            checks, and the best-fitting leads are enriched first.
          </div>
        </div>
      </Panel>

      <div className="flex items-center gap-3">
        <Button tone="primary" onClick={save} disabled={pending || !dirty}>
          {pending ? "Saving…" : "Save settings"}
        </Button>
        {saved && (
          <span className="text-[12px] text-ok">
            Saved. Scores recalculate on the next scrape or enrichment.
          </span>
        )}
        {dirty && !saved && (
          <span className="text-[12px] text-ink-50">Unsaved changes</span>
        )}
      </div>
    </div>
  );
}
