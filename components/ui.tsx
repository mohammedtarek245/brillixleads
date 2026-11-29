import Link from "next/link";
import type { ReactNode } from "react";
import { gradeMeta, warmthMeta } from "@/lib/constants";
import type { Confidence, Grade, Warmth } from "@/lib/types";

export const cn = (...parts: (string | false | null | undefined)[]) =>
  parts.filter(Boolean).join(" ");

/* ── layout ────────────────────────────────────────────────────── */

export function Panel({
  title,
  hint,
  action,
  flush,
  className,
  children,
}: {
  title?: string;
  hint?: string;
  action?: ReactNode;
  /** no inner padding — for tables and hairline lists */
  flush?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn("panel overflow-hidden", className)}>
      {title && (
        <header className="flex items-baseline justify-between gap-4 border-b border-line-soft px-4 py-3">
          <div className="flex items-baseline gap-3">
            <h2 className="text-[13px] font-semibold tracking-[-0.01em] whitespace-nowrap">
              {title}
            </h2>
            {hint && <span className="text-[11px] text-ink-50">{hint}</span>}
          </div>
          {action}
        </header>
      )}
      <div className={flush ? "" : "p-4"}>{children}</div>
    </section>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.02em]">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-ink-50">
            {subtitle}
          </p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </header>
  );
}

/* ── buttons ───────────────────────────────────────────────────── */

type ButtonTone = "primary" | "default" | "quiet" | "danger";

const buttonClass = (tone: ButtonTone, size: "sm" | "md") =>
  cn(
    "inline-flex items-center justify-center gap-1.5 rounded-md border font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45",
    size === "sm" ? "h-7 px-2.5 text-[12px]" : "h-9 px-3.5 text-[13px]",
    tone === "primary" &&
      "border-accent bg-accent text-white hover:bg-accent-ink",
    tone === "default" &&
      "border-line bg-surface text-ink hover:border-ink-30 hover:bg-sunken",
    tone === "quiet" &&
      "border-transparent bg-transparent text-ink-50 hover:bg-sunken hover:text-ink",
    tone === "danger" &&
      "border-line bg-surface text-bad hover:border-bad hover:bg-bad-wash",
  );

export function Button({
  tone = "default",
  size = "md",
  type = "button",
  className,
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: ButtonTone;
  size?: "sm" | "md";
}) {
  return (
    <button
      type={type}
      className={cn(buttonClass(tone, size), className)}
      {...rest}
    >
      {children}
    </button>
  );
}

export function LinkButton({
  href,
  tone = "default",
  size = "md",
  className,
  children,
}: {
  href: string;
  tone?: ButtonTone;
  size?: "sm" | "md";
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} className={cn(buttonClass(tone, size), className)}>
      {children}
    </Link>
  );
}

/* ── badges ────────────────────────────────────────────────────── */

/**
 * Grades are drawn in ink weights, not hues. Colour is kept for status, so
 * a red cell always means something is wrong and never "grade D".
 */
export function GradeBadge({
  grade,
  size = "md",
  title,
}: {
  grade: Grade;
  size?: "sm" | "md";
  title?: boolean;
}) {
  const meta = gradeMeta(grade);
  const look: Record<Grade, string> = {
    A: "bg-ink text-white border-ink",
    B: "bg-surface text-ink border-ink",
    C: "bg-surface text-ink-50 border-line",
    D: "bg-sunken text-ink-30 border-line-soft",
  };
  return (
    <span
      title={title ? `${meta.label} · ${meta.action}` : undefined}
      className={cn(
        "inline-flex items-center justify-center rounded-sm border font-semibold",
        size === "sm" ? "h-[18px] w-[18px] text-[10px]" : "h-6 w-6 text-[12px]",
        look[grade],
      )}
    >
      {grade}
    </span>
  );
}

const TONE_CLASS = {
  neutral: "border-line bg-sunken text-ink-70",
  accent: "border-accent/25 bg-accent-wash text-accent-ink",
  ok: "border-ok/25 bg-ok-wash text-ok",
  warn: "border-warn/25 bg-warn-wash text-warn",
  bad: "border-bad/25 bg-bad-wash text-bad",
} as const;

const DOT_CLASS = {
  neutral: "bg-ink-30",
  accent: "bg-accent",
  ok: "bg-ok",
  warn: "bg-warn",
  bad: "bg-bad",
} as const;

export function WarmthPill({
  warmth,
  dense,
}: {
  warmth: Warmth;
  dense?: boolean;
}) {
  const meta = warmthMeta(warmth);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap",
        dense ? "h-5 px-1.5 text-[11px]" : "h-6 px-2 text-[12px]",
        TONE_CLASS[meta.tone],
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", DOT_CLASS[meta.tone])} />
      {meta.label}
    </span>
  );
}

export function Tag({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: keyof typeof TONE_CLASS;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center rounded-sm border px-1.5 text-[11px] font-medium whitespace-nowrap",
        TONE_CLASS[tone],
      )}
    >
      {children}
    </span>
  );
}

/** Three bars: how much to trust a scraped value. */
export function ConfidenceMeter({
  level,
  label = true,
}: {
  level: Confidence;
  label?: boolean;
}) {
  const filled = level === "high" ? 3 : level === "medium" ? 2 : 1;
  const tone =
    level === "high" ? "bg-ok" : level === "medium" ? "bg-warn" : "bg-bad";
  return (
    <span className="inline-flex items-center gap-1.5" title={`${level} confidence`}>
      <span className="flex items-end gap-[2px]">
        {[1, 2, 3].map((i) => (
          <span
            key={i}
            className={cn(
              "w-[3px] rounded-[1px]",
              i === 1 ? "h-[5px]" : i === 2 ? "h-[8px]" : "h-[11px]",
              i <= filled ? tone : "bg-line",
            )}
          />
        ))}
      </span>
      {label && <span className="text-[11px] text-ink-50">{level}</span>}
    </span>
  );
}

export function RunStatusDot({ status }: { status: string }) {
  const tone =
    status === "done"
      ? "ok"
      : status === "running"
        ? "accent"
        : status === "failed"
          ? "bad"
          : "neutral";
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] capitalize">
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          DOT_CLASS[tone as keyof typeof DOT_CLASS],
          status === "running" && "animate-pulse",
        )}
      />
      {status}
    </span>
  );
}

/* ── numbers ───────────────────────────────────────────────────── */

export function StatTile({
  label,
  value,
  note,
  href,
}: {
  label: string;
  value: number | string;
  note?: string;
  href?: string;
}) {
  const body = (
    <div className="panel h-full px-4 py-3.5 transition-colors group-hover:border-ink-30">
      <div className="eyebrow">{label}</div>
      <div className="tnum mt-2 text-[28px] leading-none font-semibold tracking-[-0.03em]">
        {value}
      </div>
      {note && <div className="mt-1.5 text-[11px] text-ink-50">{note}</div>}
    </div>
  );
  return href ? (
    <Link href={href} className="group block">
      {body}
    </Link>
  ) : (
    body
  );
}

/** A single horizontal bar, used for the grade split and quota meters. */
export function MeterBar({
  segments,
  height = 10,
}: {
  segments: { key: string; value: number; className: string; title?: string }[];
  height?: number;
}) {
  const total = segments.reduce((s, x) => s + x.value, 0) || 1;
  return (
    <div
      className="flex w-full overflow-hidden rounded-sm bg-sunken"
      style={{ height }}
    >
      {segments.map((s) => (
        <div
          key={s.key}
          title={s.title}
          className={s.className}
          style={{ width: `${(s.value / total) * 100}%` }}
        />
      ))}
    </div>
  );
}

/* ── empty states ──────────────────────────────────────────────── */

export function EmptyState({
  title,
  action,
  href,
  actionLabel,
}: {
  title: string;
  action?: ReactNode;
  href?: string;
  actionLabel?: string;
}) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-md border border-dashed border-line px-4 py-6">
      <p className="text-[13px] text-ink-50">{title}</p>
      {href && actionLabel ? (
        <LinkButton href={href} size="sm">
          {actionLabel}
        </LinkButton>
      ) : (
        action
      )}
    </div>
  );
}

/* ── form primitives (used inside client components) ───────────── */

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-baseline gap-2">
        <span className="text-[12px] font-medium">{label}</span>
        {hint && <span className="text-[11px] text-ink-50">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

/** No width here on purpose: callers set it, and a `w-full` baked in would
 *  win over a `w-16` passed alongside it. */
export const inputClass =
  "h-9 rounded-md border border-line bg-surface px-2.5 text-[13px] placeholder:text-ink-30 focus:border-accent focus:outline-none";

export const selectClass =
  "h-9 appearance-none rounded-md border border-line bg-surface bg-[length:9px] bg-[right_10px_center] bg-no-repeat px-2.5 pr-7 text-[13px] focus:border-accent focus:outline-none";

export const SELECT_ARROW = {
  backgroundImage:
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%236f6f6a' stroke-width='1.5'/%3E%3C/svg%3E\")",
} as const;
