"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { SPECIALTY_OPTIONS, STATE_OPTIONS } from "@/lib/constants";
import type { NpiConfig } from "@/lib/types";
import {
  Button,
  cn,
  Field,
  inputClass,
  Panel,
  SELECT_ARROW,
  selectClass,
  Tag,
} from "../ui";

/**
 * The NPI source form. Every field here is drawn from the source type's Zod
 * schema in the worker — adding a source type means one new file, not a new
 * screen. Until that wiring lands this component holds the same shape by
 * hand, so swapping to a schema-driven renderer is a local change.
 */
export function SourceForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [providerType, setProviderType] =
    useState<NpiConfig["providerType"]>("org");
  const [specialties, setSpecialties] = useState<string[]>([]);
  const [states, setStates] = useState<string[]>(["FL"]);
  const [zipPrefixes, setZipPrefixes] = useState<string[]>([]);
  const [zipDraft, setZipDraft] = useState("");
  const [addressType, setAddressType] =
    useState<NpiConfig["addressType"]>("practice");
  const [tested, setTested] = useState(false);
  const [queued, setQueued] = useState(false);

  const toggle = (
    list: string[],
    set: (v: string[]) => void,
    value: string,
  ) =>
    set(
      list.includes(value) ? list.filter((v) => v !== value) : [...list, value],
    );

  /** One search per specialty and state; ZIP prefixes multiply it. */
  const plannedQueries = useMemo(() => {
    const s = Math.max(1, specialties.length);
    const st = Math.max(1, states.length);
    const z = Math.max(1, zipPrefixes.length);
    return s * st * z;
  }, [specialties, states, zipPrefixes]);

  const valid = name.trim().length > 0 && states.length > 0;

  const addZip = () => {
    const v = zipDraft.trim().replace(/[^0-9*]/g, "");
    if (v && !zipPrefixes.includes(v)) setZipPrefixes([...zipPrefixes, v]);
    setZipDraft("");
  };

  return (
    <div className="grid gap-3 xl:grid-cols-3">
      <div className="space-y-3 xl:col-span-2">
        <Panel title="NPI Registry source" hint="free, no key needed">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <Field label="Name" hint="the label shown in lists">
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Florida neurology groups"
                  className={cn(inputClass, "w-full")}
                />
              </Field>
            </div>

            <Field label="Provider type">
              <select
                value={providerType}
                onChange={(e) =>
                  setProviderType(e.target.value as NpiConfig["providerType"])
                }
                className={cn(selectClass, "w-full")}
                style={SELECT_ARROW}
              >
                <option value="org">Organisations (NPI-2)</option>
                <option value="individual">Individuals (NPI-1)</option>
                <option value="both">Both</option>
              </select>
            </Field>

            <Field
              label="Address type"
              hint="which address the filters match"
            >
              <select
                value={addressType}
                onChange={(e) =>
                  setAddressType(e.target.value as NpiConfig["addressType"])
                }
                className={cn(selectClass, "w-full")}
                style={SELECT_ARROW}
              >
                <option value="practice">Practice location</option>
                <option value="mailing">Mailing</option>
              </select>
            </Field>

            <div className="md:col-span-2">
              <Field
                label="Specialties"
                hint="taxonomy descriptions; one search runs per specialty"
              >
                <div className="flex flex-wrap gap-1.5">
                  {SPECIALTY_OPTIONS.map((s) => (
                    <Chip
                      key={s}
                      on={specialties.includes(s)}
                      onClick={() => toggle(specialties, setSpecialties, s)}
                    >
                      {s}
                    </Chip>
                  ))}
                </div>
              </Field>
            </div>

            <div className="md:col-span-2">
              <Field label="States" hint="state cannot be the only filter">
                <div className="flex flex-wrap gap-1.5">
                  {STATE_OPTIONS.map((s) => (
                    <Chip
                      key={s}
                      on={states.includes(s)}
                      onClick={() => toggle(states, setStates, s)}
                    >
                      {s}
                    </Chip>
                  ))}
                </div>
              </Field>
            </div>

            <div className="md:col-span-2">
              <Field
                label="Cities or ZIP prefixes"
                hint="optional narrowing — 331*, 332*"
              >
                <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-line bg-surface p-1.5">
                  {zipPrefixes.map((z) => (
                    <span
                      key={z}
                      className="inline-flex h-6 items-center gap-1 rounded-sm bg-sunken px-1.5 text-[12px]"
                    >
                      {z}
                      <button
                        onClick={() =>
                          setZipPrefixes(zipPrefixes.filter((v) => v !== z))
                        }
                        className="text-ink-30 hover:text-bad"
                        aria-label={`Remove ${z}`}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  <input
                    value={zipDraft}
                    onChange={(e) => setZipDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === ",") {
                        e.preventDefault();
                        addZip();
                      }
                    }}
                    onBlur={addZip}
                    placeholder={zipPrefixes.length ? "" : "331*"}
                    className="h-6 min-w-[80px] flex-1 bg-transparent px-1 text-[13px] placeholder:text-ink-30 focus:outline-none"
                  />
                </div>
              </Field>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line-soft pt-4">
            <Button
              onClick={() => setTested(true)}
              disabled={!valid}
              title="Fetch one page and show the first 10 records"
            >
              Test
            </Button>
            <Button
              tone="primary"
              disabled={!valid}
              onClick={() => {
                setQueued(true);
                // The worker owns the real run; this opens its progress screen.
                setTimeout(
                  () => router.push("/sources/src_npi_fl_neuro/runs/run_7"),
                  600,
                );
              }}
            >
              {queued ? "Queued…" : "Scrape"}
            </Button>
            {!valid && (
              <span className="text-[11px] text-ink-30">
                A name and at least one state are required.
              </span>
            )}
          </div>
        </Panel>

        {tested && (
          <Panel title="Test result">
            <p className="text-[13px] leading-relaxed text-ink-70">
              Test posts these filters to{" "}
              <code className="rounded-sm bg-sunken px-1 py-0.5 text-[12px]">
                /api/sources/test
              </code>
              , which fetches one page from the NPI Registry and returns the
              first 10 records. That endpoint belongs to the worker and is not
              built yet, so nothing is shown here rather than something
              invented.
            </p>
            <p className="mt-2 text-[12px] text-ink-50">
              The query plan beside this is real: it is exactly what Scrape
              will run.
            </p>
          </Panel>
        )}
      </div>

      {/* query plan */}
      <div className="space-y-3">
        <Panel title="What will run">
          <dl className="divide-y divide-line-soft text-[12px]">
            <Stat label="Searches planned" value={plannedQueries} />
            <Stat
              label="Page size"
              value="200 records"
              note="skip paging stops at 1,200"
            />
            <Stat label="Pause between pages" value="1 second" />
            <Stat label="Retries" value="3, growing wait" />
          </dl>
          <p className="mt-3 text-[11px] leading-relaxed text-ink-50">
            One search runs per specialty and state. If a search reaches the
            1,200-record cap the worker splits it by 3-digit ZIP prefix, and a
            prefix that still caps out is split by 5-digit ZIP. Every response
            is saved unchanged as a raw record first, then turned into a lead
            matched on its NPI number — so running this source again updates
            leads instead of creating duplicates.
          </p>
        </Panel>

        <Panel title="What NPI gives you">
          <ul className="space-y-1.5 text-[12px] text-ink-70">
            <li>NPI number, name, credentials, taxonomy codes</li>
            <li>Practice and mailing addresses, phone and fax</li>
            <li>Enumeration date</li>
            <li>
              For organisations: the authorized official, with name, title and
              phone — the first decision-maker candidate
            </li>
          </ul>
          <div className="mt-3 flex flex-wrap gap-1.5 border-t border-line-soft pt-3">
            <Tag tone="bad">no email addresses</Tag>
            <Tag tone="bad">no websites</Tag>
          </div>
          <p className="mt-2 text-[11px] text-ink-50">
            Those two are what enrichment is for.
          </p>
        </Panel>
      </div>
    </div>
  );
}

function Chip({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "h-7 rounded-md border px-2.5 text-[12px] transition-colors",
        on
          ? "border-accent bg-accent-wash font-medium text-accent-ink"
          : "border-line bg-surface text-ink-70 hover:border-ink-30 hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

function Stat({
  label,
  value,
  note,
}: {
  label: string;
  value: string | number;
  note?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2">
      <dt className="text-ink-50">{label}</dt>
      <dd className="text-right">
        <span className="tnum font-medium">{value}</span>
        {note && <span className="block text-[11px] text-ink-30">{note}</span>}
      </dd>
    </div>
  );
}
