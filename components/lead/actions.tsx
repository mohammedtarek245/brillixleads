"use client";

import { useState, useTransition } from "react";
import {
  addNoteAction,
  setWarmthAction,
  suppressLeadsAction,
  toggleQualifiedAction,
} from "@/app/actions";
import {
  QUALIFIED_ITEMS,
  QUALIFIED_THRESHOLD,
  WARMTH_SELECTABLE,
  warmthMeta,
} from "@/lib/constants";
import { formatDue } from "@/lib/format";
import type { Lead, Warmth } from "@/lib/types";
import { Button, cn, Panel, Tag } from "../ui";

/* ── warmth selector ───────────────────────────────────────────── */

/** One click per stage. Opting out is final, so it asks first. */
export function WarmthSelector({
  lead,
  today,
}: {
  lead: Lead;
  today: string;
}) {
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const meta = warmthMeta(lead.warmth);
  const due = formatDue(lead.nextFollowUp, today);

  const set = (warmth: Warmth) =>
    startTransition(async () => {
      await setWarmthAction(lead.id, warmth);
    });

  if (lead.warmth === "opted_out") {
    return (
      <div className="panel border-bad/30 bg-bad-wash px-4 py-3">
        <div className="eyebrow text-bad">Opted out</div>
        <p className="mt-1 text-[12px] text-ink-70">
          This lead asked to stop. It is excluded from every work list and
          every export, and can only be undone by hand with a note saying why.
        </p>
      </div>
    );
  }

  return (
    <div className={cn("panel p-4", pending && "opacity-60")}>
      <div className="mb-2.5 flex items-baseline justify-between">
        <span className="eyebrow">Warmth</span>
        <span className="text-[11px] text-ink-50">
          {due.label !== "—" && (
            <>
              follow-up{" "}
              <span className={due.late ? "font-medium text-bad" : ""}>
                {due.label}
              </span>
            </>
          )}
        </span>
      </div>

      <div className="flex flex-wrap gap-1">
        {WARMTH_SELECTABLE.map((key) => {
          const m = warmthMeta(key);
          const on = lead.warmth === key;
          return (
            <button
              key={key}
              disabled={pending || on}
              onClick={() => set(key)}
              title={m.nextStep}
              className={cn(
                "h-7 rounded-md border px-2.5 text-[12px] transition-colors",
                on
                  ? "border-accent bg-accent text-white"
                  : "border-line bg-surface text-ink-70 hover:border-ink-30 hover:text-ink",
              )}
            >
              {m.label}
            </button>
          );
        })}
      </div>

      <p className="mt-3 border-t border-line-soft pt-2.5 text-[12px] text-ink-70">
        <span className="font-medium">Next step:</span> {meta.nextStep}
      </p>

      <div className="mt-3">
        {confirming ? (
          <div className="rounded-md border border-bad/30 bg-bad-wash p-2.5">
            <p className="text-[12px] text-ink-70">
              Mark as opted out? This is final — the lead leaves every work
              list and export, and goes on the suppression list.
            </p>
            <div className="mt-2 flex gap-2">
              <Button
                size="sm"
                tone="danger"
                onClick={() =>
                  startTransition(async () => {
                    await suppressLeadsAction([lead.id], "opted_out");
                    setConfirming(false);
                  })
                }
              >
                Yes, opt out
              </Button>
              <Button
                size="sm"
                tone="quiet"
                onClick={() => setConfirming(false)}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setConfirming(true)}
            className="text-[11px] text-ink-30 underline decoration-line underline-offset-2 hover:text-bad"
          >
            Asked to stop — mark as opted out
          </button>
        )}
      </div>
    </div>
  );
}

/* ── sales-qualified checklist ─────────────────────────────────── */

export function QualifiedChecklist({ lead }: { lead: Lead }) {
  const [pending, startTransition] = useTransition();
  const ticked = Object.values(lead.qualified).filter(Boolean).length;
  const qualified = ticked >= QUALIFIED_THRESHOLD;

  return (
    <Panel
      title="Sales-qualified"
      hint={`${ticked} of 4 ticked`}
      action={
        qualified ? (
          <Tag tone="ok">qualified</Tag>
        ) : (
          <Tag>needs {QUALIFIED_THRESHOLD - ticked} more</Tag>
        )
      }
    >
      <ul className={cn("space-y-1.5", pending && "opacity-60")}>
        {QUALIFIED_ITEMS.map((item) => {
          const on = lead.qualified[item.key];
          return (
            <li key={item.key}>
              <label className="flex cursor-pointer items-start gap-2.5 rounded-md px-1 py-1 hover:bg-sunken">
                <input
                  type="checkbox"
                  checked={on}
                  disabled={pending}
                  onChange={() =>
                    startTransition(async () => {
                      await toggleQualifiedAction(lead.id, item.key);
                    })
                  }
                  className="mt-[3px] h-3.5 w-3.5 accent-[var(--color-accent)]"
                />
                <span className="min-w-0">
                  <span
                    className={cn(
                      "block text-[12px] font-medium",
                      !on && "text-ink-70",
                    )}
                  >
                    {item.label}
                  </span>
                  <span className="block text-[11px] leading-snug text-ink-50">
                    {item.detail}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <p className="mt-2.5 text-[11px] text-ink-30">
        Ticked by hand after a reply — the fit score is the machine's half of
        qualification, this is yours.
      </p>
    </Panel>
  );
}

/* ── notes ─────────────────────────────────────────────────────── */

export function NoteBox({ leadId }: { leadId: string }) {
  const [value, setValue] = useState("");
  const [pending, startTransition] = useTransition();

  const submit = () => {
    if (!value.trim()) return;
    const note = value;
    setValue("");
    startTransition(async () => {
      await addNoteAction(leadId, note);
    });
  };

  return (
    <div className="panel p-3">
      <span className="eyebrow mb-1.5 block">Add a note</span>
      <textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") submit();
        }}
        rows={3}
        placeholder="What they said, who to ask for, what to do next…"
        className="w-full resize-y rounded-md border border-line bg-surface px-2.5 py-2 text-[13px] leading-relaxed placeholder:text-ink-30 focus:border-accent focus:outline-none"
      />
      <div className="mt-2 flex items-center justify-between">
        <span className="text-[11px] text-ink-30">⌘↵ to save</span>
        <Button
          size="sm"
          tone="primary"
          onClick={submit}
          disabled={pending || !value.trim()}
        >
          Save to timeline
        </Button>
      </div>
    </div>
  );
}

/* ── outcome after a meeting ───────────────────────────────────── */

export function MeetingOutcome({ lead }: { lead: Lead }) {
  const [pending, startTransition] = useTransition();
  if (lead.warmth !== "hot") return null;

  return (
    <div className="panel border-ok/30 bg-ok-wash p-4">
      <div className="eyebrow text-ok">After the meeting</div>
      <p className="mt-1 text-[12px] text-ink-70">
        Record the result. Won makes them a client; Lost and Nurture keep the
        record and the reason.
      </p>
      <div className={cn("mt-2.5 flex gap-2", pending && "opacity-60")}>
        <Button
          size="sm"
          tone="primary"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              await setWarmthAction(lead.id, "hot", "Meeting result: won");
            })
          }
        >
          Won
        </Button>
        <Button
          size="sm"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              await setWarmthAction(
                lead.id,
                "not_interested",
                "Meeting result: lost",
              );
            })
          }
        >
          Lost
        </Button>
        <Button
          size="sm"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              await setWarmthAction(
                lead.id,
                "nurture",
                "Meeting result: not now",
              );
            })
          }
        >
          Back to nurture
        </Button>
      </div>
    </div>
  );
}
