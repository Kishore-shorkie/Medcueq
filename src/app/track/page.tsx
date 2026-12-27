"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { useQueueStream } from "@/hooks/useQueueStream";
import { StepProgressHeader } from "@/components/patient/StepProgressHeader";
import { ConnectionStatusPill } from "@/components/portal/ConnectionStatusPill";

export default function TrackLookupPage() {
  const { snapshot, connected } = useQueueStream();
  const [query, setQuery] = useState("");
  const router = useRouter();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = query.trim().toUpperCase();
    if (!cleaned) return;
    router.push(`/track/${encodeURIComponent(cleaned)}`);
  };

  const quickTokens = [
    ...(snapshot?.activeCalls ?? []).slice(0, 3),
    ...(snapshot?.waitingTokens ?? []).slice(0, 4),
  ];

  return (
    <div className="medicueq-backdrop min-h-dvh">
      <div className="medicueq-shell flex flex-col justify-between px-[24px] pb-[24px] pt-[20px]">
        <div className="flex flex-col gap-[16px]">
          <StepProgressHeader
            step={5}
            total={5}
            stepLabel="LIVE QUEUE LOOKUP"
            title="Track Your Token"
            subtitle="Enter your token number to check live queue status."
            onBack={() => router.push("/")}
          />

          <div className="flex justify-end -mt-2">
            <ConnectionStatusPill connected={connected} />
          </div>

          <form onSubmit={handleSubmit} className="medicueq-card flex flex-col gap-[12px] p-[18px]">
            <label className="text-[12px] font-semibold text-[var(--text-primary)]">
              Token Number
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-[13px] top-1/2 h-[16px] w-[16px] -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g. D-025 or GEN-005"
                className="h-[44px] w-full rounded-[12px] border border-[var(--border-subtle)] bg-white pl-[38px] pr-[13px] text-[14px] font-semibold uppercase tracking-wide text-[var(--text-primary)] outline-none placeholder:normal-case placeholder:font-normal placeholder:tracking-normal placeholder:text-[var(--text-muted)] focus:border-[var(--bg-primary)]"
              />
            </div>

            <button
              type="submit"
              className="flex h-[48px] w-full items-center justify-center rounded-[12px] bg-[var(--bg-primary)] text-[15px] font-semibold text-white transition-colors hover:bg-[var(--bg-primary-hover)] cursor-pointer"
            >
              Track Live Queue
            </button>
          </form>

          {quickTokens.length > 0 && (
            <div className="medicueq-card p-[16px]">
              <p className="text-[12px] font-semibold text-[var(--text-muted)]">
                Active tokens right now
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {quickTokens.map((t) => (
                  <Link
                    key={t.id}
                    href={`/track/${encodeURIComponent(t.tokenNumber)}`}
                    className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-selected-card)] px-3.5 py-1.5 text-[12px] font-bold text-[var(--text-brand)] tabular-nums hover:border-[var(--bg-primary)]"
                  >
                    {t.tokenNumber}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>

        <Link
          href="/"
          className="mt-8 flex h-[46px] w-full items-center justify-center rounded-[12px] border border-[var(--border-subtle)] bg-white text-[14px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
        >
          Back to Clinic Landing
        </Link>
      </div>
    </div>
  );
}
