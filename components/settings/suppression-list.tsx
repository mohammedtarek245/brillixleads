"use client";

import { useState, useTransition } from "react";
import { addSuppressionAction, removeSuppressionAction } from "@/app/actions";
import { formatDate } from "@/lib/format";
import type { Suppression } from "@/lib/types";
import {
  Button,
  cn,
  inputClass,
  Panel,
  SELECT_ARROW,
  selectClass,
  Tag,
} from "../ui";

const REASON_LABEL: Record<Suppression["reason"], string> = {
  client: "Existing client",
  opted_out: "Opted out",
  hospital_owned: "Hospital-owned",
};

const REASON_TONE: Record<Suppression["reason"], "neutral" | "bad" | "warn"> = {
  client: "neutral",
  opted_out: "bad",
  hospital_owned: "warn",
};

export function SuppressionList({ items }: { items: Suppression[] }) {
  const [kind, setKind] = useState<Suppression["kind"]>("domain");
  const [value, setValue] = useState("");
  const [reason, setReason] = useState<Suppression["reason"]>("client");
  const [pending, startTransition] = useTransition();

  const add = () => {
    if (!value.trim()) return;
    const v = value;
    setValue("");
    startTransition(async () => {
      await addSuppressionAction(kind, v, reason);
    });
  };

  return (
    <Panel
      title="Suppression list"
      hint="checked before anything lands in a work list"
      flush
    >
      <div className="flex flex-wrap items-end gap-2 border-b border-line-soft p-3">
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value as Suppression["kind"])}
          className={cn(selectClass, "w-[110px]")}
          style={SELECT_ARROW}
          aria-label="Kind"
        >
          <option value="npi">NPI</option>
          <option value="domain">Domain</option>
          <option value="email">Email</option>
        </select>
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
          placeholder={
            kind === "npi"
              ? "1234567893"
              : kind === "domain"
                ? "practice.example.com"
                : "office@practice.example.com"
          }
          className={cn(inputClass, "w-full min-w-[220px] flex-1")}
        />
        <select
          value={reason}
          onChange={(e) => setReason(e.target.value as Suppression["reason"])}
          className={cn(selectClass, "w-[160px]")}
          style={SELECT_ARROW}
          aria-label="Reason"
        >
          <option value="client">Existing client</option>
          <option value="opted_out">Opted out</option>
          <option value="hospital_owned">Hospital-owned</option>
        </select>
        <Button onClick={add} disabled={pending || !value.trim()}>
          Add
        </Button>
      </div>

      {items.length === 0 ? (
        <p className="p-4 text-[13px] text-ink-50">
          Nothing is suppressed yet. Add the billing company's current clients
          so they are never cold-emailed.
        </p>
      ) : (
        <ul className="divide-y divide-line-soft">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex items-center gap-3 px-4 py-2.5 text-[12px]"
            >
              <span className="w-14 shrink-0 text-ink-30 uppercase">
                {item.kind}
              </span>
              <span className="tnum min-w-0 flex-1 truncate font-medium">
                {item.value}
              </span>
              <Tag tone={REASON_TONE[item.reason]}>
                {REASON_LABEL[item.reason]}
              </Tag>
              <span className="tnum w-24 shrink-0 text-right text-ink-30">
                {formatDate(item.at)}
              </span>
              <button
                onClick={() =>
                  startTransition(async () => {
                    await removeSuppressionAction(item.id);
                  })
                }
                disabled={pending || item.reason === "opted_out"}
                title={
                  item.reason === "opted_out"
                    ? "An opt-out is final and cannot be removed here"
                    : "Remove"
                }
                className={cn(
                  "shrink-0 text-[14px] leading-none",
                  item.reason === "opted_out"
                    ? "cursor-not-allowed text-line"
                    : "text-ink-30 hover:text-bad",
                )}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      <p className="border-t border-line-soft px-4 py-2.5 text-[11px] leading-relaxed text-ink-50">
        Under CAN-SPAM an opt-out must be honoured within 10 business days and
        keep working for at least 30 days after sending, so an opt-out here is
        permanent and cannot be removed from this screen.
      </p>
    </Panel>
  );
}
