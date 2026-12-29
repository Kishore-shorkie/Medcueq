"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Phone, Search } from "lucide-react";
import { useQueueStream } from "@/hooks/useQueueStream";
import { StepProgressHeader } from "@/components/patient/StepProgressHeader";
import { ConnectionStatusPill } from "@/components/portal/ConnectionStatusPill";

interface PhoneLookupMatch {
  tokenNumber: string;
  status: string;
  doctorName: string;
  cabin: string;
}

export default function TrackLookupPage() {
  const { snapshot, connected } = useQueueStream();
  const [mode, setMode] = useState<"token" | "phone">("token");
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [phoneMatches, setPhoneMatches] = useState<PhoneLookupMatch[] | null>(null);
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError(null);

    if (mode === "token") {
      const cleaned = query.trim().toUpperCase();
      if (!cleaned) return;
      router.push(`/track/${encodeURIComponent(cleaned)}`);
      return;
    }

    const digits = query.replace(/\D/g, "");
    if (digits.length < 10) {
      setLookupError("Enter a valid 10-digit phone number.");
      return;
    }

    setSearching(true);
    try {
      const res = await fetch(
        `/api/tokens/lookup?phone=${encodeURIComponent(digits)}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok) {
        setLookupError(data.error || "Could not look up phone number.");
        return;
      }
      const list = (data.tokens || []) as PhoneLookupMatch[];
      if (list.length === 1) {
        router.push(`/track/${encodeURIComponent(list[0].tokenNumber)}`);
        return;
      }
      setPhoneMatches(list);
      if (list.length === 0) {
        setLookupError("No token found for this phone number today.");
      }
    } catch {
      setLookupError("Network error. Please try again.");
    } finally {
      setSearching(false);
    }
  };

  const quickTokens = [
    ...(snapshot?.activeCalls ?? []).slice(0, 3),
    ...(snapshot?.waitingTokens ?? []).slice(0, 4),
  ];

  return (
    <div className="medicueq-backdrop min-h-dvh overflow-x-hidden">
      <div className="medicueq-shell flex flex-col overflow-hidden px-[20px] pb-[14px] pt-[14px]">
        <div className="no-scrollbar flex min-h-0 flex-1 flex-col gap-[14px] overflow-y-auto pb-1">
          <StepProgressHeader
            step={5}
            total={5}
            title="Track Your Token"
            subtitle="Search by token number or phone number."
            onBack={() => router.push("/")}
          />

          <div className="flex justify-end -mt-2">
            <ConnectionStatusPill connected={connected} />
          </div>

          <form onSubmit={handleSubmit} className="medicueq-card flex flex-col gap-[12px] p-[18px]">
            <div className="grid grid-cols-2 rounded-[12px] bg-[#edf4fa] p-1">
              <button
                type="button"
                onClick={() => {
                  setMode("token");
                  setQuery("");
                  setLookupError(null);
                  setPhoneMatches(null);
                }}
                className={`min-h-[38px] rounded-[9px] text-[12.5px] font-bold transition-colors cursor-pointer ${
                  mode === "token"
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                Token Number
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("phone");
                  setQuery("");
                  setLookupError(null);
                  setPhoneMatches(null);
                }}
                className={`min-h-[38px] rounded-[9px] text-[12.5px] font-bold transition-colors cursor-pointer ${
                  mode === "phone"
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                Phone Number
              </button>
            </div>

            <label className="text-[12px] font-semibold text-[var(--text-primary)]">
              {mode === "token" ? "Token Number" : "Registered Phone Number"}
            </label>
            <div className="relative">
              {mode === "token" ? (
                <Search className="pointer-events-none absolute left-[13px] top-1/2 h-[16px] w-[16px] -translate-y-1/2 text-[var(--text-muted)]" />
              ) : (
                <Phone className="pointer-events-none absolute left-[13px] top-1/2 h-[16px] w-[16px] -translate-y-1/2 text-[var(--text-muted)]" />
              )}
              <input
                type={mode === "phone" ? "tel" : "text"}
                inputMode={mode === "phone" ? "tel" : "text"}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setLookupError(null);
                }}
                placeholder={mode === "phone" ? "e.g. 98765 43210" : "e.g. R-001 or GEN-005"}
                className={`h-[44px] w-full rounded-[12px] border border-[var(--border-subtle)] bg-white pl-[38px] pr-[13px] text-[14px] font-semibold text-[var(--text-primary)] outline-none placeholder:normal-case placeholder:font-normal placeholder:tracking-normal placeholder:text-[var(--text-muted)] focus:border-[var(--bg-primary)] ${
                  mode === "token" ? "uppercase tracking-wide" : "tabular-nums"
                }`}
              />
            </div>

            {lookupError && (
              <p role="alert" className="text-[12px] font-semibold text-[var(--status-error)]">
                {lookupError}
              </p>
            )}

            <button
              type="submit"
              disabled={searching}
              className="flex h-[48px] w-full items-center justify-center rounded-[12px] bg-[var(--bg-primary)] text-[15px] font-semibold text-white transition-colors hover:bg-[var(--bg-primary-hover)] cursor-pointer disabled:opacity-60"
            >
              {searching ? "Searching..." : mode === "phone" ? "Find My Token" : "Track Live Queue"}
            </button>
          </form>

          {phoneMatches && phoneMatches.length > 0 && (
            <div className="medicueq-card p-[16px] space-y-2">
              <p className="text-[12px] font-semibold text-[var(--text-muted)]">
                Matching tokens today
              </p>
              {phoneMatches.map((m) => (
                <Link
                  key={m.tokenNumber}
                  href={`/track/${encodeURIComponent(m.tokenNumber)}`}
                  className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-selected-card)] px-3.5 py-2.5 text-[13px] hover:border-[var(--bg-primary)]"
                >
                  <span className="font-extrabold text-[var(--text-brand)] tabular-nums">
                    {m.tokenNumber}
                  </span>
                  <span className="text-[12px] font-medium text-[var(--text-secondary)]">
                    {m.doctorName} · {m.cabin}
                  </span>
                </Link>
              ))}
            </div>
          )}

          {quickTokens.length > 0 && mode === "token" && (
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
