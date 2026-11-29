"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTransition } from "react";
import { logoutAction } from "@/app/login/actions";
import { cn } from "./ui";

const NAV = [
  { href: "/", label: "Dashboard", match: (p: string) => p === "/" },
  {
    href: "/sources",
    label: "Data sources",
    match: (p: string) => p.startsWith("/sources"),
  },
  {
    href: "/leads",
    label: "Leads",
    match: (p: string) => p.startsWith("/leads"),
  },
  {
    href: "/settings",
    label: "Settings",
    match: (p: string) => p.startsWith("/settings"),
  },
];

export function Sidebar({
  counts,
  user,
}: {
  counts: { leads: number; due: number; sources: number };
  user: { username: string; role: string };
}) {
  const path = usePathname();
  const [signingOut, startSignOut] = useTransition();

  const badgeFor = (href: string) =>
    href === "/leads"
      ? counts.leads
      : href === "/sources"
        ? counts.sources
        : href === "/"
          ? counts.due || null
          : null;

  return (
    <aside className="sticky top-0 flex h-dvh w-[232px] shrink-0 flex-col border-r border-line bg-surface">
      <div className="flex h-14 items-center gap-2 px-5">
        <span className="h-3 w-3 rounded-sm bg-accent" aria-hidden />
        <span className="text-[15px] font-semibold tracking-[-0.02em]">
          Brillix
        </span>
        <span className="text-[15px] font-normal tracking-[-0.02em] text-ink-30">
          Leads
        </span>
      </div>

      <nav className="mt-2 px-2.5">
        {NAV.map((item) => {
          const active = item.match(path);
          const badge = badgeFor(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "mb-0.5 flex h-8 items-center justify-between gap-2 rounded-md px-2.5 text-[13px] transition-colors",
                active
                  ? "bg-sunken font-medium text-ink"
                  : "text-ink-70 hover:bg-sunken hover:text-ink",
              )}
            >
              <span className="flex items-center gap-2">
                <span
                  className={cn(
                    "h-[13px] w-[2px] rounded-full",
                    active ? "bg-accent" : "bg-transparent",
                  )}
                  aria-hidden
                />
                {item.label}
              </span>
              {badge != null && (
                <span
                  className={cn(
                    "tnum text-[11px]",
                    item.href === "/" && counts.due > 0
                      ? "text-accent"
                      : "text-ink-30",
                  )}
                >
                  {item.href === "/" ? `${badge} due` : badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto px-3 pb-4">
        <div className="mb-3 h-px bg-line-soft" />
        <div className="flex items-center gap-2 px-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sunken text-[10px] font-semibold text-ink-70 uppercase">
            {user.username.slice(0, 2)}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[12px] font-medium">
              {user.username}
            </span>
            <span className="block text-[10px] text-ink-30 capitalize">
              {user.role}
            </span>
          </span>
          <button
            onClick={() => startSignOut(() => void logoutAction())}
            disabled={signingOut}
            title="Sign out"
            className="shrink-0 rounded-md px-1.5 py-1 text-[11px] text-ink-30 hover:bg-sunken hover:text-ink disabled:opacity-50"
          >
            {signingOut ? "…" : "Sign out"}
          </button>
        </div>
      </div>
    </aside>
  );
}
