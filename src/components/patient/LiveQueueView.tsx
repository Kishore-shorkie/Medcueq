"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Armchair,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  HeartPulse,
  Home,
  Info,
  LogOut,
  MapPin,
  Stethoscope,
  UserCheck,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { JourneyStepper, type LiveQueueStage } from "./JourneyStepper";
import { StepProgressHeader } from "./StepProgressHeader";
import { ConnectionStatusPill } from "@/components/portal/ConnectionStatusPill";
import { announceTokenCall, stopCallAnnouncements, unlockCallAudio } from "@/lib/utils";

export interface LiveQueueViewProps {
  tokenNumber: string;
  doctorName: string;
  cabin: string;
  departmentName: string;
  patientsAhead: number;
  nowServing: string;
  etaMinutes: number;
  stage: LiveQueueStage;
  callAlertKey?: string | null;
  isUrgent?: boolean;
  completedAtLabel?: string;
  connected?: boolean;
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
  callAlertKey,
  isUrgent = false,
  completedAtLabel,
  connected = true,
  onBack,
  onShare,
  onDone,
  onBookAnother,
  onStagePreview,
  showPreviewSwitcher = false,
}: LiveQueueViewProps) {
  const prefersReduced = useReducedMotion();
  const [nearCabin, setNearCabin] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [secondsAgo, setSecondsAgo] = useState(0);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelLast4, setCancelLast4] = useState("");
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const prevTurnAlertRef = useRef<string | null>(null);
  const mountedTurnRef = useRef(false);

  useEffect(() => {
    const unlock = () => unlockCallAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  useEffect(() => {
    if (stage !== "turn") {
      mountedTurnRef.current = true;
      prevTurnAlertRef.current = null;
      return;
    }
    const alertKey = `${tokenNumber}|${callAlertKey ?? "turn"}`;
    const isNewOrRecalled = prevTurnAlertRef.current !== alertKey;
    prevTurnAlertRef.current = alertKey;
    if (!isNewOrRecalled) return;
    mountedTurnRef.current = true;

    if (soundEnabled) {
      announceTokenCall(tokenNumber, cabin, isUrgent, "mobile");
    }
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate([180, 90, 180]);
    }
  }, [stage, callAlertKey, tokenNumber, cabin, isUrgent, soundEnabled]);

  useEffect(() => {
    setSecondsAgo(0);
    const interval = setInterval(() => {
      setSecondsAgo((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [nowServing, patientsAhead, stage]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2600);
  };

  const sendPatientEvent = async (action: "step_out" | "return" | "near_cabin") => {
    try {
      await fetch(
        `/api/tokens/${encodeURIComponent(tokenNumber)}/patient-event`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        }
      );
    } catch {
      // Preview mode or offline — keep optimistic UI active
    }
  };

  const handleNearCabin = () => {
    setNearCabin(true);
    showToast(`Marked near ${cabin}.`);
    void sendPatientEvent("near_cabin");
  };

  const handleShare = async () => {
    if (onShare) {
      onShare();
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
      <div
        style={{
          backgroundImage: "url('/images/mint-healthcare-bg.webp')",
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
        className="flex min-h-full flex-1 flex-col justify-between px-[20px] pb-[18px] pt-[16px]"
      >
        <div className="flex flex-col items-center gap-[12px]">
          <StepProgressHeader
            step={5}
            total={5}
            title="Visit Completed"
            onBack={onBack}
          />

          {/* Celebratory Royal Blue Checkmark Ring + Burst Rays */}
          <motion.div
            initial={prefersReduced ? false : { scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", bounce: 0, duration: 0.32 }}
            className="relative mt-1 flex h-[72px] w-[72px] items-center justify-center rounded-full border-[3.5px] border-[var(--brand-ring)] bg-[var(--bg-surface)] text-[var(--text-brand)] shadow-xs"
          >
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <motion.path
                d="M5 12.5L9.5 17L19 7.5"
                stroke="currentColor"
                strokeWidth="3.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={prefersReduced ? false : { pathLength: 0, opacity: 0 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{ duration: 0.34, delay: 0.08, ease: "easeOut" }}
              />
            </svg>
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="pointer-events-none absolute -left-8 -top-1 text-[var(--text-brand)]"
            >
              <path d="M18 8L12 3M16 14L8 12M18 20L11 20" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="pointer-events-none absolute -right-8 -top-1 text-[var(--text-brand)]"
            >
              <path d="M6 8L12 3M8 14L16 12M6 20L13 20" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
          </motion.div>

          <div role="status" aria-live="polite" className="text-center">
            <h1 className="text-balance text-[23px] font-extrabold tracking-tight text-[var(--text-primary)]">
              Thank You for Visiting
            </h1>
            <p className="mt-[2px] text-[12.5px] font-medium text-[var(--text-secondary)]">
              Your consultation with {doctorName} is complete.
            </p>
          </div>

          {/* Completed Token Summary Card */}
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", bounce: 0, duration: 0.3, delay: 0.1 }}
            className="medicueq-card flex w-full flex-col items-center gap-[10px] px-[14px] py-[18px] text-center"
          >
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard?.writeText(tokenNumber).catch(() => {});
                showToast(`Copied token ${tokenNumber}.`);
              }}
              aria-label={`Copy token number ${tokenNumber}`}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2 text-[12.5px] font-semibold text-[var(--text-secondary)] cursor-pointer hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)]"
            >
              <span>Token Number</span>
              <Copy aria-hidden="true" className="h-[13.5px] w-[13.5px] text-[var(--text-brand)]" />
            </button>

            <p className="py-0.5 text-[44px] font-extrabold leading-[1.05] tracking-tight text-[var(--text-brand)] tabular-nums">
              {tokenNumber}
            </p>

            <div className="flex flex-wrap items-center justify-center gap-x-[10px] gap-y-1 text-[12px] font-semibold text-[var(--text-primary)]">
              <span className="inline-flex items-center gap-[4px]">
                <UserCheck aria-hidden="true" className="h-[14px] w-[14px] text-[var(--text-brand)]" />
                {doctorName}
              </span>
              <span aria-hidden="true" className="h-[13px] w-px bg-[var(--border-subtle)]" />
              <span className="inline-flex items-center gap-[4px]">
                <Armchair aria-hidden="true" className="h-[14px] w-[14px] text-[var(--text-brand)]" />
                {cabin}
              </span>
              <span aria-hidden="true" className="h-[13px] w-px bg-[var(--border-subtle)]" />
              <span className="inline-flex items-center gap-[4px]">
                <Stethoscope aria-hidden="true" className="h-[14px] w-[14px] text-[var(--text-brand)]" />
                {departmentName}
              </span>
            </div>

            <div className="mt-1 grid w-full grid-cols-2 items-center rounded-[14px] bg-[var(--bg-selected-card)] px-[12px] py-[10px] text-start">
              <div className="flex items-center gap-[8px]">
                <Clock aria-hidden="true" className="h-[18px] w-[18px] shrink-0 text-[var(--text-brand)]" />
                <div>
                  <p className="text-[10.5px] font-medium text-[var(--text-muted)]">
                    Finished at
                  </p>
                  <p className="text-[13px] font-extrabold text-[var(--text-primary)] tabular-nums">
                    {timeLabel}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-[8px] border-s border-[var(--border-subtle)] ps-[12px]">
                <CheckCircle2 aria-hidden="true" className="h-[18px] w-[18px] shrink-0 text-[var(--text-brand)]" />
                <div>
                  <p className="text-[10.5px] font-medium text-[var(--text-muted)]">
                    Next Visit
                  </p>
                  <p className="text-[13px] font-extrabold text-[var(--text-primary)]">
                    As Scheduled
                  </p>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Closing Message with Subtle Curved Accent */}
          <div className="flex flex-col items-center pt-1 text-center">
            <p className="text-[14.5px] font-bold text-[var(--text-primary)]">
              We look forward to seeing you again!
            </p>
            <svg width="140" height="8" viewBox="0 0 140 8" fill="none" aria-hidden="true" className="mt-1 text-[var(--accent-sky)]">
              <path d="M2 6C42 1 98 1 138 6" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
            </svg>
          </div>

          <div className="flex w-full flex-col gap-[10px] pt-1">
            <motion.button
              type="button"
              whileTap={tapSpring}
              onClick={onBookAnother || onDone || onBack}
              className="medicueq-cta-primary relative flex min-h-[48px] w-full items-center justify-center gap-2 !rounded-full px-[16px] text-[15px] font-bold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] focus-visible:ring-offset-2 whitespace-nowrap"
            >
              <Calendar aria-hidden="true" className="h-[17px] w-[17px]" />
              <span>Book Another Visit</span>
              <ArrowRight aria-hidden="true" className="absolute end-[18px] h-[17px] w-[17px]" />
            </motion.button>

            <motion.button
              type="button"
              whileTap={tapSpring}
              onClick={onDone || onBack}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full border-[1.5px] border-[var(--bg-primary)] bg-[var(--bg-surface)] px-[14px] text-[14px] font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-selected-card)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] whitespace-nowrap"
            >
              <Home aria-hidden="true" className="h-[16px] w-[16px] text-[var(--text-brand)]" />
              <span>Back to Home</span>
            </motion.button>
          </div>
        </div>

        <div className="mt-3 flex flex-col gap-[10px]">
          <div className="flex flex-col items-center gap-1.5 pt-1">
            <div className="flex w-full items-center gap-3 px-6">
              <span className="h-px flex-1 bg-[var(--accent-mint-border)]" />
              <HeartPulse aria-hidden="true" className="h-[24px] w-[24px] text-[#35b8a6]" />
              <span className="h-px flex-1 bg-[var(--accent-mint-border)]" />
            </div>
            <p className="text-[13.5px] font-semibold tracking-wide text-[var(--text-primary)]">
              Take Care · Stay Healthy
            </p>
          </div>

          {showPreviewSwitcher && onStagePreview && (
            <PreviewSwitcher stage={stage} onChange={onStagePreview} />
          )}
        </div>
        {toastBanner}
      </div>
    );
  }

  // 05C · Your Turn Now
  if (stage === "turn") {
    return (
      <div
        style={{
          backgroundImage: "url('/images/mint-healthcare-bg.webp')",
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
        className="flex min-h-full flex-1 flex-col justify-between px-[20px] pb-[20px] pt-[16px]"
      >
        <StepProgressHeader
          step={5}
          total={5}
          title="Live Queue"
          onBack={onBack}
        />

        {/* Vertically Centered Arched ID-Card */}
        <div className="flex flex-1 flex-col items-center justify-center py-4">
          <motion.div
            role="status"
            aria-live="assertive"
            initial={prefersReduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", bounce: 0, duration: 0.32 }}
            className="relative mt-[64px] flex w-full flex-col items-center gap-[14px] rounded-b-[28px] rounded-t-none bg-gradient-to-b from-[#1a73e8] to-[#0b53c1] px-[18px] pb-[22px] pt-[28px] text-center text-[var(--text-on-primary)] shadow-[var(--shadow-primary-btn)]"
          >
            {/* Smooth Corner-to-Corner Arch Top Cap */}
            <svg
              viewBox="0 0 350 64"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="pointer-events-none absolute -top-[62px] left-0 h-[64px] w-full text-[#1a73e8]"
            >
              <path
                d="M0 64V46C0 34 6 26 20 22C115 -2 235 -2 330 22C344 26 350 34 350 46V64H0Z"
                fill="currentColor"
              />
            </svg>

            {/* Floating White Checkmark Circle + Radial Burst Rays */}
            <motion.div
              initial={prefersReduced ? false : { scale: 0.78, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", bounce: 0, duration: 0.32, delay: 0.06 }}
              className="absolute -top-[82px] left-1/2 z-10 flex h-[76px] w-[76px] -translate-x-1/2 items-center justify-center rounded-full border-[3px] border-[#9bcfff] bg-[var(--bg-surface)] text-[var(--text-brand)] ring-[3px] ring-white shadow-md"
            >
              <svg width="34" height="34" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <motion.path
                  d="M5 12.5L9.5 17L19 7.5"
                  stroke="currentColor"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={prefersReduced ? false : { pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 0.34, delay: 0.12, ease: "easeOut" }}
                />
              </svg>
              {/* Left & Right Radial Burst Rays */}
              <svg
                width="28"
                height="28"
                viewBox="0 0 28 28"
                fill="none"
                aria-hidden="true"
                className="pointer-events-none absolute -left-10 -top-1 text-[var(--text-brand)]"
              >
                <path d="M22 6L17 1M17 13L10 9M17 20L9 20" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
              </svg>
              <svg
                width="28"
                height="28"
                viewBox="0 0 28 28"
                fill="none"
                aria-hidden="true"
                className="pointer-events-none absolute -right-10 -top-1 text-[var(--text-brand)]"
              >
                <path d="M6 6L11 1M11 13L18 9M11 20L19 20" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
              </svg>
            </motion.div>

            <div>
              <h1 className="text-[26px] font-extrabold leading-tight tracking-tight text-[var(--text-on-primary)]">
                Your Turn Now!
              </h1>
              <p className="mt-[2px] text-[15px] font-semibold text-white/95">
                Proceed to {cabin}
              </p>
              <button
                type="button"
                onClick={() => {
                  unlockCallAudio();
                  const next = !soundEnabled;
                  setSoundEnabled(next);
                  if (next) {
                    announceTokenCall(tokenNumber, cabin, isUrgent, "mobile");
                  } else {
                    stopCallAnnouncements();
                  }
                }}
                className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 px-3 py-1 text-[11.5px] font-bold text-white transition-colors cursor-pointer"
              >
                {soundEnabled ? (
                  <>
                    <Volume2 aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>Voice Alert On · Mute</span>
                  </>
                ) : (
                  <>
                    <VolumeX aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>Voice Alert Muted · Tap to Enable</span>
                  </>
                )}
              </button>
            </div>

            {/* Inner Pure White Token Card */}
            <div className="medicueq-card flex w-full flex-col items-center gap-[8px] px-[14px] py-[18px] text-center">
              <span className="text-[13px] font-semibold text-[var(--text-muted)]">
                Your Token
              </span>
              <p className="py-0.5 text-[44px] font-extrabold leading-[1.05] tracking-tight text-[var(--text-brand)] tabular-nums">
                {tokenNumber}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-x-[10px] gap-y-1 pt-0.5 text-[12px] font-semibold text-[var(--text-primary)]">
                <span className="inline-flex items-center gap-[4px]">
                  <UserCheck aria-hidden="true" className="h-[14px] w-[14px] text-[var(--text-brand)]" />
                  {doctorName}
                </span>
                <span aria-hidden="true" className="h-[13px] w-px bg-[var(--border-subtle)]" />
                <span className="inline-flex items-center gap-[4px]">
                  <Armchair aria-hidden="true" className="h-[14px] w-[14px] text-[var(--text-brand)]" />
                  {cabin}
                </span>
                <span aria-hidden="true" className="h-[13px] w-px bg-[var(--border-subtle)]" />
                <span className="inline-flex items-center gap-[4px]">
                  <Stethoscope aria-hidden="true" className="h-[14px] w-[14px] text-[var(--text-brand)]" />
                  {departmentName}
                </span>
              </div>
            </div>

            <span aria-hidden="true" className="h-px w-full bg-white/20" />

            {/* Clock Instruction */}
            <div className="flex w-full items-center gap-[12px] px-1 text-left">
              <Clock aria-hidden="true" className="h-[24px] w-[24px] shrink-0 text-white/95" />
              <div>
                <p className="text-[13.5px] font-bold leading-snug text-[var(--text-on-primary)]">
                  Please proceed now to {cabin}.
                </p>
                <p className="text-[12px] font-medium text-white/85">
                  Your consultation is ready.
                </p>
              </div>
            </div>

            {/* Translucent Blue Milestone Stepper */}
            <div className="w-full rounded-[16px] bg-white/15 px-[16px] py-[12px]">
              <div className="relative flex items-center justify-between">
                <span aria-hidden="true" className="absolute left-3 right-3 top-[10px] h-[2px] bg-white/75" />
                {(["Waiting", "Next", "Your Turn"] as const).map((lbl, idx) => (
                  <div key={lbl} className="relative z-10 flex flex-col items-center gap-[5px]">
                    <span
                      className={`flex h-[22px] w-[22px] items-center justify-center rounded-full bg-[var(--bg-surface)] text-[var(--text-brand)] ${
                        idx === 2 ? "ring-4 ring-white/35" : ""
                      }`}
                    >
                      <Check aria-hidden="true" className="h-[13px] w-[13px]" strokeWidth={3.2} />
                    </span>
                    <span className={`text-[11px] ${idx === 2 ? "font-bold text-[var(--text-on-primary)]" : "font-medium text-white/90"}`}>
                      {lbl}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* White Pill CTA */}
            <motion.button
              type="button"
              whileTap={tapSpring}
              onClick={handleNearCabin}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[var(--bg-surface)] px-[16px] text-[15px] font-bold text-[var(--text-primary)] shadow-sm transition-colors hover:bg-[#f4f8fc] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white whitespace-nowrap"
            >
              <MapPin aria-hidden="true" className="h-[17px] w-[17px] text-[var(--text-brand)]" />
              <span>{nearCabin ? `Heading to ${cabin}` : `Go to ${cabin}`}</span>
              <ArrowRight aria-hidden="true" className="h-[17px] w-[17px] text-[var(--text-brand)]" />
            </motion.button>
          </motion.div>
        </div>

        <div className="mt-4 flex flex-col gap-[10px]">
          {showPreviewSwitcher && onStagePreview && (
            <PreviewSwitcher stage={stage} onChange={onStagePreview} />
          )}
        </div>
        {toastBanner}
      </div>
    );
  }

  // 05B · You are Next
  if (stage === "next") {
    return (
      <div
        style={{
          backgroundImage: "url('/images/mint-healthcare-bg.webp')",
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
        className="flex min-h-full flex-1 flex-col justify-between px-[20px] pb-[20px] pt-[16px]"
      >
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

          <JourneyStepper stage="next" patientsAhead={patientsAhead} />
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
    <div
      style={{
        backgroundImage: "url('/images/mint-healthcare-bg.webp')",
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
      className="flex h-full min-h-0 flex-1 flex-col overflow-hidden px-[20px] pb-[14px] pt-[14px]"
    >
      <div className="no-scrollbar flex min-h-0 flex-1 flex-col gap-[12px] overflow-y-auto pb-1">
        <StepProgressHeader
          step={5}
          total={5}
          title="Live Queue"
          onBack={onBack}
          rightSlot={
            connected ? (
              <span className="inline-flex items-center gap-[6px] rounded-full bg-[#e3f1fc] px-[10px] py-[4px] text-[11px] font-semibold text-[var(--text-brand)] whitespace-nowrap">
                <span
                  aria-hidden="true"
                  className="h-[6px] w-[6px] rounded-full bg-[var(--bg-primary)] animate-live-dot"
                />
                {secondsAgo < 5 ? "Live" : `${secondsAgo}s ago`}
              </span>
            ) : (
              <ConnectionStatusPill connected={false} />
            )
          }
        />

        {/* Hero Token Card */}
        <motion.div
          role="status"
          aria-live="polite"
          initial={prefersReduced ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: "spring", bounce: 0, duration: 0.3 }}
          className="flex flex-col items-center gap-[6px] rounded-[20px] bg-gradient-to-br from-[#2b74d6] to-[#1355b8] px-[18px] py-[20px] text-center text-[var(--text-on-primary)] shadow-[var(--shadow-primary-btn)]"
        >
          <span className="text-[13px] font-medium text-white/90 tabular-nums">
            Your Token: <strong className="font-bold text-[var(--text-on-primary)]">{tokenNumber}</strong>
          </span>
          <p className="text-[40px] font-extrabold leading-tight tracking-tight tabular-nums">
            {patientsAhead} Ahead
          </p>
          <p className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-white/95">
            <Clock aria-hidden="true" className="h-[14px] w-[14px] shrink-0" />
            <span>
              Est. Call – {estimatedClockTime(etaMinutes)} · {doctorName} · {cabin}
            </span>
          </p>
        </motion.div>

        {/* Now Serving & Rolling ETA Cards */}
        <div className="grid grid-cols-2 gap-[12px]">
          <div className="medicueq-card flex items-center gap-[10px] px-[12px] py-[14px]">
            <div className="flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-full bg-[#e6f1fc] text-[var(--text-brand)]">
              <Stethoscope aria-hidden="true" className="h-[18px] w-[18px]" />
            </div>
            <div>
              <p className="text-[11px] font-medium text-[var(--text-muted)]">
                Now Serving
              </p>
              <p className="text-[19px] font-extrabold leading-tight text-[var(--text-primary)] tabular-nums">
                {nowServing}
              </p>
            </div>
          </div>

          <div className="medicueq-card flex items-center gap-[10px] px-[12px] py-[14px]">
            <div className="flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-full bg-[#e6f1fc] text-[var(--text-brand)]">
              <Clock aria-hidden="true" className="h-[18px] w-[18px]" />
            </div>
            <div>
              <p className="text-[11px] font-medium text-[var(--text-muted)]">
                Est. Wait
              </p>
              <p className="text-[19px] font-extrabold leading-tight text-[var(--text-primary)] tabular-nums">
                {etaLow}–{etaHigh}m
              </p>
            </div>
          </div>
        </div>

        <JourneyStepper stage="waiting" patientsAhead={patientsAhead} />

        {/* Info Callout Banner */}
        <div className="flex items-center gap-[12px] rounded-[16px] border border-[#d6e8f5] bg-[var(--bg-selected-card)] px-[14px] py-[12px]">
          <Info aria-hidden="true" className="h-[22px] w-[22px] shrink-0 text-[var(--text-brand)]" />
          <p className="text-[12.5px] font-medium leading-snug text-[var(--text-primary)]">
            Please stay nearby.{" "}
            <strong className="font-bold">Your token</strong> will be called shortly.
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-[10px]">
        {showPreviewSwitcher && onStagePreview && (
          <PreviewSwitcher stage={stage} onChange={onStagePreview} />
        )}
        <motion.button
          type="button"
          whileTap={tapSpring}
          onClick={handleShare}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[14px] border-[1.5px] border-[#1d64d2] bg-[var(--bg-surface)] px-[14px] text-[14px] font-bold text-[var(--text-brand)] transition-colors hover:bg-[var(--bg-selected-card)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] whitespace-nowrap"
        >
          <Users aria-hidden="true" className="h-[17px] w-[17px]" />
          <span>Share Token with Family</span>
        </motion.button>
        <button
          type="button"
          onClick={() => {
            setCancelOpen((v) => !v);
            setCancelError(null);
          }}
          className="min-h-[44px] w-full rounded-[12px] border border-[var(--status-error)]/20 bg-[var(--status-error-bg)] text-[13px] font-semibold text-[var(--status-error)] hover:bg-[var(--status-error)]/15 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--status-error)]"
        >
          Cancel My Token
        </button>
        {cancelOpen && (
          <div className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-2.5 shadow-xs">
            <p className="text-[12px] font-semibold text-[var(--text-primary)]">
              Enter the last 4 digits of your phone number to cancel <strong>{tokenNumber}</strong>:
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={cancelLast4}
                onChange={(e) => {
                  setCancelLast4(e.target.value.replace(/\D/g, "").slice(0, 4));
                  setCancelError(null);
                }}
                placeholder="e.g. 3210"
                className="min-h-[40px] flex-1 rounded-[10px] border border-[var(--border-subtle)] px-3 text-[13.5px] font-bold tracking-widest tabular-nums outline-none focus:border-[var(--bg-primary)]"
              />
              <button
                type="button"
                disabled={cancelling || cancelLast4.length !== 4}
                onClick={async () => {
                  setCancelling(true);
                  setCancelError(null);
                  try {
                    const res = await fetch(
                      `/api/tokens/${encodeURIComponent(tokenNumber)}/patient-event`,
                      {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ action: "cancel", phoneLast4: cancelLast4 }),
                      }
                    );
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok) {
                      setCancelError(data.error || "Last 4 digits did not match.");
                      return;
                    }
                    showToast(`Token ${tokenNumber} cancelled.`);
                    setCancelOpen(false);
                    onDone?.();
                  } catch {
                    setCancelError("Network error. Please ask reception.");
                  } finally {
                    setCancelling(false);
                  }
                }}
                className="min-h-[40px] rounded-[10px] bg-[var(--status-error)] px-3.5 text-[12.5px] font-bold text-white cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                {cancelling ? "..." : "Confirm"}
              </button>
            </div>
            {cancelError && (
              <p role="alert" className="text-[11.5px] font-semibold text-[var(--status-error)]">
                {cancelError}
              </p>
            )}
          </div>
        )}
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
      className={`relative flex items-center justify-between gap-1 rounded-full p-1 text-[11.5px] font-bold ${
        dark ? "bg-white/15" : "bg-[#eaf3f8]"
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
            className={`relative flex-1 min-h-[34px] rounded-full px-2 py-1 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] ${
              active
                ? "text-[var(--text-brand)]"
                : dark
                ? "text-white/85 hover:text-[var(--text-on-primary)]"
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
                className="absolute inset-0 rounded-full border-[1.5px] border-[#1d64d2] bg-[var(--bg-surface)] shadow-xs"
              />
            )}
            <span className="relative z-10">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
