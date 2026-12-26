"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { JourneyStepper, type LiveQueueStage } from "./JourneyStepper";
import { StepProgressHeader } from "./StepProgressHeader";

export interface LiveQueueViewProps {
  tokenNumber: string;
  doctorName: string;
  cabin: string;
  departmentName: string;
  patientsAhead: number;
  nowServing: string;
  etaMinutes: number;
  stage: LiveQueueStage;
  completedAtLabel?: string;
  onBack?: () => void;
  onShare?: () => void;
  onDone?: () => void;
  onBookAnother?: () => void;
  onStagePreview?: (stage: LiveQueueStage) => void;
  showPreviewSwitcher?: boolean;
}

function estimatedClockTime(minutes: number): string {
  const target = new Date(Date.now() + Math.max(0, minutes) * 60_000);
  return target.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function LiveQueueView({
  tokenNumber,
  doctorName,
  cabin,
  departmentName,
  patientsAhead,
  nowServing,
  etaMinutes,
  stage,
  completedAtLabel,
  onBack,
  onShare,
  onDone,
  onBookAnother,
  onStagePreview,
  showPreviewSwitcher = false,
}: LiveQueueViewProps) {
  const prefersReduced = useReducedMotion();
  const [steppedOutSeconds, setSteppedOutSeconds] = useState<number | null>(null);
  const [nearCabin, setNearCabin] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (steppedOutSeconds === null) return;
    if (steppedOutSeconds <= 0) {
      setSteppedOutSeconds(null);
      showToast("Your 5-minute break ended. Please return near the cabin.");
      return;
    }
    const timer = setTimeout(() => {
      setSteppedOutSeconds((prev) => (prev === null ? null : prev - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [steppedOutSeconds]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2600);
  };

  const handleSteppingOut = () => {
    if (steppedOutSeconds !== null) {
      setSteppedOutSeconds(null);
      showToast("Welcome back — your spot in the queue is active.");
    } else {
      setSteppedOutSeconds(300);
      showToast("Away timer started for 5:00.");
    }
  };

  const handleNearCabin = () => {
    setNearCabin(true);
    showToast(`Marked near ${cabin}.`);
  };

  const handleShare = async () => {
    if (onShare) {
      onShare();
      showToast("Share link ready for family.");
      return;
    }
    if (typeof window !== "undefined") {
      const shareUrl = `${window.location.origin}/track/${encodeURIComponent(tokenNumber)}`;
      if (navigator.share) {
        try {
          await navigator.share({
            title: `Medcueq Token ${tokenNumber}`,
            text: `Track token ${tokenNumber} for ${doctorName} (${cabin}) live:`,
            url: shareUrl,
          });
          return;
        } catch {
          // Fallback to clipboard
        }
      }
      await navigator.clipboard?.writeText(shareUrl).catch(() => {});
    }
    showToast("Tracking link copied for family.");
  };

  const tapSpring = prefersReduced ? undefined : { scale: 0.97 };

  const toastBanner = (
    <AnimatePresence>
      {toast && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.97 }}
          transition={{ type: "spring", bounce: 0, duration: 0.24 }}
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 inline-flex items-center gap-2 rounded-full bg-[var(--text-primary)] px-4 py-2.5 text-[12px] font-semibold text-[var(--text-on-primary)] shadow-[var(--shadow-card)] whitespace-nowrap"
        >
          <Check aria-hidden="true" className="h-3.5 w-3.5 text-[var(--bg-highlight)]" strokeWidth={2.8} />
          <span>{toast}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );

  // 05D · Visit Completed
  if (stage === "completed") {
    const timeLabel =
      completedAtLabel ||
      new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

    return (
      <div className="flex min-h-full flex-1 flex-col justify-between bg-[var(--bg-canvas)] px-[24px] pb-[24px] pt-[22px]">
        <div className="flex flex-col items-center gap-[16px]">
          <StepProgressHeader
            step={5}
            total={5}
            stepLabel="VISIT COMPLETED"
            onBack={onBack}
          />

          <motion.div
            initial={prefersReduced ? false : { scale: 0.85, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", bounce: 0, duration: 0.34 }}
            className="mt-1 flex h-[64px] w-[64px] items-center justify-center rounded-full bg-[var(--bg-selected-card)] text-[var(--status-success)]"
          >
            <Check aria-hidden="true" className="h-[28px] w-[28px]" strokeWidth={2.8} />
          </motion.div>

          <div role="status" aria-live="polite" className="text-center">
            <h1 className="text-balance text-[22px] font-bold text-[var(--text-primary)]">
              Thank You for Visiting
            </h1>
            <p className="mt-1 text-[13px] font-medium text-[var(--text-secondary)]">
              Your consultation with {doctorName} is complete.
            </p>
          </div>

          <div className="medicueq-card flex w-full flex-col items-center gap-[12px] p-[20px] text-center">
            <span className="text-[12px] font-semibold text-[var(--text-muted)]">
              Token Completed
            </span>
            <p className="text-[40px] font-bold leading-none text-[var(--text-brand)] tabular-nums">
              {tokenNumber}
            </p>
            <p className="text-[13px] font-semibold text-[var(--text-secondary)]">
              {doctorName} · {cabin} · {departmentName}
            </p>

            <div className="mt-1 flex w-full items-center justify-between rounded-[12px] bg-[var(--bg-muted)]/60 px-3.5 py-2.5 text-start text-[12px]">
              <div>
                <p className="font-medium text-[var(--text-muted)]">Finished at</p>
                <p className="font-bold text-[var(--text-primary)] tabular-nums">
                  {timeLabel}
                </p>
              </div>
              <div className="text-end">
                <p className="font-medium text-[var(--text-muted)]">Next step</p>
                <p className="font-bold text-[var(--text-primary)]">
                  Pharmacy / Lab
                </p>
              </div>
            </div>
          </div>

          <div className="w-full">
            <JourneyStepper stage="completed" />
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-[10px]">
          {showPreviewSwitcher && onStagePreview && (
            <PreviewSwitcher stage={stage} onChange={onStagePreview} />
          )}
          <motion.button
            type="button"
            whileTap={tapSpring}
            onClick={onDone || onBack}
            className="medicueq-cta-primary flex min-h-[48px] w-full items-center justify-center px-[16px] text-[15px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] focus-visible:ring-offset-2 whitespace-nowrap"
          >
            Done · Back to Clinic
          </motion.button>
          <motion.button
            type="button"
            whileTap={tapSpring}
            onClick={onBookAnother || onDone || onBack}
            className="flex min-h-[46px] w-full items-center justify-center rounded-[12px] border border-[var(--border-alpha)] bg-[var(--bg-surface)] px-[14px] text-[14px] font-semibold text-[var(--text-brand)] transition-colors hover:bg-[var(--bg-selected-card)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] whitespace-nowrap"
          >
            Book Another Visit
          </motion.button>
        </div>
        {toastBanner}
      </div>
    );
  }

  // 05C · Your Turn Now
  if (stage === "turn") {
    return (
      <div className="flex min-h-full flex-1 flex-col justify-between bg-[var(--bg-primary)] px-[24px] pb-[24px] pt-[22px] text-[var(--text-on-primary)]">
        <div className="flex flex-col gap-[14px]">
          <StepProgressHeader
            step={5}
            total={5}
            stepLabel={`YOUR VISIT · ${cabin.toUpperCase()}`}
            onBack={onBack}
            dark
          />

          <div
            role="status"
            aria-live="assertive"
            className="mt-4 flex flex-col items-center gap-[16px]"
          >
            <span className="inline-flex items-center gap-[6px] rounded-full bg-[var(--bg-highlight)] px-[12px] py-[6px] text-[12px] font-semibold text-[var(--text-primary)] whitespace-nowrap">
              <span
                aria-hidden="true"
                className="h-[6px] w-[6px] rounded-full bg-[var(--text-primary)] animate-live-dot"
              />
              YOUR TURN NOW
            </span>

            <p className="text-[60px] font-bold leading-none tracking-tight text-[var(--text-on-primary)] tabular-nums">
              {tokenNumber}
            </p>

            <div className="medicueq-card flex w-full flex-col items-center gap-[8px] p-[20px] text-center">
              <p className="inline-flex items-center gap-1.5 text-[20px] font-bold text-[var(--text-brand)]">
                <span>Proceed to {cabin}</span>
                <ArrowRight aria-hidden="true" className="h-5 w-5" strokeWidth={2.5} />
              </p>
              <p className="text-[13px] font-medium text-[var(--text-secondary)]">
                {doctorName} is ready to see you now.
              </p>
            </div>
          </div>

          <JourneyStepper stage="turn" />
        </div>

        <div className="mt-8 flex flex-col gap-[10px]">
          {showPreviewSwitcher && onStagePreview && (
            <PreviewSwitcher stage={stage} onChange={onStagePreview} dark />
          )}
          <div className="rounded-[20px] bg-[var(--bg-selected-card)] p-[14px] shadow-[var(--shadow-card)]">
            <p className="text-[13px] font-bold text-[var(--text-primary)]">
              Need wheelchair or assistance?
            </p>
            <p className="mt-[4px] text-[12px] text-[var(--text-secondary)]">
              Show this screen at the OPD reception desk.
            </p>
          </div>
        </div>
        {toastBanner}
      </div>
    );
  }

  // 05B · You are Next
  if (stage === "next") {
    return (
      <div className="flex min-h-full flex-1 flex-col justify-between bg-[var(--bg-canvas)] px-[24px] pb-[24px] pt-[22px]">
        <div className="flex flex-col gap-[14px]">
          <StepProgressHeader
            step={5}
            total={5}
            stepLabel="STEP 05 OF 05 · NEXT"
            title="Live Queue"
            onBack={onBack}
          />

          <div
            role="status"
            aria-live="polite"
            className="flex flex-col gap-[10px] rounded-[20px] bg-[var(--bg-highlight)] p-[18px] shadow-[var(--shadow-card)]"
          >
            <span className="inline-flex w-fit items-center gap-[6px] rounded-full bg-[var(--bg-surface)] px-[12px] py-[6px] text-[12px] font-semibold text-[var(--text-primary)] whitespace-nowrap">
              <span
                aria-hidden="true"
                className="h-[6px] w-[6px] rounded-full bg-[var(--text-primary)] animate-live-dot"
              />
              You&apos;re Next · Get Ready
            </span>
            <p className="text-balance text-[18px] font-bold leading-snug text-[var(--text-primary)]">
              Only {Math.max(1, patientsAhead)} patient ahead of {tokenNumber}
            </p>
            <p className="text-[13px] font-medium leading-snug text-[var(--text-primary)]">
              Please come near {cabin} ({departmentName}). Your turn is in ~
              {Math.max(2, etaMinutes)} mins.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-[12px]">
            <div className="medicueq-card flex flex-col items-center gap-[4px] p-[14px]">
              <span className="text-[12px] font-medium text-[var(--text-muted)]">
                Now Serving
              </span>
              <span className="text-[22px] font-bold text-[var(--text-primary)] tabular-nums">
                {nowServing}
              </span>
            </div>
            <div className="medicueq-card flex flex-col items-center gap-[4px] p-[14px]">
              <span className="text-[12px] font-medium text-[var(--text-muted)]">
                Est. Call
              </span>
              <span className="text-[22px] font-bold text-[var(--text-primary)] tabular-nums">
                ~{Math.max(2, etaMinutes)} mins
              </span>
            </div>
          </div>

          <JourneyStepper stage="next" />
        </div>

        <div className="mt-8 flex flex-col gap-[10px]">
          {showPreviewSwitcher && onStagePreview && (
            <PreviewSwitcher stage={stage} onChange={onStagePreview} />
          )}
          <motion.button
            type="button"
            whileTap={tapSpring}
            onClick={handleNearCabin}
            className="medicueq-cta-primary flex min-h-[48px] w-full items-center justify-center gap-1.5 px-[16px] text-[15px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] focus-visible:ring-offset-2 whitespace-nowrap"
          >
            {nearCabin ? (
              <>
                <Check aria-hidden="true" className="h-4 w-4" strokeWidth={2.6} />
                <span>Waiting near {cabin}</span>
              </>
            ) : (
              <span>I&apos;m Near {cabin}</span>
            )}
          </motion.button>
          <motion.button
            type="button"
            whileTap={tapSpring}
            onClick={handleShare}
            className="flex min-h-[46px] w-full items-center justify-center rounded-[12px] border border-[var(--border-alpha)] bg-[var(--bg-surface)] px-[14px] text-[14px] font-semibold text-[var(--text-brand)] transition-colors hover:bg-[var(--bg-selected-card)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] whitespace-nowrap"
          >
            Share Token with Family
          </motion.button>
        </div>
        {toastBanner}
      </div>
    );
  }

  // 05A · Waiting
  const etaLow = Math.max(5, etaMinutes - 3);
  const etaHigh = Math.max(etaLow + 5, etaMinutes + 2);

  return (
    <div className="flex min-h-full flex-1 flex-col justify-between bg-[var(--bg-canvas)] px-[24px] pb-[24px] pt-[22px]">
      <div className="flex flex-col gap-[14px]">
        <StepProgressHeader
          step={5}
          total={5}
          stepLabel="STEP 05 OF 05 · WAITING"
          onBack={onBack}
        />

        <div className="flex items-center justify-between gap-2">
          <h1 className="text-[22px] font-bold text-[var(--text-primary)]">
            Live Queue
          </h1>
          <span className="inline-flex items-center gap-[6px] rounded-full bg-[var(--bg-selected-card)] px-[12px] py-[6px] text-[12px] font-semibold text-[var(--text-brand)] whitespace-nowrap">
            <span
              aria-hidden="true"
              className="h-[6px] w-[6px] rounded-full bg-[var(--bg-primary)] animate-live-dot"
            />
            Live · Auto-updating
          </span>
        </div>

        <div
          role="status"
          aria-live="polite"
          className="flex flex-col items-center gap-[6px] rounded-[20px] bg-[var(--bg-primary)] p-[20px] text-center text-[var(--text-on-primary)] shadow-[var(--shadow-primary-btn)]"
        >
          <span className="text-[12px] font-semibold text-[var(--bg-highlight)] tabular-nums">
            Your Token: {tokenNumber}
          </span>
          <p className="text-[42px] font-bold leading-tight tabular-nums">
            {patientsAhead} Ahead
          </p>
          <p className="text-[13px] font-medium text-white/95">
            Est. Call ~{estimatedClockTime(etaMinutes)} · {doctorName} · {cabin}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-[12px]">
          <div className="medicueq-card flex flex-col items-center gap-[4px] p-[14px]">
            <span className="text-[12px] font-medium text-[var(--text-muted)]">
              Now Serving
            </span>
            <span className="text-[22px] font-bold text-[var(--text-primary)] tabular-nums">
              {nowServing}
            </span>
          </div>
          <div className="medicueq-card flex flex-col items-center gap-[4px] p-[14px]">
            <span className="text-[12px] font-medium text-[var(--text-muted)]">
              Rolling ETA
            </span>
            <span className="text-[22px] font-bold text-[var(--text-primary)] tabular-nums">
              {etaLow}–{etaHigh}m
            </span>
          </div>
        </div>

        <JourneyStepper stage="waiting" />
      </div>

      <div className="mt-8 flex flex-col gap-[10px]">
        {showPreviewSwitcher && onStagePreview && (
          <PreviewSwitcher stage={stage} onChange={onStagePreview} />
        )}
        <motion.button
          type="button"
          whileTap={tapSpring}
          onClick={handleSteppingOut}
          className={`flex min-h-[46px] w-full items-center justify-center rounded-[12px] border px-[14px] text-[14px] font-semibold tabular-nums transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] whitespace-nowrap ${
            steppedOutSeconds !== null
              ? "border-[var(--bg-primary)] bg-[var(--bg-selected-card)] text-[var(--text-brand)]"
              : "border-[var(--border-alpha)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
          }`}
        >
          {steppedOutSeconds !== null
            ? `Stepping out · ${formatCountdown(steppedOutSeconds)} left (I'm back)`
            : "Stepping Out (5 min)"}
        </motion.button>
        <motion.button
          type="button"
          whileTap={tapSpring}
          onClick={handleShare}
          className="flex min-h-[46px] w-full items-center justify-center rounded-[12px] border border-[var(--border-alpha)] bg-[var(--bg-surface)] px-[14px] text-[14px] font-semibold text-[var(--text-brand)] transition-colors hover:bg-[var(--bg-selected-card)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] whitespace-nowrap"
        >
          Share Token with Family
        </motion.button>
      </div>
      {toastBanner}
    </div>
  );
}

function PreviewSwitcher({
  stage,
  onChange,
  dark = false,
}: {
  stage: LiveQueueStage;
  onChange: (stage: LiveQueueStage) => void;
  dark?: boolean;
}) {
  const prefersReduced = useReducedMotion();

  return (
    <div
      className={`relative flex items-center justify-between gap-1 rounded-[12px] p-1 text-[11px] font-semibold ${
        dark ? "bg-white/15" : "bg-[var(--bg-muted)]"
      }`}
    >
      {(
        [
          { key: "waiting", label: "05A" },
          { key: "next", label: "05B" },
          { key: "turn", label: "05C" },
          { key: "completed", label: "05D" },
        ] as const
      ).map((item) => {
        const active = stage === item.key;
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => onChange(item.key)}
            className={`relative flex-1 min-h-[36px] rounded-[8px] px-2 py-1.5 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] ${
              active
                ? dark
                  ? "text-[var(--text-brand)]"
                  : "text-[var(--text-primary)]"
                : dark
                ? "text-white/85 hover:text-white"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            {active && (
              <motion.span
                layoutId={dark ? "preview-pill-dark" : "preview-pill-light"}
                transition={
                  prefersReduced
                    ? { duration: 0 }
                    : { type: "spring", bounce: 0, duration: 0.24 }
                }
                className="absolute inset-0 rounded-[8px] bg-[var(--bg-surface)] shadow-sm"
              />
            )}
            <span className="relative z-10">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
