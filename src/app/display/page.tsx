"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Shield,
  Smartphone,
  User,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useQueueStream } from "@/hooks/useQueueStream";
import { getInternetClientNow, syncClientClockFromServer } from "@/lib/dateUtils";
import { announceTokenCall, stopCallAnnouncements, unlockCallAudio } from "@/lib/utils";
import { ConnectionStatusPill } from "@/components/portal/ConnectionStatusPill";
import {
  DEFAULT_CLINIC_BOOKING_STATUS,
  loadClinicBookingStatus,
  type ClinicBookingStatus,
} from "@/lib/portalAuth";

interface DisplayQueueRow {
  tokenNumber: string;
  patientName: string;
  cabin: string;
  doctorName: string;
  status: "next" | "waiting" | "paused";
}

const DEMO_NOW_SERVING = {
  tokenNumber: "D-018",
  patientName: "Karthik M.",
  doctorName: "Dr. Kumar",
  cabin: "Cabin 2",
};

const DEMO_UP_NEXT: DisplayQueueRow[] = [
  {
    tokenNumber: "D-019",
    patientName: "Meena S.",
    cabin: "Cabin 2",
    doctorName: "Dr. Kumar",
    status: "next",
  },
  {
    tokenNumber: "D-020",
    patientName: "Vijay Anand",
    cabin: "Cabin 3",
    doctorName: "Dr. Priya",
    status: "waiting",
  },
  {
    tokenNumber: "P-006",
    patientName: "Suresh K.",
    cabin: "Cabin 4",
    doctorName: "Dr. Priya",
    status: "waiting",
  },
  {
    tokenNumber: "R-011",
    patientName: "Fathima A.",
    cabin: "Cabin 7",
    doctorName: "Dr. Arjun Rao",
    status: "paused",
  },
];

function toInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "P.";
  if (parts.length === 1) return `${parts[0][0].toUpperCase()}.`;
  return `${parts[0][0].toUpperCase()}. ${parts[parts.length - 1][0].toUpperCase()}.`;
}

export default function DisplayBoardPage() {
  const prefersReduced = useReducedMotion();
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [privacyMode, setPrivacyMode] = useState(true);
  const [viewAllOpen, setViewAllOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [liveNow, setLiveNow] = useState<Date | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [bookingStatus, setBookingStatus] = useState<ClinicBookingStatus>(
    DEFAULT_CLINIC_BOOKING_STATUS
  );
  const [demoLiveQueue, setDemoLiveQueue] = useState<{
    nowServing: typeof DEMO_NOW_SERVING;
    upNext: DisplayQueueRow[];
  } | null>(null);
  const lastAnnouncedRef = useRef<{ token: string; key: string; ts: number }>({
    token: "",
    key: "",
    ts: 0,
  });
  const hydratedSnapshotRef = useRef(false);

  const { snapshot, loading, connected } = useQueueStream({
    onEvent: (event) => {
      if (event.type === "token_called" && event.tokenNumber) {
        const token = event.tokenNumber;
        lastAnnouncedRef.current = {
          token,
          key: `${token}|${event.timestamp}`,
          ts: Date.now(),
        };
        if (soundEnabled) {
          announceTokenCall(
            token,
            event.cabin,
            event.priority === "emergency",
            "tv"
          );
        }
      }
    },
  });

  // Unlock browser Web Audio & SpeechSynthesis on first interaction anywhere on TV screen
  useEffect(() => {
    const unlock = () => unlockCallAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  useEffect(() => {
    syncClientClockFromServer(snapshot?.updatedAt);
    setLiveNow(getInternetClientNow());
  }, [snapshot?.updatedAt]);

  useEffect(() => {
    setLiveNow(getInternetClientNow());
    const timer = window.setInterval(() => {
      setLiveNow(getInternetClientNow());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const trackUrl = `${window.location.origin}/track`;
    QRCode.toDataURL(trackUrl, { width: 140, margin: 1, color: { dark: "#17365d", light: "#ffffff" } })
      .then((url) => setQrDataUrl(url))
      .catch(() => {});
  }, []);

  useEffect(() => {
    setBookingStatus(loadClinicBookingStatus());
    fetch("/api/clinic-status", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.status) setBookingStatus(d.status);
      })
      .catch(() => {});

    let ch: BroadcastChannel | null = null;
    try {
      ch = new BroadcastChannel("medcueq-queue");
      ch.onmessage = (ev) => {
        if (ev.data?.nowServing) {
          setDemoLiveQueue({
            nowServing: ev.data.nowServing,
            upNext: ev.data.upNext || DEMO_UP_NEXT,
          });
        }
      };
    } catch {
      // ignore
    }

    return () => {
      ch?.close();
    };
  }, []);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const isLiveBackend = Boolean(snapshot && snapshot.doctors.length > 0);

  const nowServing = useMemo(() => {
    if (snapshot?.activeCalls && snapshot.activeCalls.length > 0) {
      const top = snapshot.activeCalls[0];
      return {
        tokenNumber: top.tokenNumber,
        patientName: top.patientName,
        doctorName: top.doctorName || "Doctor",
        cabin: top.cabin || "Cabin",
        calledAt: top.calledAt ?? "",
        recallCount: top.recallCount ?? 0,
        priority: top.priority,
      };
    }
    if (isLiveBackend) return null;
    const demo = demoLiveQueue?.nowServing || DEMO_NOW_SERVING;
    return {
      ...demo,
      calledAt: "",
      recallCount: 0,
      priority: "normal" as const,
    };
  }, [snapshot, isLiveBackend, demoLiveQueue]);

  const upNextRows: DisplayQueueRow[] = useMemo(() => {
    if (snapshot && (snapshot.waitingTokens.length > 0 || snapshot.heldTokens.length > 0)) {
      const waiting: DisplayQueueRow[] = snapshot.waitingTokens.map((t, idx) => ({
        tokenNumber: t.tokenNumber,
        patientName: t.patientName,
        cabin: t.cabin || "Cabin",
        doctorName: t.doctorName || "Doctor",
        status: idx === 0 ? "next" : "waiting",
      }));
      const held: DisplayQueueRow[] = snapshot.heldTokens.map((t) => ({
        tokenNumber: t.tokenNumber,
        patientName: t.patientName,
        cabin: t.cabin || "Cabin",
        doctorName: t.doctorName || "Doctor",
        status: "paused",
      }));
      return [...waiting, ...held];
    }
    if (isLiveBackend) return [];
    return demoLiveQueue?.upNext || DEMO_UP_NEXT;
  }, [snapshot, isLiveBackend, demoLiveQueue]);

  // Announce whenever active token changes or is recalled (fallback for serverless/poll updates)
  useEffect(() => {
    if (!nowServing) return;
    const callKey = `${nowServing.tokenNumber}|${nowServing.calledAt}|${nowServing.recallCount}`;
    if (!hydratedSnapshotRef.current) {
      hydratedSnapshotRef.current = true;
      lastAnnouncedRef.current = { token: nowServing.tokenNumber, key: callKey, ts: 0 };
      return;
    }
    if (callKey !== lastAnnouncedRef.current.key) {
      const recentlyCalledSameToken =
        lastAnnouncedRef.current.token === nowServing.tokenNumber &&
        Date.now() - lastAnnouncedRef.current.ts < 2500;
      lastAnnouncedRef.current = {
        token: nowServing.tokenNumber,
        key: callKey,
        ts: Date.now(),
      };
      if (soundEnabled && !recentlyCalledSameToken) {
        announceTokenCall(
          nowServing.tokenNumber,
          nowServing.cabin,
          nowServing.priority === "emergency",
          "tv"
        );
      }
    }
  }, [nowServing, soundEnabled]);

  const toggleFullscreen = async () => {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen().catch(() => {});
    } else {
      await document.exitFullscreen().catch(() => {});
    }
  };

  return (
    <div
      className="min-h-dvh w-full text-[var(--text-primary)] flex flex-col justify-between px-6 py-4 gap-4 overflow-x-hidden"
      style={{
        backgroundImage:
          "linear-gradient(135deg, rgba(244,251,252,0.92) 0%, rgba(232,248,246,0.90) 100%), url('/images/mint-healthcare-bg-desktop.webp')",
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
    >
      {/* Top Header */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <img
            src="/images/medcueq-logo.png"
            alt="MedcueQ"
            className="h-[58px] xl:h-[66px] w-auto object-contain"
          />
          <div className="h-10 w-px bg-[#CFE2F3]" />
          <div>
            <h1 className="text-[20px] font-extrabold text-[var(--text-primary)] leading-tight">
              {bookingStatus.clinicName || "Apollo City OPD"}
            </h1>
            <p className="text-[12.5px] font-medium text-[#5B7493]">
              {bookingStatus.clinicTagline || "Your health. Our priority."}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="inline-flex items-center gap-2.5 rounded-full bg-white/95 border border-[#DCEAF7] px-3 py-1.5 shadow-sm text-[13px] font-bold text-[var(--text-primary)]">
            <ConnectionStatusPill connected={connected} />
            <span aria-hidden="true" className="text-[#C4D6EA]">|</span>
            <span suppressHydrationWarning className="tabular-nums text-[#355273] font-semibold">
              Today:{" "}
              {liveNow
                ? liveNow.toLocaleDateString("en-GB", {
                    timeZone: "Asia/Kolkata",
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })
                : "—"}
            </span>
          </div>

          <div className="inline-flex items-center gap-2 rounded-full bg-white/95 border border-[#DCEAF7] px-4 py-2 shadow-sm text-[13.5px] font-extrabold text-[var(--text-primary)] tabular-nums">
            <Clock className="w-4 h-4 text-[var(--text-brand)]" />
            <span suppressHydrationWarning>
              {liveNow
                ? liveNow.toLocaleTimeString("en-US", {
                    timeZone: "Asia/Kolkata",
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  })
                : "--:--:--"}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              unlockCallAudio();
              const next = !soundEnabled;
              setSoundEnabled(next);
              if (next) {
                announceTokenCall(
                  nowServing?.tokenNumber || "A-001",
                  nowServing?.cabin || "Cabin 1",
                  false,
                  "tv"
                );
              } else {
                stopCallAnnouncements();
              }
            }}
            title={soundEnabled ? "Voice & Chime On (Click to mute)" : "Muted (Click to enable voice announcement)"}
            aria-label={soundEnabled ? "Mute voice announcement" : "Enable voice announcement"}
            className={`min-h-[44px] min-w-[44px] rounded-full border shadow-sm flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] ${
              soundEnabled
                ? "bg-[#E8F8F4] border-[#BDECE2] text-[#0D6B53]"
                : "bg-[var(--bg-surface)] border-[#DCEAF7] text-[#5B7493]"
            }`}
          >
            {soundEnabled ? (
              <Volume2 aria-hidden="true" className="w-4.5 h-4.5" />
            ) : (
              <VolumeX aria-hidden="true" className="w-4.5 h-4.5" />
            )}
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            className="min-h-[44px] min-w-[44px] rounded-full bg-white/95 border border-[#DCEAF7] shadow-sm flex items-center justify-center text-[#355273] hover:bg-[#F3F9FF] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)]"
          >
            {isFullscreen ? (
              <Minimize2 aria-hidden="true" className="w-4 h-4" />
            ) : (
              <Maximize2 aria-hidden="true" className="w-4 h-4" />
            )}
          </button>
        </div>
      </header>

      {/* Closed / Holiday Banner */}
      {!bookingStatus.isOpen && (
        <div
          role="alert"
          className="rounded-2xl border border-[#FECDD3] bg-[#FFF1F2] px-5 py-3 text-center text-[15px] font-bold text-[#BE123C] shadow-xs"
        >
          {bookingStatus.reason || "Clinic Closed"} — {bookingStatus.message || "Online token booking is currently paused."}
          {bookingStatus.reopenInfo ? ` (${bookingStatus.reopenInfo})` : ""}
        </div>
      )}

      {/* Main 2-Column Stage */}
      {loading && !snapshot ? (
        <div
          aria-busy="true"
          aria-label="Loading live queue display"
          className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] gap-5 items-stretch flex-1"
        >
          <div className="rounded-[26px] bg-white/75 border border-[#DCEAF7] p-7 flex flex-col items-center justify-center gap-4 animate-pulse">
            <div className="h-9 w-44 rounded-full bg-[#DCEAF7]" />
            <div className="h-28 w-72 rounded-2xl bg-[#CFE2F3]" />
            <div className="h-8 w-48 rounded-xl bg-[#DCEAF7]" />
            <div className="h-12 w-80 rounded-2xl bg-[#DCEAF7] mt-4" />
          </div>
          <div className="rounded-[26px] bg-white/85 border border-[#DCEAF7] p-5 flex flex-col gap-3 animate-pulse">
            <div className="h-8 w-48 rounded-xl bg-[#DCEAF7] mb-2" />
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex-1 rounded-2xl bg-[#EEF5FC] min-h-[72px]" />
            ))}
          </div>
        </div>
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] gap-5 items-stretch flex-1">
        {/* Left: NOW SERVING Hero Card */}
        <motion.section
          key={nowServing?.tokenNumber ?? "idle"}
          role="status"
          aria-live="assertive"
          aria-label={
            nowServing
              ? `Now serving token ${nowServing.tokenNumber} at ${nowServing.cabin}`
              : "No patient currently being called"
          }
          initial={prefersReduced ? false : { opacity: 0.9, scale: 0.99 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.25 }}
          className="relative rounded-[26px] p-7 text-[var(--text-on-primary)] flex flex-col items-center justify-between text-center overflow-hidden shadow-[0_20px_45px_rgba(14,116,232,0.28)]"
          style={{
            background:
              "linear-gradient(135deg, #0758C8 0%, #0E74E8 52%, #19A2EC 100%)",
          }}
        >
          {/* Subtle Medical Cross Watermark */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-6 left-6 text-white/10 text-[160px] font-black leading-none select-none"
          >
            +
          </div>

          {/* NOW SERVING Pill with Sound Arcs */}
          <div className="relative z-10 flex items-center gap-3 mt-1">
            <span className="text-white/50 text-[22px] font-bold tracking-widest select-none">
              (((
            </span>
            <div className="inline-flex items-center gap-2 rounded-full bg-[#1EC98B] px-6 py-2 text-[15px] font-extrabold tracking-wider uppercase text-[var(--text-on-primary)] shadow-md">
              <Volume2 className="w-5 h-5" />
              <span>{nowServing ? "NOW SERVING" : "STANDBY"}</span>
            </div>
            <span className="text-white/50 text-[22px] font-bold tracking-widest select-none">
              )))
            </span>
          </div>

          {/* Giant Token + Doctor */}
          {nowServing ? (
            <div className="relative z-10 my-2 space-y-2">
              <p className="text-[124px] lg:text-[142px] xl:text-[164px] font-black tracking-tight tabular-nums leading-[0.95] drop-shadow-sm">
                {nowServing.tokenNumber}
              </p>
              <p className="inline-flex items-center justify-center gap-2 text-[22px] xl:text-[26px] font-semibold text-white/95 pt-2">
                <User className="w-5 h-5 text-white/85" />
                <span>
                  {nowServing.doctorName} · {nowServing.cabin}
                </span>
              </p>
            </div>
          ) : (
            <div className="relative z-10 my-6 space-y-3">
              <p className="text-[52px] xl:text-[64px] font-black tracking-tight leading-tight">
                All Caught Up
              </p>
              <p className="text-[20px] font-semibold text-white/90">
                Waiting for the next patient to be called.
              </p>
            </div>
          )}

          {/* White Bottom Pill CTA */}
          <div className="relative z-10 w-full max-w-[440px] rounded-2xl bg-[var(--bg-surface)] text-[var(--text-primary)] py-3.5 px-6 shadow-lg flex items-center justify-center gap-2.5 text-[19px] font-extrabold">
            <span>
              {nowServing
                ? `Please proceed to ${nowServing.cabin}`
                : "New tokens will appear here live"}
            </span>
            <ArrowRight className="w-5 h-5 text-[var(--text-brand)]" />
          </div>
        </motion.section>

        {/* Right: Up Next in Queue */}
        <section className="rounded-[26px] bg-white/95 border border-[#DCEAF7] shadow-[0_14px_34px_rgba(23,54,93,0.06)] p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5">
              <Users className="w-6 h-6 text-[var(--text-brand)]" />
              <h2 className="text-[22px] xl:text-[24px] font-extrabold text-[var(--text-primary)]">
                Up Next in Queue
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setViewAllOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF6FF] hover:bg-[#E0EEFE] text-[var(--text-brand)] px-4 py-1.5 text-[13.5px] font-bold transition-colors"
            >
              <span>View All</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 flex flex-col gap-3">
            {upNextRows.length === 0 ? (
              <div className="flex-1 rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[#F8FBFE] px-6 py-10 flex flex-col items-center justify-center text-center gap-2">
                <CheckCircle2 aria-hidden="true" className="w-10 h-10 text-[#13A47B]" />
                <p className="text-[18px] font-extrabold text-[var(--text-primary)]">
                  Queue is clear
                </p>
                <p className="text-[13.5px] font-medium text-[#5B7493]">
                  New waiting tokens will appear here automatically.
                </p>
              </div>
            ) : upNextRows.slice(0, 4).map((row) => {
              const isNext = row.status === "next";
              const isPaused = row.status === "paused";
              return (
                <div
                  key={row.tokenNumber}
                  className={`flex-1 rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3 border transition-colors ${
                    isNext
                      ? "bg-[#E5F1FF] border-[#C4DFFD] border-s-4 border-s-[#0E74E8]"
                      : isPaused
                        ? "bg-[#FFF5DC] border-[#FDE2A6]"
                        : "bg-[var(--bg-surface)] border-[#E5EFF9]"
                  }`}
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <span className="text-[26px] xl:text-[30px] font-extrabold text-[var(--text-primary)] tabular-nums whitespace-nowrap min-w-[92px] shrink-0">
                      {row.tokenNumber}
                    </span>
                    <span className="text-[18px] xl:text-[20px] font-bold text-[var(--text-primary)] truncate">
                      {row.patientName}
                    </span>
                  </div>

                  <div className="flex items-center gap-3.5 shrink-0">
                    <span className="text-[15px] font-semibold text-[#5B7493] whitespace-nowrap">
                      {row.cabin}
                    </span>

                    {isNext ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-primary)] text-[var(--text-on-primary)] px-4 py-1.5 text-[14px] font-bold min-w-[104px] justify-center">
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Next</span>
                      </span>
                    ) : isPaused ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEF0C7] border border-[#F9D98C] text-[#B45309] px-4 py-1.5 text-[14px] font-bold min-w-[104px] justify-center">
                        <Pause className="w-3.5 h-3.5" />
                        <span>Paused</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F1F6FB] border border-[#DCEAF7] text-[#476485] px-4 py-1.5 text-[14px] font-bold min-w-[104px] justify-center">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Waiting</span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
      )}

      {/* Bottom Footer Strip */}
      <footer className="rounded-[20px] bg-white/95 border border-[#DCEAF7] shadow-[0_10px_26px_rgba(23,54,93,0.05)] px-5 py-3 flex flex-wrap items-center justify-between gap-4">
        {/* QR + Track on Phone */}
        <div className="flex items-center gap-4">
          <div className="w-[62px] h-[62px] rounded-xl bg-[var(--bg-surface)] border border-[#DCEAF7] p-1 shrink-0 flex items-center justify-center overflow-hidden">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="Scan to track your live queue token"
                className="w-full h-full object-contain"
              />
            ) : (
              <Smartphone aria-hidden="true" className="w-6 h-6 text-[var(--text-brand)]" />
            )}
          </div>

          <div className="flex items-start gap-2.5">
            <Smartphone className="w-5 h-5 text-[var(--text-brand)] shrink-0 mt-0.5" />
            <div>
              <p className="text-[14.5px] font-extrabold text-[var(--text-primary)]">
                Track your queue on your phone
              </p>
              <p className="text-[12px] text-[#5B7493]">
                Scan the QR code to view your live token status and estimated waiting time.
              </p>
            </div>
          </div>
        </div>

        {/* Clinic Open / Closed Status */}
        <div className="flex items-center gap-2.5">
          <div
            className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
              bookingStatus.isOpen
                ? "bg-[#D9F7EE] text-[#13A47B]"
                : "bg-[#FFF1F2] text-[#BE123C]"
            }`}
          >
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <p
              className={`text-[15px] font-extrabold ${
                bookingStatus.isOpen ? "text-[#0D6B53]" : "text-[#BE123C]"
              }`}
            >
              {bookingStatus.isOpen ? "Clinic Open" : "Booking Closed"}
            </p>
            <p className="text-[12px] text-[#5B7493]">
              {bookingStatus.isOpen ? "Live Queue in Operation" : bookingStatus.reason}
            </p>
          </div>
        </div>

        {/* Privacy Mode */}
        <button
          type="button"
          onClick={() => setPrivacyMode((p) => !p)}
          className="flex items-center gap-2.5 text-start hover:opacity-85 transition-opacity"
        >
          <div className="w-9 h-9 rounded-full bg-[#EAF4FF] text-[var(--text-brand)] flex items-center justify-center shrink-0">
            {privacyMode ? <Shield className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
          </div>
          <div>
            <p className="text-[14.5px] font-extrabold text-[var(--text-primary)]">
              {privacyMode ? "Privacy Mode" : "Full Name Mode"}
            </p>
            <p className="text-[12px] text-[#5B7493]">
              {privacyMode ? "Token numbers & initials only" : "Showing patient full names"}
            </p>
          </div>
        </button>
      </footer>

      {/* View All Queue Modal */}
      {viewAllOpen && (
        <div className="fixed inset-0 z-50 bg-[#0D2340]/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[var(--bg-surface)] border border-[#DCEAF7] shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[18px] font-extrabold text-[var(--text-primary)]">
                Full Lobby Queue ({upNextRows.length})
              </h3>
              <button
                type="button"
                onClick={() => setViewAllOpen(false)}
                className="w-8 h-8 rounded-lg bg-[#F3F8FE] text-[#355273] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 max-h-[55vh] overflow-y-auto">
              {upNextRows.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[#F8FBFE] px-4 py-8 text-center text-[13px] font-medium text-[#5B7493]">
                  All patients are currently served. New tokens will appear here automatically.
                </div>
              ) : (
                upNextRows.map((row) => (
                <div
                  key={row.tokenNumber}
                  className="rounded-xl border border-[#E2EEF9] bg-[#F8FBFE] px-4 py-2.5 flex items-center justify-between"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-extrabold text-[var(--text-brand)] tabular-nums">
                      {row.tokenNumber}
                    </span>
                    <span className="font-bold text-[var(--text-primary)]">{row.patientName}</span>
                  </div>
                  <span className="text-[12px] font-semibold text-[#5B7493]">
                    {row.cabin} · {row.status.toUpperCase()}
                  </span>
                </div>
              ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
