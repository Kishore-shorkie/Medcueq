"use client";

import Link from "next/link";
import { ArrowUpRight, CheckCircle2, Printer, RotateCcw } from "lucide-react";
import type { Token } from "@/lib/types";
import { formatMinutes, formatTime, PRIORITY_META } from "@/lib/utils";

export function TokenSlip({
  token,
  onNewToken,
}: {
  token: Token;
  onNewToken: () => void;
}) {
  const priority = PRIORITY_META[token.priority];

  return (
    <div className="mx-auto max-w-md">
      <div className="print-slip rounded-2xl border-2 border-dashed border-[var(--border-subtle)] bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
          <div>
            <p className="text-xs font-semibold text-[var(--accent-primary)]">
              MediCueQ · City Care Hospital
            </p>
            <p className="text-xs text-[var(--ink-muted)]">
              Issued at {formatTime(token.createdAt)}
            </p>
          </div>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${priority.bg} ${priority.text}`}
          >
            {priority.label}
          </span>
        </div>

        <div className="py-7 text-center">
          <p className="text-xs font-medium text-[var(--ink-muted)]">
            Your token number
          </p>
          <p
            className={`mt-1 text-6xl font-extrabold tracking-tight tabular-nums ${
              token.priority === "emergency"
                ? "text-[var(--accent-urgent)]"
                : "text-[var(--ink-primary)]"
            }`}
          >
            {token.tokenNumber}
          </p>
          <p className="mt-2 text-sm font-semibold text-[var(--ink-primary)]">
            {token.departmentName}
          </p>
          <p className="text-xs text-[var(--ink-muted)]">{token.floor}</p>
        </div>

        <div className="grid grid-cols-2 gap-3 rounded-xl bg-[var(--bg-canvas)] p-4 text-sm">
          <div>
            <p className="text-xs text-[var(--ink-muted)]">Patient</p>
            <p className="font-semibold text-[var(--ink-primary)] truncate">
              {token.patientName}
            </p>
          </div>
          <div>
            <p className="text-xs text-[var(--ink-muted)]">Assigned cabin</p>
            <p className="font-semibold text-[var(--ink-primary)]">
              {token.cabin || "Next available"}
            </p>
          </div>
          <div>
            <p className="text-xs text-[var(--ink-muted)]">Doctor</p>
            <p className="font-semibold text-[var(--ink-primary)] truncate">
              {token.doctorName || "Auto-assigned"}
            </p>
          </div>
          <div>
            <p className="text-xs text-[var(--ink-muted)]">Estimated wait</p>
            <p className="font-semibold text-[var(--accent-primary)] tabular-nums">
              {token.priority === "emergency"
                ? "Immediate"
                : formatMinutes(token.estimatedWaitMin ?? 10)}
            </p>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between rounded-xl border border-[var(--border-subtle)] px-4 py-3">
          <div>
            <p className="text-xs font-medium text-[var(--ink-muted)]">
              Track live status on your phone
            </p>
            <p className="text-sm font-semibold text-[var(--ink-primary)]">
              /track/{token.tokenNumber}
            </p>
          </div>
          <Link
            href={`/track/${encodeURIComponent(token.tokenNumber)}`}
            className="no-print inline-flex items-center gap-1 rounded-lg bg-teal-50 px-3 py-1.5 text-xs font-semibold text-[var(--accent-primary)] hover:bg-teal-100"
          >
            Open
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="no-print mt-4 flex items-center gap-2 text-xs text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>Token added to the live waiting queue.</span>
        </div>
      </div>

      <div className="no-print mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => window.print()}
          className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-white px-4 py-3 text-sm font-semibold text-[var(--ink-primary)] hover:bg-slate-50 cursor-pointer"
        >
          <Printer className="h-4 w-4" />
          Print slip
        </button>
        <button
          type="button"
          onClick={onNewToken}
          className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-3 text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)] cursor-pointer"
        >
          <RotateCcw className="h-4 w-4" />
          Issue another token
        </button>
      </div>
    </div>
  );
}
