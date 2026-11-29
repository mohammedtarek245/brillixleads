import { LIFECYCLE_AUTOMATIC, LIFECYCLE_MANUAL } from "@/lib/constants";
import { formatDate } from "@/lib/format";
import type { Lead, LeadEvent } from "@/lib/types";
import { cn } from "../ui";

/**
 * The lifecycle drawn as one line: four steps Brillix does on its own, then
 * the warmth stages the user clicks. Stages passed are filled, the current
 * one is blue, and each shows the date it was reached.
 */

type Node = {
  key: string;
  label: string;
  date: string | null;
  state: "done" | "current" | "todo";
  auto: boolean;
};

const WARMTH_RANK = ["cold", "contacted", "engaged", "warm", "hot"];

function buildNodes(lead: Lead, events: LeadEvent[]): Node[] {
  const first = (predicate: (e: LeadEvent) => boolean) =>
    [...events].reverse().find(predicate)?.at ?? null;

  const enrichedAt = first((e) => e.type === "enriched");
  const gradedAt = first((e) => e.type === "scored");
  const warmthAt = (stage: string) =>
    first((e) => e.type === "warmth_changed" && e.to === stage);

  const rank = WARMTH_RANK.indexOf(lead.warmth);
  const exited = rank === -1; // nurture, not interested, opted out

  const auto: Node[] = [
    { key: "scraped", date: lead.createdAt, reached: true },
    { key: "stored", date: lead.createdAt, reached: true },
    { key: "enriched", date: enrichedAt, reached: Boolean(enrichedAt) },
    { key: "graded", date: gradedAt, reached: Boolean(gradedAt) },
  ].map((n, i) => ({
    key: n.key,
    label: LIFECYCLE_AUTOMATIC[i]!.label,
    date: n.date,
    state: (n.reached ? "done" : "todo") as Node["state"],
    auto: true,
  }));

  const manual: Node[] = LIFECYCLE_MANUAL.map((stage) => {
    if (stage.key === "won") {
      return {
        key: stage.key,
        label: stage.label,
        date: lead.outcome === "won" ? lead.lastActivityAt : null,
        state: (lead.outcome === "won" ? "current" : "todo") as Node["state"],
        auto: false,
      };
    }
    const idx = WARMTH_RANK.indexOf(stage.key);
    const reached = !exited && idx <= rank;
    return {
      key: stage.key,
      label: stage.label,
      date:
        stage.key === "cold"
          ? lead.createdAt
          : (warmthAt(stage.key) ?? null),
      state: (lead.outcome === "won"
        ? reached
          ? "done"
          : "todo"
        : idx === rank
          ? "current"
          : reached
            ? "done"
            : "todo") as Node["state"],
      auto: false,
    };
  });

  return [...auto, ...manual];
}

export function LifecycleStrip({
  lead,
  events,
}: {
  lead: Lead;
  events: LeadEvent[];
}) {
  const nodes = buildNodes(lead, events);
  const exited = !WARMTH_RANK.includes(lead.warmth);

  return (
    <div className="panel px-4 pt-3.5 pb-3">
      <div className="mb-3 flex items-baseline justify-between">
        <span className="eyebrow">Lifecycle</span>
        {exited && (
          <span className="text-[11px] text-ink-50">
            Left the funnel at{" "}
            <span className="font-medium text-ink">
              {lead.warmth.replace("_", " ")}
            </span>
            {lead.warmth === "opted_out" && " · final"}
          </span>
        )}
      </div>

      <ol className="flex items-start">
        {nodes.map((node, i) => (
          <li
            key={node.key}
            className={cn("flex min-w-0 flex-1 flex-col", i === 0 && "shrink-0")}
          >
            <div className="flex items-center">
              <span
                className={cn(
                  "h-px flex-1",
                  i === 0 ? "bg-transparent" : "bg-line",
                )}
              />
              <span
                className={cn(
                  "h-2.5 w-2.5 shrink-0 rounded-full border-2",
                  node.state === "current" &&
                    "border-accent bg-accent ring-[3px] ring-accent-wash",
                  node.state === "done" &&
                    (node.auto
                      ? "border-ink-30 bg-ink-30"
                      : "border-ink bg-ink"),
                  node.state === "todo" && "border-line bg-surface",
                )}
              />
              <span
                className={cn(
                  "h-px flex-1",
                  i === nodes.length - 1 ? "bg-transparent" : "bg-line",
                )}
              />
            </div>
            <div className="mt-1.5 px-1 text-center">
              <div
                className={cn(
                  "truncate text-[11px]",
                  node.state === "current"
                    ? "font-semibold text-accent-ink"
                    : node.state === "done"
                      ? "font-medium text-ink"
                      : "text-ink-30",
                )}
              >
                {node.label}
              </div>
              <div className="tnum mt-0.5 text-[10px] text-ink-30">
                {node.date ? formatDate(node.date) : "—"}
              </div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
