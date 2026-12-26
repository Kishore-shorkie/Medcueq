"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, Search, Ticket } from "lucide-react";

const PATIENT_NAV = [
  { href: "/", label: "Departments", icon: Activity },
  { href: "/#book-token", label: "Get token", icon: Ticket },
  { href: "/track", label: "Track token", icon: Search },
];

export function AppHeader({ connected = true }: { connected?: boolean }) {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 shrink-0">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-primary)] text-white">
            <Activity className="h-5 w-5" strokeWidth={2.2} />
          </span>
          <div className="leading-tight">
            <div className="text-base font-bold tracking-tight text-[var(--ink-primary)]">
              MediCueQ
            </div>
            <div className="text-[11px] font-medium text-[var(--ink-muted)] hidden sm:block">
              Patient Portal
            </div>
          </div>
        </Link>

        <nav className="flex items-center gap-1 overflow-x-auto py-1">
          {PATIENT_NAV.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : item.href === "/track"
                ? pathname === "/track" || pathname.startsWith("/track/")
                : false;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
                  active
                    ? "bg-teal-50 text-[var(--accent-primary)]"
                    : "text-[var(--ink-muted)] hover:bg-slate-100 hover:text-[var(--ink-primary)]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="hidden md:flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--ink-muted)] shrink-0">
          <span
            className={`h-2 w-2 rounded-full ${
              connected ? "bg-emerald-500" : "bg-amber-400"
            }`}
          />
          <span>{connected ? "Live queue" : "Offline"}</span>
        </div>
      </div>
    </header>
  );
}
