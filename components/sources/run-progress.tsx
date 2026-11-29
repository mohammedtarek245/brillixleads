"use client";

import { useEffect, useState } from "react";
import { formatDateTime } from "@/lib/format";
import type { ScrapeRun } from "@/lib/types";
import { Button, cn, MeterBar, Panel, RunStatusDot } from "../ui";

/**
 * The run screen. It refreshes every 2 seconds while a run is going.
 *
 * TODO(api): replace the tick() below with
 *   const r = await fetch(`/api/runs/${run.id}`).then(j => j.json())
 * The shape it sets is already the ScrapeRun row, so only the fetch changes.
 */
export function RunProgress({ run: initial }: { run: ScrapeRun }) {
  const [run, setRun] = useState(initial);
  const [log, setLog] = useState<string[]>([]);

  useEffect(() => {
    if (run.status !== "running") return;
    const id = setInterval(() => {
      setRun((prev) => {
        if (prev.queriesDone >= prev.queriesPlanned) {
          return {
            ...prev,
            status: "done",
            finishedAt: new Date().toISOString(),
          };
        }
        const done = prev.queriesDone + 1;
        const fetched = prev.recordsFetched + 120 + Math.round(Math.random() * 80);
        setLog((lines) =>
          [
            `query ${done}/${prev.queriesPlanned} · 200 records · 1s pause`,
            ...lines,
          ].slice(0, 8),
        );
        return {
          ...prev,
          queriesDone: done,
          recordsFetched: fetched,
          leadsNew: prev.leadsNew + Math.round(Math.random() * 4),
          leadsUpdated: prev.leadsUpdated + Math.round(Math.random() * 9),
        };
      });
    }, 2000);
    return () => clearInterval(id);
  }, [run.status]);

  const progress =
    run.queriesPlanned === 0
      ? 0
      : Math.round((run.queriesDone / run.queriesPlanned) * 100);

  return (
    <div className="space-y-3">
      <Panel
        title="Run progress"
        hint={run.status === "running" ? "refreshing every 2 seconds" : undefined}
        action={<RunStatusDot status={run.status} />}
      >
        <div className="mb-1.5 flex items-baseline justify-between">
          <span className="tnum text-[13px]">
            <span className="font-semibold">{run.queriesDone}</span>
            <span className="text-ink-50"> of {run.queriesPlanned} queries</span>
          </span>
          <span className="tnum text-[12px] text-ink-50">{progress}%</span>
        </div>
        <MeterBar
          height={10}
          segments={[
            {
              key: "done",
              value: run.queriesDone,
              className:
                run.status === "failed"
                  ? "bg-bad"
                  : run.status === "done"
                    ? "bg-ok"
                    : "bg-accent",
            },
            {
              key: "left",
              value: Math.max(0, run.queriesPlanned - run.queriesDone),
              className: "",
            },
          ]}
        />

        <dl className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Metric label="Records fetched" value={run.recordsFetched} />
          <Metric label="Leads new" value={run.leadsNew} tone="ok" />
          <Metric label="Leads updated" value={run.leadsUpdated} />
          <Metric
            label="Started"
            value={formatDateTime(run.startedAt)}
            small
          />
        </dl>

        {run.status === "running" && (
          <p className="mt-4 border-t border-line-soft pt-3 text-[11px] leading-relaxed text-ink-50">
            One page a second, three retries with a growing wait. The NPI API
            publishes no rate limit, so the worker stays slow and polite. The
            laptop has to stay on until this finishes — the queue survives a
            restart and resumes from the last finished query.
          </p>
        )}
      </Panel>

      {run.error && (
        <Panel title="Error">
          <p className="rounded-md border border-bad/30 bg-bad-wash px-3 py-2.5 text-[12px] leading-relaxed text-ink-70">
            {run.error}
          </p>
          <div className="mt-3">
            <Button size="sm">Resume from the failed query</Button>
          </div>
        </Panel>
      )}

      {log.length > 0 && (
        <Panel title="Live log" flush>
          <ul className="divide-y divide-line-soft font-mono text-[11px]">
            {log.map((line, i) => (
              <li
                key={i}
                className={cn(
                  "px-4 py-1.5",
                  i === 0 ? "text-ink" : "text-ink-50",
                )}
              >
                {line}
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}

function Metric({
  label,
  value,
  tone,
  small,
}: {
  label: string;
  value: number | string;
  tone?: "ok";
  small?: boolean;
}) {
  return (
    <div>
      <dt className="eyebrow">{label}</dt>
      <dd
        className={cn(
          "tnum mt-1 font-semibold",
          small ? "text-[13px]" : "text-[20px] leading-none",
          tone === "ok" && "text-ok",
        )}
      >
        {typeof value === "number" ? value.toLocaleString() : value}
      </dd>
    </div>
  );
}
