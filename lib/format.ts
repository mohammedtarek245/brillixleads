/** Formatting helpers. Everything is deterministic and takes the reference
 *  day as an argument, so a server-rendered string and a client re-render of
 *  the same row always agree. */

export const DAY = 86_400_000;

export const todayIso = (d: Date = new Date()): string =>
  d.toISOString().slice(0, 10);

export const dayDiff = (iso: string, today: string): number =>
  Math.round(
    (Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) -
      Date.parse(`${today}T00:00:00Z`)) /
      DAY,
  );

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** 14 Mar 2026 */
export function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** 14 Mar, 09:40 */
export function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}, ${hh}:${mm}`;
}

/** "Today", "3 days late", "in 5 days" — relative to the day passed in. */
export function formatDue(
  iso: string | null,
  today: string,
): { label: string; late: boolean; due: boolean } {
  if (!iso) return { label: "—", late: false, due: false };
  const diff = dayDiff(iso, today);
  if (diff === 0) return { label: "Today", late: false, due: true };
  if (diff < 0) {
    const n = Math.abs(diff);
    return {
      label: `${n} day${n === 1 ? "" : "s"} late`,
      late: true,
      due: true,
    };
  }
  if (diff === 1) return { label: "Tomorrow", late: false, due: false };
  return { label: `in ${diff} days`, late: false, due: false };
}

/** "quiet 17 days" */
export function daysQuiet(iso: string, today: string): number {
  return Math.abs(dayDiff(iso, today));
}

export function formatPhone(raw: string | null): string {
  if (!raw) return "—";
  const d = raw.replace(/\D/g, "");
  if (d.length !== 10) return raw;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

export function formatNpi(npi: string): string {
  return npi.replace(/(\d{4})(\d{3})(\d{3})/, "$1 $2 $3");
}

export function hostOf(website: string | null): string {
  if (!website) return "—";
  return website.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter((w) => /^[A-Za-z]/.test(w))
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

export const pct = (n: number, of: number): number =>
  of === 0 ? 0 : Math.round((n / of) * 100);
