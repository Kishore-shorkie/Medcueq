"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { SearchX } from "lucide-react";
import { useQueueStream } from "@/hooks/useQueueStream";
import { LiveQueueView } from "@/components/patient/LiveQueueView";
import { StepProgressHeader } from "@/components/patient/StepProgressHeader";
import type { LiveQueueStage } from "@/components/patient/JourneyStepper";

export default function TrackTokenPage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const tokenParam = decodeURIComponent(params?.token || "").trim().toUpperCase();
  const { snapshot, loading, connected } = useQueueStream();

  const token = snapshot?.tokens.find(
    (t) => t.tokenNumber.toUpperCase() === tokenParam
  );
  const waitingMatch = snapshot?.waitingTokens.find(
    (t) => t.tokenNumber.toUpperCase() === tokenParam
  );

  // Loading state while fetching today's live queue
  if (loading && !snapshot) {
    return (
      <div className="medicueq-backdrop min-h-dvh">
        <div className="medicueq-shell flex flex-col overflow-hidden px-[20px] py-[14px]">
          <StepProgressHeader
            step={5}
            total={5}
            title="Live Queue"
            onBack={() => router.push("/track")}
          />
          <div className="mt-4 space-y-3 animate-pulse" aria-busy="true" aria-label="Loading token status">
            <div className="h-[140px] rounded-[20px] bg-[#dceaf7]" />
            <div className="h-[72px] rounded-[16px] bg-[#edf4fa]" />
            <div className="h-[76px] rounded-[16px] bg-[#edf4fa]" />
          </div>
        </div>
      </div>
    );
  }

  // Real not-found state (never show fake demo data or PreviewSwitcher for invalid/expired tokens)
  if (!token) {
    return (
      <div className="medicueq-backdrop min-h-dvh">
        <div className="medicueq-shell flex flex-col justify-between overflow-hidden px-[20px] py-[14px]">
          <div>
            <StepProgressHeader
              step={5}
              total={5}
              title="Token Not Found"
              onBack={() => router.push("/track")}
            />
          </div>

          <div className="medicueq-card my-auto flex flex-col items-center gap-3 p-6 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--status-error-bg)] text-[var(--status-error)]">
              <SearchX aria-hidden="true" className="h-6 w-6" />
            </div>
            <h2 className="text-[18px] font-extrabold text-[var(--text-primary)]">
              No active token {tokenParam ? `"${tokenParam}"` : ""} today
            </h2>
            <p className="text-[13px] text-[var(--text-secondary)]">
              This token may be from a previous day or entered incorrectly. Please check the number and try again.
            </p>
          </div>

          <div className="flex flex-col gap-2.5">
            <Link
              href="/track"
              className="medicueq-cta-primary flex min-h-[48px] w-full items-center justify-center text-[14.5px] font-bold"
            >
              Search Another Token
            </Link>
            <Link
              href="/"
              className="flex min-h-[44px] w-full items-center justify-center rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[13.5px] font-semibold text-[var(--text-primary)]"
            >
              Back to Clinic Landing
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const derivedStage: LiveQueueStage =
    token.status === "completed" || token.status === "skipped"
      ? "completed"
      : token.status === "calling" || token.status === "serving"
      ? "turn"
      : (waitingMatch?.patientsAhead ?? 6) <= 1
      ? "next"
      : "waiting";

  // Scope Now Serving to THIS token's own doctor (not another doctor's cabin)
  const doctorActiveCall = snapshot?.activeCalls.find(
    (c) => token.doctorId && c.doctorId === token.doctorId
  );
  const nowServing = doctorActiveCall?.tokenNumber || "—";

  return (
    <div className="medicueq-backdrop min-h-dvh">
      <div className="medicueq-shell flex flex-col overflow-hidden">
        <LiveQueueView
          tokenNumber={token.tokenNumber}
          doctorName={token.doctorName || "Assigned Doctor"}
          cabin={token.cabin || ""}
          departmentName={token.departmentName || "OPD"}
          patientsAhead={waitingMatch?.patientsAhead ?? 0}
          nowServing={nowServing}
          etaMinutes={waitingMatch?.estimatedWaitMin ?? 10}
          stage={derivedStage}
          callAlertKey={`${token.calledAt || ""}|${token.recallCount}`}
          isUrgent={token.priority === "emergency"}
          connected={connected}
          completedAtLabel={
            token.completedAt
              ? new Date(token.completedAt).toLocaleTimeString([], {
                  hour: "numeric",
                  minute: "2-digit",
                })
              : undefined
          }
          onBack={() => router.back()}
          onDone={() => router.push("/")}
          onBookAnother={() => router.push("/")}
        />
      </div>
    </div>
  );
}
