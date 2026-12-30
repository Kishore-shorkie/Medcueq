"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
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
  const prefersReduced = useReducedMotion();
  const { connected } = useQueueStream();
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
      if (!cleaned) {
        setLookupError("Enter your token number.");
        return;
      }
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

  return (
    <div className="medicueq-backdrop min-h-dvh overflow-x-hidden">
      <div
        style={{
          backgroundImage: "url('/images/mint-healthcare-bg.webp')",
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
        className="medicueq-shell flex flex-col overflow-hidden px-[20px] pb-[18px] pt-[14px]"
      >
        <div className="shrink-0">
          <StepProgressHeader
            step={1}
            total={5}
            title="Track Your Token"
            subtitle="Search by your token number or phone number."
            onBack={() => router.push("/")}
            hideProgress
          />
        </div>

        <div className="my-auto flex flex-col gap-[14px] py-4">
          <form onSubmit={handleSubmit} className="medicueq-card flex flex-col gap-[12px] p-[18px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-bold text-[var(--text-secondary)]">
                Lookup Mode
              </span>
              <ConnectionStatusPill connected={connected} />
            </div>

            <div className="relative grid grid-cols-2 rounded-[14px] bg-[#edf4fa] p-1 border border-[var(--border-alpha)]">
              {(
                [
                  { key: "token", label: "Token Number" },
                  { key: "phone", label: "Phone Number" },
                ] as const
              ).map((tab) => {
                const active = mode === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => {
                      setMode(tab.key);
                      setQuery("");
                      setLookupError(null);
                      setPhoneMatches(null);
                    }}
                    className={`relative min-h-[40px] rounded-[10px] text-[12.5px] font-bold transition-colors cursor-pointer ${
                      active
                        ? "text-[#0A57B3]"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="track-mode-pill"
                        transition={
                          prefersReduced
                            ? { duration: 0 }
                            : { type: "spring", stiffness: 440, damping: 36, mass: 0.75 }
                        }
                        className="absolute inset-0 rounded-[10px] border border-[#96C7F8] bg-[#EAF4FF] shadow-2xs"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <label className="text-[12px] font-bold text-[var(--text-primary)]">
              {mode === "token" ? "Token Number" : "Registered Phone Number"}
            </label>
            <div className="relative">
              {mode === "token" ? (
                <Search className="pointer-events-none absolute start-[13px] top-1/2 h-[16px] w-[16px] -translate-y-1/2 text-[var(--text-muted)]" />
              ) : (
                <Phone className="pointer-events-none absolute start-[13px] top-1/2 h-[16px] w-[16px] -translate-y-1/2 text-[var(--text-muted)]" />
              )}
              <input
                type={mode === "phone" ? "tel" : "text"}
                inputMode={mode === "phone" ? "tel" : "text"}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setLookupError(null);
                }}
                placeholder={mode === "phone" ? "e.g. 98765 43210" : "e.g. A-001 or R-003"}
                className={`min-h-[46px] w-full rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] ps-[38px] pe-[13px] text-[14px] font-semibold text-[var(--text-primary)] outline-none placeholder:normal-case placeholder:font-normal placeholder:tracking-normal placeholder:text-[var(--text-muted)] focus:border-[var(--bg-primary)] focus-visible:ring-2 focus-visible:ring-[var(--bg-selected-card)] ${
                  mode === "token" ? "uppercase tracking-wide" : "tabular-nums"
                }`}
              />
            </div>

            {lookupError && (
              <p
                key={lookupError}
                role="alert"
                className="animate-soft-shake text-[12px] font-semibold text-[var(--status-error)]"
              >
                {lookupError}
              </p>
            )}

            <button
              type="submit"
              disabled={searching}
              className="medicueq-cta-primary flex min-h-[48px] w-full items-center justify-center text-[15px] font-bold cursor-pointer disabled:opacity-60"
            >
              {searching ? "Searching..." : mode === "phone" ? "Find My Token" : "Track Live Queue"}
            </button>
          </form>

          {phoneMatches && phoneMatches.length > 0 && (
            <div className="medicueq-card p-[16px] space-y-2">
              <p className="text-[12px] font-bold text-[var(--text-muted)]">
                Matching tokens today
              </p>
              {phoneMatches.map((m) => (
                <Link
                  key={m.tokenNumber}
                  href={`/track/${encodeURIComponent(m.tokenNumber)}`}
                  className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-selected-card)] px-3.5 py-2.5 text-[13px] transition-all hover:border-[var(--bg-primary)] active:scale-[0.985]"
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
        </div>
      </div>
    </div>
  );
}
