"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  AlertTriangle,
  Armchair,
  ArrowRight,
  ArrowUpDown,
  BarChart2,
  Briefcase,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Clock,
  Copy,
  Download,
  Hash,
  Headset,
  Info,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Printer,
  ScanLine,
  Search,
  Stethoscope,
  Thermometer,
  User,
  UserCheck,
  UserPlus,
  Users,
  X,
  Zap,
} from "lucide-react";
import { useQueueStream } from "@/hooks/useQueueStream";
import { LiveQueueView } from "./LiveQueueView";
import type { LiveQueueStage } from "./JourneyStepper";
import { StepProgressHeader } from "./StepProgressHeader";
import {
  HospitalHeroIllustration,
  TokenStarBadge,
} from "./HospitalHeroIllustration";

import {
  ACTIVE_TOKEN_KEY,
  DEMO_DOCTORS,
  DoctorAvatar,
  FieldError,
  PATIENT_PROFILE_KEY,
  REASON_PRESETS,
  STEP_ORDER,
  normalizePhone,
  tagFromDepartment,
  type DoctorOption,
  type FlowStep,
} from "./patientFlowShared";
import { ClinicDetailsSheet } from "./ClinicDetailsSheet";
import { generateTokenSlipPng, triggerBlobDownload } from "@/lib/tokenSlipImage";
import {
  DEFAULT_CLINIC_BOOKING_STATUS,
  loadClinicBookingStatus,
  type ClinicBookingStatus,
} from "@/lib/portalAuth";

export function PatientStepFlow() {
  const prefersReduced = useReducedMotion();
  const { snapshot, loading, connected } = useQueueStream();
  const isLiveBackend = Boolean(snapshot && snapshot.doctors.length > 0);

  const [step, setStep] = useState<FlowStep>("landing");
  const [direction, setDirection] = useState<1 | -1>(1);
  const [showClinicSheet, setShowClinicSheet] = useState(false);
  const [bookingStatus, setBookingStatus] = useState<ClinicBookingStatus>(
    DEFAULT_CLINIC_BOOKING_STATUS
  );

  useEffect(() => {
    const syncFromServer = () => {
      fetch("/api/clinic-status", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.status) {
            setBookingStatus(data.status);
          }
        })
        .catch(() => {
          setBookingStatus(loadClinicBookingStatus());
        });
    };

    setBookingStatus(loadClinicBookingStatus());
    syncFromServer();

    const interval = window.setInterval(syncFromServer, 4000);
    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent<ClinicBookingStatus>).detail;
      if (detail) setBookingStatus(detail);
    };
    const onStorage = () => setBookingStatus(loadClinicBookingStatus());
    window.addEventListener("medcueq:booking-status", onCustom);
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", syncFromServer);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("medcueq:booking-status", onCustom);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", syncFromServer);
    };
  }, []);

  // Saved active token for quick resume on Step 01
  const [savedToken, setSavedToken] = useState<string | null>(null);

  // Step 01 · Landing selected doctor preview
  const [selectedLandingDocId, setSelectedLandingDocId] = useState<string>("");

  // Step 02 · Select Doctor
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedChip, setSelectedChip] = useState("All");
  const [sortByShortest, setSortByShortest] = useState(true);
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>("");

  // Step 03 · Registration (New / Existing toggle)
  const [hasSavedProfile, setHasSavedProfile] = useState(false);
  const [patientType, setPatientType] = useState<"new" | "existing">("new");
  const [patientName, setPatientName] = useState("");
  const [patientPhone, setPatientPhone] = useState("");
  const [patientAge, setPatientAge] = useState("");
  const [patientGender, setPatientGender] = useState("");
  const [opNumber, setOpNumber] = useState("");
  const [reason, setReason] = useState("");
  const [requestedPriority, setRequestedPriority] = useState<"normal" | "priority" | "emergency">(
    "normal"
  );
  const [urgencyNote, setUrgencyNote] = useState("");
  const [prioritySheetOpen, setPrioritySheetOpen] = useState(false);
  const [draftPriority, setDraftPriority] = useState<"priority" | "emergency">("priority");
  const [draftUrgencyNote, setDraftUrgencyNote] = useState("");
  const [draftAgeError, setDraftAgeError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Field refs for auto-focusing the first invalid input
  const nameRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const ageRef = useRef<HTMLInputElement>(null);
  const opRef = useRef<HTMLInputElement>(null);
  const reasonRef = useRef<HTMLInputElement>(null);
  const bookingIdempotencyKeyRef = useRef<string | null>(null);

  // Step 04 & 05 · Confirmed & Live Queue
  const [issuedTokenNumber, setIssuedTokenNumber] = useState("D-025");
  const [copiedToken, setCopiedToken] = useState(false);
  const [sharedDone, setSharedDone] = useState(false);
  const [previewStage, setPreviewStage] = useState<LiveQueueStage>("waiting");
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2600);
  };

  const goToStep = (next: FlowStep, replace = false) => {
    setDirection(STEP_ORDER[next] >= STEP_ORDER[step] ? 1 : -1);
    setStep(next);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: prefersReduced ? "auto" : "smooth" });
      const nextHash = next === "landing" ? "" : `#${next}`;
      const url = `${window.location.pathname}${window.location.search}${nextHash}`;
      if (replace) {
        window.history.replaceState({ step: next }, "", url);
      } else {
        window.history.pushState({ step: next }, "", url);
      }
    }
  };

  // Keep the inbuilt glassy Back button 100% in sync with the phone's hardware Back stack
  const goBack = (fallback: FlowStep) => {
    if (typeof window !== "undefined" && window.history.state?.step) {
      window.history.back();
    } else {
      goToStep(fallback, true);
    }
  };

  const handleClearSavedProfile = () => {
    setPatientName("");
    setPatientPhone("");
    setPatientAge("");
    setPatientGender("");
    setOpNumber("");
    setReason("");
    setFieldErrors({});
    setHasSavedProfile(false);
    try {
      window.localStorage.removeItem(PATIENT_PROFILE_KEY);
    } catch {
      // Ignore storage error
    }
    showToast("Cleared saved details.");
  };

  // Sync hardware Back / Forward button with patient flow steps
  useEffect(() => {
    const onPopState = (e: PopStateEvent) => {
      const target = (e.state?.step as FlowStep | undefined) || "landing";
      if (target in STEP_ORDER) {
        setStep((curr) => {
          setDirection(STEP_ORDER[target] >= STEP_ORDER[curr] ? 1 : -1);
          return target;
        });
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Restore saved token & last patient details from localStorage
  // Auto-clear savedToken once completed, skipped, or from a previous day
  // (keep it while actively on Step 05 so the Visit Completed screen stays visible)
  useEffect(() => {
    if (!savedToken || !isLiveBackend || !snapshot || step === "live") return;
    const match = snapshot.tokens.find(
      (t) => t.tokenNumber.toUpperCase() === savedToken.toUpperCase()
    );
    if (!match || match.status === "completed" || match.status === "skipped") {
      try {
        window.localStorage.removeItem(ACTIVE_TOKEN_KEY);
      } catch {
        // Ignore storage error
      }
      setSavedToken(null);
    }
  }, [savedToken, isLiveBackend, snapshot, step]);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(ACTIVE_TOKEN_KEY);
      if (stored) setSavedToken(stored);
      const rawProfile = window.localStorage.getItem(PATIENT_PROFILE_KEY);
      if (rawProfile) {
        const profile = JSON.parse(rawProfile) as {
          patientName?: string;
          patientPhone?: string;
          patientAge?: string;
          patientGender?: string;
          opNumber?: string;
          patientType?: "new" | "existing";
        };
        if (profile.patientName) {
          setPatientName(profile.patientName);
          setHasSavedProfile(true);
        }
        if (profile.patientPhone) setPatientPhone(profile.patientPhone);
        if (profile.patientAge) setPatientAge(profile.patientAge);
        if (profile.patientGender) setPatientGender(profile.patientGender);
        if (profile.opNumber) setOpNumber(profile.opNumber);
        if (profile.patientType) setPatientType(profile.patientType);
      }
    } catch {
      // Storage unavailable
    }
  }, []);

  // Lock background scroll when the bottom sheet is open
  useEffect(() => {
    if (!showClinicSheet) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [showClinicSheet]);

  const doctorOptions: DoctorOption[] = useMemo(() => {
    if (!snapshot) return [];
    return snapshot.doctors.map((d) => {
      const ahead = d.waitingCount ?? 0;
      const eta = Math.max(5, (ahead + 1) * d.avgConsultMin);
      return {
        id: d.id,
        name: d.name,
        specialty: d.specialty,
        departmentId: d.departmentId,
        departmentName: d.departmentName || "General OPD",
        departmentTag: tagFromDepartment(d.departmentName || d.specialty),
        experience:
          d.status === "active"
            ? "Available now"
            : d.status === "break"
              ? "On break"
              : "Off Duty",
        cabin: d.cabin,
        avatarUrl: d.avatarUrl ?? null,
        waitRange: `${Math.max(5, eta - 3)}–${eta + 5} min`,
        etaMin: eta,
        patientsAhead: ahead,
        isAvailable: d.status === "active",
      };
    });
  }, [snapshot]);

  const filterChips = useMemo(() => {
    const tags = Array.from(new Set(doctorOptions.map((d) => d.departmentTag)));
    return ["All", ...tags];
  }, [doctorOptions]);

  const filteredDoctors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = doctorOptions.filter((doc) => {
      const matchesChip =
        selectedChip === "All" || doc.departmentTag === selectedChip;
      const matchesQuery =
        !q ||
        doc.name.toLowerCase().includes(q) ||
        doc.specialty.toLowerCase().includes(q) ||
        doc.departmentName.toLowerCase().includes(q);
      return matchesChip && matchesQuery;
    });
    const sorted = sortByShortest
      ? [...list].sort((a, b) => a.etaMin - b.etaMin)
      : [...list];
    // Pin the currently selected doctor to the top so a selection made on Page 01 is immediately visible
    if (selectedDoctorId) {
      const idx = sorted.findIndex((d) => d.id === selectedDoctorId);
      if (idx > 0) {
        const [picked] = sorted.splice(idx, 1);
        sorted.unshift(picked);
      }
    }
    return sorted;
  }, [doctorOptions, searchQuery, selectedChip, sortByShortest, selectedDoctorId]);

  const fastestDoctorId = useMemo(() => {
    const available = doctorOptions.filter((d) => d.isAvailable);
    if (available.length === 0) return "";
    return [...available].sort((a, b) => a.etaMin - b.etaMin)[0].id;
  }, [doctorOptions]);

  const selectedDoctor =
    doctorOptions.find((d) => d.id === selectedDoctorId) ??
    doctorOptions.find((d) => d.id === fastestDoctorId) ??
    doctorOptions[0] ??
    DEMO_DOCTORS[0];

  const liveNowServing = isLiveBackend
    ? snapshot?.activeCalls[0]?.tokenNumber || "—"
    : "D-018";
  const liveWaitingCount = isLiveBackend ? snapshot?.stats.waiting ?? 0 : 12;
  const liveEstRange = isLiveBackend
    ? `${Math.max(5, (snapshot?.stats.avgWaitMin ?? 20) - 5)} - ${(snapshot?.stats.avgWaitMin ?? 20) + 10} min`
    : "25 - 35 min";

  const landingDoctors = useMemo(() => {
    if (!isLiveBackend || !snapshot) return [];
    return snapshot.doctors
      .filter((d) => d.status !== "offline")
      .map((d) => {
      const activeCall = snapshot.activeCalls.find((c) => c.doctorId === d.id);
      const nextWaiting = snapshot.waitingTokens.find((t) => t.doctorId === d.id);
      const nameInitial = d.name
        .replace(/^\s*dr\.?\s+/i, "")
        .trim()
        .toUpperCase()
        .match(/[A-Z]/)?.[0];
      const prefix = (
        d.prefix?.trim().toUpperCase() ||
        nameInitial ||
        "D"
      ).replace(/-$/, "");
      const token =
        activeCall?.tokenNumber ?? nextWaiting?.tokenNumber ?? "—";
      const waiting = d.waitingCount ?? 0;
      // Match Page 02's exact wait-time formula so both pages always show the same numbers
      const etaMin = Math.max(5, (waiting + 1) * d.avgConsultMin);
      const waitRange = `${Math.max(5, etaMin - 3)}–${etaMin + 5} min`;
      const statusLabel = activeCall
        ? "Now Serving"
        : nextWaiting
          ? "Next"
          : d.status === "break"
            ? "On break"
            : "Ready";
      const subtitle = [d.specialty || d.departmentName, d.cabin]
        .filter(Boolean)
        .join(" · ");
      return {
        id: d.id,
        name: d.name,
        avatarUrl: d.avatarUrl ?? null,
        series: `${prefix}-Series`,
        subtitle,
        statusLabel,
        token,
        etaMin,
        waitRange,
        inQueue: waiting,
        isServing: Boolean(activeCall),
        isAvailable: d.status === "active",
      };
    });
  }, [isLiveBackend, snapshot]);

  const activeLandingDoctor =
    landingDoctors.find((d) => d.id === selectedLandingDocId) ??
    landingDoctors[0];

  const liveTokenMatch = isLiveBackend
    ? snapshot?.tokens.find(
        (t) => t.tokenNumber.toUpperCase() === issuedTokenNumber.toUpperCase()
      )
    : null;
  const liveWaitingMatch = isLiveBackend
    ? snapshot?.waitingTokens.find(
        (t) => t.tokenNumber.toUpperCase() === issuedTokenNumber.toUpperCase()
      )
    : null;

  const derivedLiveStage: LiveQueueStage = useMemo(() => {
    if (!isLiveBackend || !liveTokenMatch) return previewStage;
    if (liveTokenMatch.status === "completed") return "completed";
    if (
      liveTokenMatch.status === "calling" ||
      liveTokenMatch.status === "serving"
    ) {
      return "turn";
    }
    if ((liveWaitingMatch?.patientsAhead ?? 6) <= 1) return "next";
    return "waiting";
  }, [isLiveBackend, liveTokenMatch, liveWaitingMatch, previewStage]);

  const tapSpring = prefersReduced ? undefined : { scale: 0.97 };
  const slideDistance = prefersReduced ? 0 : 18;
  const viewTransition = prefersReduced
    ? { duration: 0 }
    : { type: "spring" as const, bounce: 0, duration: 0.28 };

  const clearFieldError = (key: string) => {
    if (fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: "" }));
    }
  };

  const inputClass = (hasError: boolean) =>
    `min-h-[44px] w-full rounded-[12px] border bg-[var(--bg-surface)] px-[13px] text-[13px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] transition-colors focus-visible:ring-2 ${
      hasError
        ? "border-[var(--status-error)] focus-visible:ring-[var(--status-error-border)]"
        : "border-[var(--border-alpha)] focus-visible:border-[var(--bg-primary)] focus-visible:ring-[var(--bg-selected-card)]"
    }`;

  const handleRegistrationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const nextErrors: Record<string, string> = {};
    const fieldRefs: Record<string, React.RefObject<HTMLInputElement | null>> = {
      patientName: nameRef,
      patientPhone: phoneRef,
      patientAge: ageRef,
      opNumber: opRef,
      reason: reasonRef,
    };
    const flag = (key: string, msg: string) => {
      nextErrors[key] = msg;
    };

    const phoneDigits = patientPhone.replace(/\D/g, "");
    if (!patientName.trim()) {
      flag("patientName", "Enter the patient's full name.");
    }
    if (patientType === "new") {
      if (!patientPhone.trim()) {
        flag("patientPhone", "Enter a phone number for queue updates.");
      } else if (phoneDigits.length < 10) {
        flag("patientPhone", "Enter a valid 10-digit phone number.");
      }
      if (!patientAge.trim()) {
        flag("patientAge", "Enter the patient's age.");
      }
    } else {
      if (!opNumber.trim()) {
        flag("opNumber", "Enter your OP number.");
      }
      if (!patientAge.trim()) {
        flag("patientAge", "Enter the patient's age.");
      }
      if (!patientPhone.trim()) {
        flag("patientPhone", "Enter a phone number for queue updates.");
      } else if (phoneDigits.length < 10) {
        flag("patientPhone", "Enter a valid 10-digit phone number.");
      }
    }
    if (requestedPriority === "normal" && !reason.trim()) {
      flag("reason", "Select or enter your reason for visit.");
    }

    setFieldErrors(nextErrors);
    const firstKey = Object.keys(nextErrors)[0];
    if (firstKey) {
      fieldRefs[firstKey]?.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      let tokenNum = "D-025";
      if (isLiveBackend) {
        if (!bookingIdempotencyKeyRef.current) {
          bookingIdempotencyKeyRef.current =
            typeof crypto !== "undefined" && "randomUUID" in crypto
              ? crypto.randomUUID()
              : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        }
        const res = await fetch("/api/tokens", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": bookingIdempotencyKeyRef.current,
          },
          body: JSON.stringify({
            departmentId: selectedDoctor.departmentId,
            doctorId: selectedDoctor.id,
            patientName: patientName.trim(),
            patientPhone: normalizePhone(patientPhone),
            patientType,
            patientAge: patientAge ? Number(patientAge) : null,
            patientGender: patientGender.trim() || undefined,
            opNumber: opNumber.trim().toUpperCase() || undefined,
            reason:
              reason.trim() ||
              urgencyNote.trim() ||
              (requestedPriority === "emergency"
                ? "Urgent emergency case"
                : requestedPriority === "priority"
                  ? "Urgent priority consultation"
                  : ""),
            priority: "normal",
            requestedPriority: requestedPriority === "normal" ? null : requestedPriority,
            urgencyNote: requestedPriority === "normal" ? undefined : urgencyNote.trim() || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not generate token.");
        tokenNum = data.token.tokenNumber;
      } else {
        setPreviewStage("waiting");
      }

      setIssuedTokenNumber(tokenNum);
      setSavedToken(tokenNum);
      setHasSavedProfile(true);
      bookingIdempotencyKeyRef.current = null;
      try {
        window.localStorage.setItem(ACTIVE_TOKEN_KEY, tokenNum);
        window.localStorage.setItem(
          PATIENT_PROFILE_KEY,
          JSON.stringify({
            patientName: patientName.trim(),
            patientPhone: normalizePhone(patientPhone),
            patientAge: patientAge.trim(),
            patientGender: patientGender.trim(),
            opNumber: opNumber.trim().toUpperCase(),
            patientType,
          })
        );
      } catch {
        // Ignore storage error
      }
      goToStep("confirmed", true);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "Could not generate token. Check your connection and try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveSlipPng = async () => {
    try {
      const blob = await generateTokenSlipPng({
        tokenNumber: issuedTokenNumber,
        doctorName: selectedDoctor.name,
        departmentName: selectedDoctor.departmentName,
        cabin: selectedDoctor.cabin,
        etaLabel: selectedDoctor.waitRange,
      });
      triggerBlobDownload(blob, `MedcueQ-Token-${issuedTokenNumber}.png`);
      showToast("Token slip saved as PNG image.");
    } catch {
      window.print();
    }
  };

  const handleShareToken = async () => {
    const shareUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}/track/${encodeURIComponent(issuedTokenNumber)}`
        : "";
    try {
      const blob = await generateTokenSlipPng({
        tokenNumber: issuedTokenNumber,
        doctorName: selectedDoctor.name,
        departmentName: selectedDoctor.departmentName,
        cabin: selectedDoctor.cabin,
        etaLabel: selectedDoctor.waitRange,
      });
      const file = new File([blob], `MedcueQ-Token-${issuedTokenNumber}.png`, {
        type: "image/png",
      });
      if (
        typeof navigator !== "undefined" &&
        navigator.canShare &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          title: `MedcueQ Token ${issuedTokenNumber}`,
          text: `${selectedDoctor.name} · ${selectedDoctor.cabin} · ${shareUrl}`,
          files: [file],
        });
        setSharedDone(true);
        setTimeout(() => setSharedDone(false), 2000);
        return;
      }
      // Desktop / unsupported browser fallback: download PNG + copy tracking link
      triggerBlobDownload(blob, `MedcueQ-Token-${issuedTokenNumber}.png`);
      if (typeof navigator !== "undefined" && shareUrl) {
        await navigator.clipboard?.writeText(shareUrl).catch(() => {});
      }
      setSharedDone(true);
      showToast("Token image saved & link copied for family.");
      setTimeout(() => setSharedDone(false), 2200);
    } catch {
      if (typeof navigator !== "undefined" && shareUrl) {
        await navigator.clipboard?.writeText(shareUrl).catch(() => {});
      }
      setSharedDone(true);
      showToast("Tracking link copied for family.");
      setTimeout(() => setSharedDone(false), 2000);
    }
  };

  return (
    <div className="medicueq-backdrop min-h-dvh overflow-x-hidden">
      <div className="medicueq-shell flex flex-col overflow-hidden">
        <AnimatePresence mode="wait" initial={false}>
          {/* STEP 01 · Clinic Landing */}
          {step === "landing" && (
            <motion.div
              key="landing"
              initial={{ opacity: 0, x: direction * slideDistance }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * -slideDistance }}
              transition={viewTransition}
              style={{
                backgroundImage: "url('/images/mint-healthcare-bg.webp')",
                backgroundSize: "cover",
                backgroundPosition: "center",
              }}
              className="relative flex h-full min-h-0 flex-1 flex-col overflow-hidden pb-[12px] pt-[12px]"
            >
              <div className="flex min-h-0 flex-1 flex-col">
                {/* Top Brand Header (progress bar removed on Landing) */}
                <div className="shrink-0 px-[20px]">
                  <StepProgressHeader step={1} total={5} showBrand hideProgress />
                </div>

                {/* Hero: Hospital Building (Left, nudged up) + Clinic Title & Open Now (Right, near top) */}
                <div className="relative -mt-[6px] flex shrink-0 items-start justify-between pr-[18px]">
                  <div className="-ml-[4px] -mt-[8px] shrink-0">
                    <HospitalHeroIllustration />
                  </div>

                  <div className="mt-[6px] flex flex-1 flex-col items-center text-center">
                    <h1 className="text-balance text-[22px] font-extrabold leading-[1.15] tracking-tight text-[var(--text-primary)]">
                      {bookingStatus.clinicName || "Apollo City OPD"}
                    </h1>
                    <p className="mt-[4px] inline-flex items-center gap-[4px] text-[12px] font-medium text-[var(--text-secondary)]">
                      {bookingStatus.clinicLocation || "Chennai"}
                      <MapPin
                        aria-hidden="true"
                        className="h-[12px] w-[12px] shrink-0 text-[#2a9d8f]"
                      />
                    </p>
                    {bookingStatus.isOpen ? (
                      <span className="mt-[8px] inline-flex items-center gap-[6px] rounded-full bg-[#d7f3ea] px-[12px] py-[4px] text-[11.5px] font-semibold text-[#177a69] whitespace-nowrap">
                        <span
                          aria-hidden="true"
                          className="h-[6px] w-[6px] rounded-full bg-[#1fa18d] animate-live-dot"
                        />
                        Open Now
                      </span>
                    ) : (
                      <span className="mt-[8px] inline-flex items-center gap-[6px] rounded-full bg-[#fff1f2] border border-[#fecdd3] px-[12px] py-[4px] text-[11.5px] font-semibold text-[#be123c] whitespace-nowrap">
                        <span
                          aria-hidden="true"
                          className="h-[6px] w-[6px] rounded-full bg-[#be123c]"
                        />
                        Closed Today
                      </span>
                    )}
                  </div>
                </div>

                {/* Live Queue Card (flexes to fill remaining phone height) */}
                <div className="relative z-10 -mt-[12px] flex min-h-0 flex-1 flex-col px-[16px]">
                  <div className="medicueq-card flex min-h-0 flex-1 w-full flex-col gap-[10px] p-[14px]">
                    <div className="flex items-center justify-between">
                      <h2 className="inline-flex items-center gap-[7px] text-[16px] font-bold text-[var(--text-primary)]">
                        <Users
                          aria-hidden="true"
                          className="h-[18px] w-[18px] text-[var(--text-brand)]"
                        />
                        Live Queue{landingDoctors.length > 0 ? ` (${landingDoctors.length})` : ""}
                      </h2>
                      <span className="inline-flex items-center gap-[5px] rounded-full bg-[#d7f3ea] px-[10px] py-[4px] text-[11px] font-semibold text-[#177a69] whitespace-nowrap">
                        <span
                          aria-hidden="true"
                          className="h-[6px] w-[6px] rounded-full bg-[#1fa18d] animate-live-dot"
                        />
                        Real-Time
                      </span>
                    </div>

                    {loading && !snapshot ? (
                      <div className="space-y-[8px] animate-pulse" aria-hidden="true">
                        <div className="h-[58px] rounded-[14px] bg-[#e5f5f0]" />
                        <div className="h-[58px] rounded-[14px] bg-[#f4f8fb]" />
                        <div className="h-[58px] rounded-[14px] bg-[#f4f8fb]" />
                        <div className="h-[54px] rounded-[14px] bg-[var(--bg-selected-card)]" />
                      </div>
                    ) : (
                      <>
                        <div
                          className={`no-scrollbar flex min-h-0 flex-1 flex-col gap-[8px] overflow-y-auto pe-0.5 ${
                            landingDoctors.length > 3 ? "scroller-fade-y pb-3" : ""
                          }`}
                        >
                          {landingDoctors.map((doc) => {
                            const isSelected = activeLandingDoctor?.id === doc.id;
                            return (
                              <motion.button
                                key={doc.id}
                                type="button"
                                whileTap={tapSpring}
                                aria-pressed={isSelected}
                                onClick={() => {
                                  setSelectedLandingDocId(doc.id);
                                  setSelectedDoctorId(doc.id);
                                }}
                                className={`flex w-full items-center justify-between gap-[6px] rounded-[14px] px-[9px] py-[9px] text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] ${
                                  isSelected
                                    ? "border border-[#bfe9dc] border-l-[4px] border-l-[#1b998b] bg-[#e5f5f0]"
                                    : "border border-[#e6eff5] bg-[#f4f8fb] hover:bg-[#edf5f9]"
                                }`}
                              >
                                <div className="flex min-w-0 flex-1 items-center gap-[8px]">
                                  <DoctorAvatar
                                    id={doc.id}
                                    name={doc.name}
                                    avatarUrl={doc.avatarUrl}
                                    isAvailable={doc.isAvailable}
                                    selected={isSelected}
                                    size="sm"
                                    showStatusDot={false}
                                    fallbackIcon={
                                      <Stethoscope
                                        aria-hidden="true"
                                        className="h-[16px] w-[16px]"
                                      />
                                    }
                                  />
                                  <div className="min-w-0">
                                    <p className="truncate text-[13px] font-bold leading-snug text-[var(--text-primary)]">
                                      {doc.name}
                                    </p>
                                    <p className="truncate text-[10.5px] font-medium text-[var(--text-secondary)]">
                                      {doc.subtitle}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex shrink-0 items-center gap-[8px]">
                                  <div className="border-s border-[var(--border-subtle)] ps-[8px] text-left">
                                    <p className="whitespace-nowrap text-[9.5px] font-medium text-[var(--text-muted)]">
                                      {doc.statusLabel}
                                    </p>
                                    <p className="whitespace-nowrap text-[15px] font-extrabold leading-tight text-[var(--text-primary)] tabular-nums">
                                      {doc.token}
                                    </p>
                                  </div>

                                  <span
                                    className={`inline-flex shrink-0 items-center gap-[3px] rounded-full px-[8px] py-[4px] text-[10.5px] font-semibold tabular-nums whitespace-nowrap ${
                                      isSelected
                                        ? "bg-[#c7eee3] text-[#176b5e]"
                                        : "bg-[#e4effa] text-[#285a99]"
                                    }`}
                                  >
                                    {doc.isServing ? (
                                      <Users aria-hidden="true" className="h-[11px] w-[11px]" />
                                    ) : (
                                      <Clock aria-hidden="true" className="h-[11px] w-[11px]" />
                                    )}
                                    {doc.etaMin}m
                                  </span>
                                </div>
                              </motion.button>
                            );
                          })}
                        </div>

                        {/* Estimated Wait Time & In Queue Summary Bar */}
                        <div className="flex items-center justify-between rounded-[14px] bg-[var(--bg-selected-card)] px-[12px] py-[10px]">
                          <div className="flex items-center gap-[8px]">
                            <Clock
                              aria-hidden="true"
                              className="h-[18px] w-[18px] shrink-0 text-[var(--text-brand)]"
                            />
                            <div>
                              <p className="text-[10.5px] font-medium text-[var(--text-secondary)]">
                                Estimated Wait Time
                              </p>
                              <p className="text-[14.5px] font-extrabold leading-tight text-[var(--text-primary)] tabular-nums">
                                {activeLandingDoctor?.waitRange ?? liveEstRange}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-[8px] border-s border-[var(--border-info)] ps-[12px]">
                            <Users
                              aria-hidden="true"
                              className="h-[17px] w-[17px] shrink-0 text-[var(--text-brand)]"
                            />
                            <div>
                              <p className="text-[10.5px] font-medium text-[var(--text-secondary)]">
                                In Queue
                              </p>
                              <p className="text-[14.5px] font-extrabold leading-tight text-[var(--text-primary)] tabular-nums">
                                #{activeLandingDoctor?.inQueue ?? liveWaitingCount}
                              </p>
                            </div>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Bottom: Token Badge (left) + Heading & Mint Teal Track pill (right) + Get Your Token + Clinic Details */}
              <div className="shrink-0 flex flex-col items-center px-[18px] pt-[12px]">
                <div className="flex w-full items-center justify-center gap-2.5">
                  <div className="shrink-0 scale-90">
                    <TokenStarBadge />
                  </div>

                  {savedToken ? (
                    <button
                      type="button"
                      onClick={() => {
                        setIssuedTokenNumber(savedToken);
                        goToStep("live");
                      }}
                      className="flex min-h-[44px] flex-col items-center justify-center gap-[4px] text-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] rounded-xl px-1"
                    >
                      <span className="text-[14px] font-bold text-[var(--text-primary)] leading-tight">
                        Resume token?
                      </span>
                      <span className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-[#79cfb9] bg-[#e5f5f0] px-3 text-[11.5px] font-bold text-[#0f5d48] shadow-xs transition-colors hover:bg-[#d5f0e8] whitespace-nowrap">
                        <span>Track live queue status</span>
                        <ChevronRight aria-hidden="true" className="h-[13px] w-[13px]" />
                      </span>
                    </button>
                  ) : (
                    <Link
                      href="/track"
                      className="flex min-h-[44px] flex-col items-center justify-center gap-[4px] text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] rounded-xl px-1"
                    >
                      <span className="text-[14px] font-bold text-[var(--text-primary)] leading-tight">
                        Already have a token?
                      </span>
                      <span className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-[#79cfb9] bg-[#e5f5f0] px-3 text-[11.5px] font-bold text-[#0f5d48] shadow-xs transition-colors hover:bg-[#d5f0e8] whitespace-nowrap">
                        <span>Track live queue status</span>
                        <ChevronRight aria-hidden="true" className="h-[13px] w-[13px]" />
                      </span>
                    </Link>
                  )}
                </div>

                {!bookingStatus.isOpen && (
                  <div className="mt-[10px] w-full rounded-[14px] border border-[#fecdd3] bg-[#fff1f2] px-[14px] py-[8px] text-center">
                    <p className="text-[12.5px] font-bold text-[#be123c]">
                      {bookingStatus.reason} — Token Booking Closed
                    </p>
                    <p className="mt-[2px] text-[11.5px] text-[#881337]">
                      {bookingStatus.message}
                    </p>
                    {bookingStatus.reopenInfo && (
                      <p className="mt-[3px] text-[11px] font-semibold text-[#be123c]">
                        {bookingStatus.reopenInfo}
                      </p>
                    )}
                  </div>
                )}

                <motion.button
                  type="button"
                  whileTap={bookingStatus.isOpen ? tapSpring : undefined}
                  disabled={!bookingStatus.isOpen}
                  onClick={() => {
                    if (bookingStatus.isOpen) goToStep("doctor");
                  }}
                  className="medicueq-cta-primary mt-[14px] flex min-h-[48px] w-full items-center justify-center gap-[10px] px-[16px] text-[15px] font-bold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] focus-visible:ring-offset-2 whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <ScanLine aria-hidden="true" className="h-[18px] w-[18px]" />
                  {bookingStatus.isOpen ? "Get Your Token" : "Booking Closed"}
                </motion.button>

                <button
                  type="button"
                  onClick={() => setShowClinicSheet(true)}
                  className="mt-[8px] inline-flex min-h-[40px] items-center gap-[6px] rounded-lg px-3 text-[13px] font-bold text-[var(--text-primary)] transition-colors hover:bg-white/60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] whitespace-nowrap"
                >
                  <Info aria-hidden="true" className="h-[15px] w-[15px] text-[var(--text-brand)]" />
                  Clinic Details
                  <ChevronRight aria-hidden="true" className="h-[14px] w-[14px]" />
                </button>

                <p className="mt-[4px] inline-flex max-w-[320px] items-start justify-center gap-[5px] text-start text-[10.5px] font-medium leading-[1.35] text-[var(--text-secondary)]">
                  <Headset aria-hidden="true" className="mt-[1px] h-[13px] w-[13px] shrink-0 text-[var(--text-secondary)]" />
                  <span>In case of medical emergency? Please go directly to the reception desk.</span>
                </p>
              </div>
            </motion.div>
          )}

          {/* STEP 02 · Select Doctor */}
          {step === "doctor" && (
            <motion.div
              key="doctor"
              initial={{ opacity: 0, x: direction * slideDistance }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * -slideDistance }}
              transition={viewTransition}
              style={{
                backgroundImage: "url('/images/mint-healthcare-bg.webp')",
                backgroundSize: "cover",
                backgroundPosition: "center",
              }}
              className="flex h-full min-h-0 flex-1 flex-col overflow-hidden px-[20px] pb-[14px] pt-[14px]"
            >
              <div className="flex min-h-0 flex-1 flex-col gap-[10px]">
                <StepProgressHeader
                  step={2}
                  total={5}
                  title="Select Doctor"
                  subtitle="Choose your preferred doctor to continue."
                  onBack={() => goBack("landing")}
                />

                {/* Search bar */}
                <div className="relative">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute start-[14px] top-1/2 h-[16px] w-[16px] -translate-y-1/2 text-[var(--text-muted)]"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search doctor by name..."
                    aria-label="Search doctor by name"
                    className={`min-h-[44px] w-full rounded-[14px] border border-[var(--border-alpha)] bg-[var(--bg-surface)] ps-[40px] ${
                      searchQuery ? "pe-[44px]" : "pe-[14px]"
                    } text-[13px] text-[var(--text-primary)] shadow-xs outline-none placeholder:text-[var(--text-muted)] focus-visible:border-[var(--bg-primary)] focus-visible:ring-2 focus-visible:ring-[var(--bg-selected-card)]`}
                  />
                  <AnimatePresence>
                    {searchQuery && (
                      <motion.button
                        type="button"
                        aria-label="Clear search"
                        initial={{ opacity: 0, scale: 0.85 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.85 }}
                        transition={prefersReduced ? { duration: 0 } : { duration: 0.14 }}
                        onClick={() => setSearchQuery("")}
                        className="absolute end-0 top-1/2 -translate-y-1/2 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)]"
                      >
                        <X aria-hidden="true" className="h-[15px] w-[15px]" />
                      </motion.button>
                    )}
                  </AnimatePresence>
                </div>

                {/* Filter chips with Deep Navy active pill */}
                <div className="scroller-fade-x no-scrollbar flex items-center gap-[8px] overflow-x-auto pb-0.5 pe-4">
                  {filterChips.map((chip) => {
                    const active = selectedChip === chip;
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => setSelectedChip(chip)}
                        className={`relative min-h-[34px] shrink-0 rounded-full px-[16px] text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] ${
                          active
                            ? "text-[var(--text-on-primary)]"
                            : "border border-[var(--border-alpha)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="doctor-filter-pill"
                            transition={
                              prefersReduced
                                ? { duration: 0 }
                                : { type: "spring", bounce: 0, duration: 0.24 }
                            }
                            className="absolute inset-0 rounded-full bg-[var(--text-primary)]"
                          />
                        )}
                        <span className="relative z-10">{chip}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Meta row */}
                <div className="flex items-center justify-between pt-0.5 text-[12.5px]">
                  <span className="inline-flex items-center gap-[6px] font-bold text-[var(--text-primary)] tabular-nums">
                    <Users aria-hidden="true" className="h-[15px] w-[15px] text-[var(--text-primary)]" />
                    Available Doctors ({filteredDoctors.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setSortByShortest((v) => !v)}
                    className="inline-flex items-center gap-1 rounded px-1 font-semibold text-[var(--text-brand)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] whitespace-nowrap"
                  >
                    <ArrowUpDown aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>{sortByShortest ? "Shortest Wait" : "Default Order"}</span>
                    <ChevronDown aria-hidden="true" className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Doctor cards (flexes to fill remaining height, scrollbar hidden) */}
                <div
                  className={`no-scrollbar flex min-h-0 flex-1 flex-col gap-[10px] overflow-y-auto ${
                    filteredDoctors.length > 3 ? "scroller-fade-y pb-4" : "pb-1"
                  }`}
                >
                  {loading && !snapshot ? (
                    [1, 2, 3].map((i) => (
                      <div
                        key={i}
                        aria-hidden="true"
                        className="h-[144px] rounded-[20px] border border-[var(--border-alpha)] bg-[var(--bg-surface)] animate-pulse"
                      />
                    ))
                  ) : filteredDoctors.length === 0 ? (
                    <div className="medicueq-card flex flex-col items-center gap-3 p-6 text-center text-[13px] text-[var(--text-secondary)]">
                      <p>No doctors match your current search or filter.</p>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery("");
                          setSelectedChip("All");
                        }}
                        className="inline-flex min-h-[40px] items-center rounded-[10px] border border-[var(--bg-primary)] bg-[var(--bg-surface)] px-4 text-[12.5px] font-bold text-[var(--text-brand)] hover:bg-[var(--bg-selected-card)] cursor-pointer"
                      >
                        Clear filters
                      </button>
                    </div>
                  ) : (
                    filteredDoctors.map((doc) => {
                      const isOffDuty = doc.experience === "Off Duty";
                      const selected = !isOffDuty && doc.id === selectedDoctor.id;
                      const isFastest =
                        !isOffDuty && filteredDoctors.length > 1 && doc.id === fastestDoctorId;
                      return (
                        <motion.button
                          key={doc.id}
                          layout={!prefersReduced}
                          transition={viewTransition}
                          type="button"
                          disabled={isOffDuty}
                          aria-disabled={isOffDuty}
                          whileTap={!isOffDuty ? tapSpring : undefined}
                          onClick={() => {
                            if (!isOffDuty) setSelectedDoctorId(doc.id);
                          }}
                          className={`w-full rounded-[20px] border p-[14px] text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] ${
                            isOffDuty
                              ? "opacity-55 cursor-not-allowed bg-[#F8FAFC] border-[var(--border-alpha)]"
                              : !doc.isAvailable
                                ? "opacity-75 cursor-pointer"
                                : "cursor-pointer"
                          } ${
                            selected
                              ? "border-[1.5px] border-[var(--bg-primary)] bg-[var(--bg-info-soft)] shadow-[var(--shadow-card)]"
                              : isFastest
                                ? "border-[1.5px] border-[var(--border-mint-strong)] bg-[var(--bg-mint-soft)] shadow-[var(--shadow-card)] hover:border-[#5cc4ab]"
                                : "border-[var(--border-alpha)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)] hover:border-[var(--border-subtle)]"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-[12px]">
                              <DoctorAvatar
                                id={doc.id}
                                name={doc.name}
                                avatarUrl={doc.avatarUrl}
                                isAvailable={doc.isAvailable}
                                selected={selected}
                              />
                              <div>
                                <div className="flex items-center gap-2">
                                  <p className="text-[16px] font-extrabold leading-tight text-[var(--text-primary)]">
                                    {doc.name}
                                  </p>
                                  {isFastest && (
                                    <span className="rounded-full bg-[var(--bg-highlight)] px-2.5 py-0.5 text-[10.5px] font-bold text-[#144a42] whitespace-nowrap">
                                      Fastest
                                    </span>
                                  )}
                                </div>
                                <p className="text-[12px] font-medium text-[var(--text-secondary)]">
                                  {doc.specialty}
                                </p>
                                <div className="mt-[5px] flex flex-wrap items-center gap-[6px]">
                                  <span
                                    className={`inline-flex items-center gap-[4px] rounded-full px-2 py-0.5 text-[10.5px] font-bold whitespace-nowrap ${
                                      doc.experience === "Available now"
                                        ? "bg-[#d7f3ea] text-[#0f5d48]"
                                        : doc.experience === "On break"
                                          ? "bg-[#fef2cf] text-[#b45309]"
                                          : "bg-[var(--status-error-bg)] text-[var(--status-error)]"
                                    }`}
                                  >
                                    <span
                                      aria-hidden="true"
                                      className={`h-[5px] w-[5px] rounded-full ${
                                        doc.experience === "Available now"
                                          ? "bg-[#159978]"
                                          : doc.experience === "On break"
                                            ? "bg-[#d97706]"
                                            : "bg-[var(--status-error)]"
                                      }`}
                                    />
                                    {doc.experience}
                                  </span>
                                  <span className="inline-flex items-center gap-[3px] text-[11px] font-medium text-[var(--text-secondary)] whitespace-nowrap">
                                    <MapPin aria-hidden="true" className="h-[11.5px] w-[11.5px] text-[var(--text-brand)]" />
                                    {doc.cabin}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <span
                              className={`mt-1 flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border transition-colors ${
                                selected
                                  ? "border-[var(--bg-primary)] bg-[var(--bg-primary)] text-[var(--text-on-primary)]"
                                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                              }`}
                            >
                              {selected && (
                                <Check aria-hidden="true" className="h-[13px] w-[13px]" strokeWidth={3} />
                              )}
                            </span>
                          </div>

                          <div className="mt-[10px] grid grid-cols-2 items-center rounded-[12px] bg-[#f1f6fb] px-3 py-2.5">
                            <div className="flex items-center gap-[8px]">
                              <Clock aria-hidden="true" className="h-[15px] w-[15px] shrink-0 text-[var(--text-brand)]" />
                              <div>
                                <p className="text-[10.5px] font-medium text-[var(--text-muted)]">
                                  Estimated wait
                                </p>
                                <p className="text-[15px] font-extrabold leading-tight text-[var(--text-brand)] tabular-nums">
                                  {doc.waitRange}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-[8px] border-s border-[var(--border-card-muted)] ps-3">
                              <Users aria-hidden="true" className="h-[15px] w-[15px] shrink-0 text-[var(--text-brand)]" />
                              <div>
                                <p className="text-[10.5px] font-medium text-[var(--text-muted)]">
                                  Queue
                                </p>
                                <p className="text-[13px] font-bold text-[var(--text-primary)] tabular-nums">
                                  {doc.patientsAhead} ahead
                                </p>
                              </div>
                            </div>
                          </div>
                        </motion.button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Bottom Continue Button & Help Pill */}
              <div className="mt-2 shrink-0 flex flex-col items-center gap-[6px]">
                <motion.button
                  type="button"
                  whileTap={selectedDoctor.experience !== "Off Duty" ? tapSpring : undefined}
                  disabled={filteredDoctors.length === 0 || selectedDoctor.experience === "Off Duty"}
                  onClick={() => {
                    if (selectedDoctor.experience !== "Off Duty") goToStep("register");
                  }}
                  className="medicueq-cta-primary flex min-h-[48px] w-full items-center justify-center gap-1.5 px-[16px] text-[14.5px] font-bold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] focus-visible:ring-offset-2 whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {selectedDoctor.experience === "Off Duty"
                    ? `${selectedDoctor.name} is Off Duty`
                    : `Continue with ${selectedDoctor.name}`}
                  <ChevronRight aria-hidden="true" className="h-[17px] w-[17px]" />
                </motion.button>
                <button
                  type="button"
                  onClick={() => setShowClinicSheet(true)}
                  className="inline-flex min-h-[36px] items-center gap-[5px] rounded-lg px-2 text-[12px] font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-brand)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] whitespace-nowrap"
                >
                  <Info aria-hidden="true" className="h-[13.5px] w-[13.5px] text-[var(--text-brand)]" />
                  Need help? Contact reception desk.
                </button>
              </div>
            </motion.div>
          )}

          {/* STEP 03A / 03B · Patient Registration */}
          {step === "register" && (
            <motion.div
              key="register"
              initial={{ opacity: 0, x: direction * slideDistance }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * -slideDistance }}
              transition={viewTransition}
              style={{
                backgroundImage: "url('/images/mint-healthcare-bg.webp')",
                backgroundSize: "cover",
                backgroundPosition: "center",
              }}
              className="flex h-full min-h-0 flex-1 flex-col overflow-hidden px-[18px] pb-[10px] pt-[10px]"
            >
              <form
                noValidate
                onSubmit={handleRegistrationSubmit}
                className="flex min-h-0 flex-1 flex-col gap-[8px]"
              >
                <div className="no-scrollbar flex min-h-0 flex-1 flex-col gap-[8px] overflow-y-auto touch-pan-y overscroll-contain pb-2">
                  <div className="shrink-0">
                    <StepProgressHeader
                      step={3}
                      total={5}
                      title="Patient Registration"
                      subtitle="Fill in your details below."
                      onBack={() => goBack("doctor")}
                    />
                  </div>

                  {/* Segmented Horizontal Toggle: New Patient / Existing Patient */}
                  <div className="shrink-0 grid grid-cols-2 rounded-[18px] bg-white/80 p-[4px] shadow-xs border border-[var(--border-alpha)]">
                    {(
                      [
                        { key: "new", label: "New Patient", icon: UserPlus },
                        { key: "existing", label: "Existing Patient", icon: UserCheck },
                      ] as const
                    ).map((tab) => {
                      const Icon = tab.icon;
                      const active = patientType === tab.key;
                      return (
                        <motion.button
                          key={tab.key}
                          type="button"
                          whileTap={tapSpring}
                          onClick={() => {
                            setPatientType(tab.key);
                            setFieldErrors({});
                          }}
                          className={`relative flex min-h-[40px] items-center justify-center gap-[8px] rounded-[14px] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] ${
                            active
                              ? "text-[var(--text-primary)]"
                              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="patient-type-bg"
                              transition={
                                prefersReduced
                                  ? { duration: 0 }
                                  : { type: "spring", bounce: 0, duration: 0.26 }
                              }
                              className="absolute inset-0 rounded-[14px] border border-[#79cfb9] bg-[#c9f0e6]"
                            />
                          )}
                          <Icon aria-hidden="true" className="relative z-10 h-[17px] w-[17px]" />
                          <span className="relative z-10 text-[13.5px] font-bold whitespace-nowrap">
                            {tab.label}
                          </span>
                        </motion.button>
                      );
                    })}
                  </div>

                  {/* Form Card with directional slide between New & Existing Patient */}
                  <div className="shrink-0 overflow-x-hidden">
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div
                        key={patientType}
                        initial={{
                          opacity: 0,
                          x: prefersReduced ? 0 : patientType === "existing" ? 24 : -24,
                        }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{
                          opacity: 0,
                          x: prefersReduced ? 0 : patientType === "existing" ? -24 : 24,
                        }}
                        transition={
                          prefersReduced
                            ? { duration: 0 }
                            : { type: "spring", bounce: 0, duration: 0.24 }
                        }
                        className="medicueq-card flex flex-col gap-[8px] p-[12px]"
                      >
                    {hasSavedProfile && (
                      <div className="flex justify-end -mb-1">
                        <button
                          type="button"
                          onClick={handleClearSavedProfile}
                          className="shrink-0 min-h-[28px] rounded-lg px-2 text-[11px] font-semibold text-[var(--text-brand)] hover:bg-[var(--bg-selected-card)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] whitespace-nowrap"
                        >
                          Not you? Clear
                        </button>
                      </div>
                    )}

                    {/* Patient Name */}
                    <div className="flex flex-col gap-[5px]">
                      <label
                        htmlFor="patient-name"
                        className="text-[12px] font-bold text-[var(--text-primary)]"
                      >
                        Patient Name *
                      </label>
                      <div className="relative">
                        <User
                          aria-hidden="true"
                          className="pointer-events-none absolute start-[12px] top-1/2 h-[15px] w-[15px] -translate-y-1/2 text-[var(--text-muted)]"
                        />
                        <input
                          ref={nameRef}
                          id="patient-name"
                          type="text"
                          autoComplete="name"
                          aria-invalid={Boolean(fieldErrors.patientName)}
                          aria-describedby={fieldErrors.patientName ? "err-name" : undefined}
                          value={patientName}
                          onChange={(e) => {
                            setPatientName(e.target.value);
                            clearFieldError("patientName");
                          }}
                          placeholder="Enter your full name"
                          className={`${inputClass(Boolean(fieldErrors.patientName))} ps-[36px]`}
                        />
                      </div>
                      <FieldError id="err-name" message={fieldErrors.patientName} />
                    </div>

                    {patientType === "new" ? (
                      <>
                        {/* Phone Number */}
                        <div className="flex flex-col gap-[5px]">
                          <label
                            htmlFor="patient-phone"
                            className="text-[12px] font-bold text-[var(--text-primary)]"
                          >
                            Phone Number *
                          </label>
                          <div className="relative">
                            <Phone
                              aria-hidden="true"
                              className="pointer-events-none absolute start-[12px] top-1/2 h-[15px] w-[15px] -translate-y-1/2 text-[var(--text-muted)]"
                            />
                            <input
                              ref={phoneRef}
                              id="patient-phone"
                              type="tel"
                              inputMode="tel"
                              autoComplete="tel"
                              aria-invalid={Boolean(fieldErrors.patientPhone)}
                              aria-describedby={fieldErrors.patientPhone ? "err-phone" : undefined}
                              value={patientPhone}
                              onChange={(e) => {
                                setPatientPhone(
                                  e.target.value.replace(/[^\d+\s-]/g, "")
                                );
                                clearFieldError("patientPhone");
                              }}
                              placeholder="+91 98765 43210"
                              className={`${inputClass(Boolean(fieldErrors.patientPhone))} ps-[36px]`}
                            />
                          </div>
                          <FieldError id="err-phone" message={fieldErrors.patientPhone} />
                        </div>

                        {/* Age & Gender */}
                        <div className="grid grid-cols-[90px_1fr] gap-[10px]">
                          <div className="flex flex-col gap-[5px]">
                            <label
                              htmlFor="patient-age"
                              className="text-[12px] font-bold text-[var(--text-primary)]"
                            >
                              Age *
                            </label>
                            <div className="relative">
                              <Calendar
                                aria-hidden="true"
                                className="pointer-events-none absolute start-[12px] top-1/2 h-[15px] w-[15px] -translate-y-1/2 text-[var(--text-muted)]"
                              />
                              <input
                                ref={ageRef}
                                id="patient-age"
                                type="number"
                                inputMode="numeric"
                                min={0}
                                max={120}
                                aria-invalid={Boolean(fieldErrors.patientAge)}
                                aria-describedby={fieldErrors.patientAge ? "err-age" : undefined}
                                value={patientAge}
                                onChange={(e) => {
                                  setPatientAge(e.target.value);
                                  clearFieldError("patientAge");
                                }}
                                placeholder="28"
                                className={`${inputClass(Boolean(fieldErrors.patientAge))} ps-[36px]`}
                              />
                            </div>
                            <FieldError id="err-age" message={fieldErrors.patientAge} />
                          </div>

                          <div className="flex flex-col gap-[5px]">
                            <span
                              id="patient-gender-label"
                              className="text-[12px] font-bold text-[var(--text-primary)]"
                            >
                              Gender
                            </span>
                            <div
                              role="radiogroup"
                              aria-labelledby="patient-gender-label"
                              className="grid grid-cols-3 gap-[4px] rounded-[12px] border border-[var(--border-alpha)] bg-[var(--bg-surface)] p-[3px] min-h-[44px]"
                            >
                              {(["Male", "Female", "Other"] as const).map((g) => {
                                const active = patientGender === g;
                                return (
                                  <button
                                    key={g}
                                    type="button"
                                    role="radio"
                                    aria-checked={active}
                                    onClick={() => setPatientGender(active ? "" : g)}
                                    className={`relative flex items-center justify-center rounded-[9px] text-[11.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] ${
                                      active
                                        ? "text-[var(--text-primary)]"
                                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                                    }`}
                                  >
                                    {active && (
                                      <motion.span
                                        layoutId="gender-pill-bg"
                                        transition={
                                          prefersReduced
                                            ? { duration: 0 }
                                            : { type: "spring", bounce: 0, duration: 0.22 }
                                        }
                                        className="absolute inset-0 rounded-[9px] bg-[var(--bg-selected-card)] border border-[var(--border-info)]"
                                      />
                                    )}
                                    <span className="relative z-10">{g}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        {/* Existing Patient: OP Number & Age */}
                        <div className="grid grid-cols-2 gap-[10px]">
                          <div className="flex flex-col gap-[5px]">
                            <label
                              htmlFor="op-number"
                              className="text-[12px] font-bold text-[var(--text-primary)]"
                            >
                              OP Number *
                            </label>
                            <div className="relative">
                              <Hash
                                aria-hidden="true"
                                className="pointer-events-none absolute start-[12px] top-1/2 h-[15px] w-[15px] -translate-y-1/2 text-[var(--text-muted)]"
                              />
                              <input
                                ref={opRef}
                                id="op-number"
                                type="text"
                                aria-invalid={Boolean(fieldErrors.opNumber)}
                                aria-describedby={fieldErrors.opNumber ? "err-op" : undefined}
                                value={opNumber}
                                onChange={(e) => {
                                  setOpNumber(e.target.value.toUpperCase());
                                  clearFieldError("opNumber");
                                }}
                                placeholder="OP-2026-4418"
                                className={`${inputClass(Boolean(fieldErrors.opNumber))} ps-[34px]`}
                              />
                            </div>
                            <FieldError id="err-op" message={fieldErrors.opNumber} />
                          </div>
                          <div className="flex flex-col gap-[5px]">
                            <label
                              htmlFor="existing-age"
                              className="text-[12px] font-bold text-[var(--text-primary)]"
                            >
                              Age *
                            </label>
                            <div className="relative">
                              <Calendar
                                aria-hidden="true"
                                className="pointer-events-none absolute start-[12px] top-1/2 h-[15px] w-[15px] -translate-y-1/2 text-[var(--text-muted)]"
                              />
                              <input
                                ref={ageRef}
                                id="existing-age"
                                type="number"
                                inputMode="numeric"
                                min={0}
                                max={120}
                                aria-invalid={Boolean(fieldErrors.patientAge)}
                                aria-describedby={fieldErrors.patientAge ? "err-age-ex" : undefined}
                                value={patientAge}
                                onChange={(e) => {
                                  setPatientAge(e.target.value);
                                  clearFieldError("patientAge");
                                }}
                                placeholder="28"
                                className={`${inputClass(Boolean(fieldErrors.patientAge))} ps-[36px]`}
                              />
                            </div>
                            <FieldError id="err-age-ex" message={fieldErrors.patientAge} />
                          </div>
                        </div>

                        <div className="flex flex-col gap-[5px]">
                          <label
                            htmlFor="existing-phone"
                            className="text-[12px] font-bold text-[var(--text-primary)]"
                          >
                            Phone Number *
                          </label>
                          <div className="relative">
                            <Phone
                              aria-hidden="true"
                              className="pointer-events-none absolute start-[12px] top-1/2 h-[15px] w-[15px] -translate-y-1/2 text-[var(--text-muted)]"
                            />
                            <input
                              ref={phoneRef}
                              id="existing-phone"
                              type="tel"
                              inputMode="tel"
                              autoComplete="tel"
                              aria-invalid={Boolean(fieldErrors.patientPhone)}
                              aria-describedby={fieldErrors.patientPhone ? "err-phone-ex" : undefined}
                              value={patientPhone}
                              onChange={(e) => {
                                setPatientPhone(
                                  e.target.value.replace(/[^\d+\s-]/g, "")
                                );
                                clearFieldError("patientPhone");
                              }}
                              placeholder="+91 98765 43210"
                              className={`${inputClass(Boolean(fieldErrors.patientPhone))} ps-[36px]`}
                            />
                          </div>
                          <FieldError id="err-phone-ex" message={fieldErrors.patientPhone} />
                        </div>
                      </>
                    )}

                    {/* Reason for Visit */}
                    <div className="flex flex-col gap-[6px]">
                      <label
                        htmlFor="visit-reason"
                        className="inline-flex items-center gap-[6px] text-[12px] font-bold text-[var(--text-primary)]"
                      >
                        <ClipboardList aria-hidden="true" className="h-[14px] w-[14px] text-[var(--text-brand)]" />
                        <span>
                          {requestedPriority === "normal"
                            ? "Reason for Visit *"
                            : "Reason for Visit (Optional)"}
                        </span>
                      </label>

                      <div className="scroller-fade-x no-scrollbar flex flex-nowrap gap-[6px] overflow-x-auto pb-0.5 pe-4">
                        {REASON_PRESETS.map((preset) => {
                          const PresetIcon = preset.icon;
                          const active =
                            reason.trim().toLowerCase() === preset.label.toLowerCase();
                          return (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() => {
                                setReason(active ? "" : preset.label);
                                clearFieldError("reason");
                              }}
                              className={`inline-flex min-h-[34px] items-center gap-[5px] rounded-full border px-3 text-[11.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] ${
                                active
                                  ? "border-[#79cfb9] bg-[#c9f0e6] text-[#144a42]"
                                  : "border-[var(--border-alpha)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
                              }`}
                            >
                              <PresetIcon aria-hidden="true" className="h-[13px] w-[13px]" />
                              {preset.label}
                            </button>
                          );
                        })}
                      </div>

                      <div className="relative">
                        <Pencil
                          aria-hidden="true"
                          className="pointer-events-none absolute start-[12px] top-1/2 h-[14px] w-[14px] -translate-y-1/2 text-[var(--text-muted)]"
                        />
                        <input
                          ref={reasonRef}
                          id="visit-reason"
                          type="text"
                          aria-invalid={Boolean(fieldErrors.reason)}
                          aria-describedby={fieldErrors.reason ? "err-reason" : undefined}
                          value={reason}
                          onChange={(e) => {
                            setReason(e.target.value);
                            clearFieldError("reason");
                          }}
                          placeholder="Or type briefly (e.g. headache, cough)"
                          className={`${inputClass(Boolean(fieldErrors.reason))} ps-[34px]`}
                        />
                      </div>
                      <FieldError id="err-reason" message={fieldErrors.reason} />
                    </div>

                    {/* Optional Urgent / Priority Request */}
                    <div className="flex flex-col gap-[8px] rounded-[14px] border border-[#DCEAF7] bg-[#F8FBFE] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-[6px] text-[12px] font-bold text-[var(--text-primary)] min-w-0 truncate">
                          <AlertTriangle
                            aria-hidden="true"
                            className="h-[14px] w-[14px] text-[#D97706] shrink-0"
                          />
                          <span className="truncate">Visit Priority</span>
                        </span>

                        <div className="relative inline-flex rounded-[12px] border border-[#DCEAF7] bg-white p-1 gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setRequestedPriority("normal");
                              setUrgencyNote("");
                            }}
                            className={`relative min-h-[34px] rounded-[9px] px-3.5 text-[12px] font-bold transition-colors cursor-pointer ${
                              requestedPriority === "normal"
                                ? "text-[#0E74E8]"
                                : "text-[#5B7493] hover:text-[var(--text-primary)]"
                            }`}
                          >
                            {requestedPriority === "normal" && (
                              <motion.span
                                layoutId="patient-priority-toggle-pill"
                                transition={
                                  prefersReduced
                                    ? { duration: 0 }
                                    : { type: "spring", stiffness: 440, damping: 36, mass: 0.75 }
                                }
                                className="absolute inset-0 rounded-[9px] bg-[#EEF6FF]"
                              />
                            )}
                            <span className="relative z-10">Normal</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDraftPriority(
                                requestedPriority === "emergency" ? "emergency" : "priority"
                              );
                              setDraftUrgencyNote(urgencyNote);
                              setDraftAgeError(null);
                              setPrioritySheetOpen(true);
                              clearFieldError("reason");
                            }}
                            className={`relative min-h-[34px] rounded-[9px] px-3.5 text-[12px] font-bold transition-colors cursor-pointer ${
                              requestedPriority !== "normal"
                                ? requestedPriority === "emergency"
                                  ? "text-[#9F1239]"
                                  : "text-[#0D5B4E]"
                                : "text-[#5B7493] hover:text-[var(--text-primary)]"
                            }`}
                          >
                            {requestedPriority !== "normal" && (
                              <motion.span
                                layoutId="patient-priority-toggle-pill"
                                transition={
                                  prefersReduced
                                    ? { duration: 0 }
                                    : { type: "spring", stiffness: 440, damping: 36, mass: 0.75 }
                                }
                                className={`absolute inset-0 rounded-[9px] ${
                                  requestedPriority === "emergency"
                                    ? "bg-[#FFE4E6]"
                                    : "bg-[#E7F8F3]"
                                }`}
                              />
                            )}
                            <span className="relative z-10">Urgent Priority</span>
                          </button>
                        </div>
                      </div>

                      {requestedPriority !== "normal" && (
                        <div className="flex items-center justify-between gap-2 pt-1.5 text-[11.5px]">
                          <span
                            className={`inline-flex items-center gap-1.5 font-semibold truncate ${
                              requestedPriority === "emergency"
                                ? "text-[#9F1239]"
                                : "text-[#0D5B4E]"
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                                requestedPriority === "emergency"
                                  ? "bg-[#E11D48]"
                                  : "bg-[#13A47B]"
                              }`}
                            />
                            <span className="truncate">
                              {urgencyNote.trim() ||
                                (requestedPriority === "emergency"
                                  ? "Emergency case"
                                  : "Priority consultation")}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setDraftPriority(
                                requestedPriority === "emergency" ? "emergency" : "priority"
                              );
                              setDraftUrgencyNote(urgencyNote);
                              setDraftAgeError(null);
                              setPrioritySheetOpen(true);
                            }}
                            className="shrink-0 font-bold text-[var(--text-brand)] hover:underline cursor-pointer"
                          >
                            Edit
                          </button>
                        </div>
                      )}
                    </div>

                    {formError && (
                      <p
                        role="alert"
                        className="rounded-[10px] border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-3 py-2 text-[12px] font-semibold text-[var(--status-error)]"
                      >
                        {formError}
                      </p>
                    )}
                      </motion.div>
                    </AnimatePresence>
                  </div>
                </div>

                {/* Bottom Continue & Reception Help Pill */}
                <div className="shrink-0 flex flex-col items-center gap-[10px]">
                  <motion.button
                    type="submit"
                    disabled={submitting}
                    whileTap={tapSpring}
                    className="medicueq-cta-primary flex min-h-[50px] w-full items-center justify-center gap-2 px-[16px] text-[15px] font-bold disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] focus-visible:ring-offset-2 whitespace-nowrap"
                  >
                    {submitting ? "Generating Token..." : "Continue"}
                    {!submitting && <ArrowRight aria-hidden="true" className="h-[17px] w-[17px]" />}
                  </motion.button>

                  <button
                    type="button"
                    onClick={() => setShowClinicSheet(true)}
                    className="inline-flex min-h-[36px] items-center gap-[5px] rounded-lg px-2 text-[12px] font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-brand)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] whitespace-nowrap"
                  >
                    <Info aria-hidden="true" className="h-[13.5px] w-[13.5px] text-[var(--text-brand)]" />
                    Need help? Contact reception desk.
                  </button>
                </div>
              </form>
            </motion.div>
          )}

          {/* STEP 04 · Token Confirmed */}
          {step === "confirmed" && (
            <motion.div
              key="confirmed"
              initial={{ opacity: 0, x: direction * slideDistance }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * -slideDistance }}
              transition={viewTransition}
              style={{
                backgroundImage: "url('/images/mint-healthcare-bg.webp')",
                backgroundSize: "cover",
                backgroundPosition: "center",
              }}
              className="flex h-full min-h-0 flex-1 flex-col overflow-hidden px-[20px] pb-[14px] pt-[14px]"
            >
              <div className="no-scrollbar flex min-h-0 flex-1 flex-col items-center gap-[14px] overflow-y-auto pb-1">
                <StepProgressHeader
                  step={4}
                  total={5}
                  title="Token Confirmed"
                  onBack={() => goBack("landing")}
                />

                {/* Apple Pay–style Checkmark Ring with Single Soft Ripple Pulse */}
                <div className="relative mt-2 flex h-[76px] w-[76px] shrink-0 items-center justify-center">
                  {!prefersReduced && (
                    <motion.span
                      aria-hidden="true"
                      initial={{ scale: 0.85, opacity: 0.65 }}
                      animate={{ scale: 1.55, opacity: 0 }}
                      transition={{ duration: 0.9, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
                      className="pointer-events-none absolute inset-0 rounded-full border-[2px] border-[#159978]/50 bg-[#d3f2e7]/40"
                    />
                  )}
                  <motion.div
                    initial={prefersReduced ? false : { scale: 0.72, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: "spring", bounce: 0, duration: 0.34 }}
                    className="relative flex h-[72px] w-[72px] items-center justify-center rounded-full border-[2.5px] border-[#a8e8d1] bg-gradient-to-b from-[#ebfbf5] to-[#c4f0e0] text-[#0f9d58] shadow-[0_6px_18px_rgba(15,157,88,0.18)]"
                  >
                    <svg
                      width="34"
                      height="34"
                      viewBox="0 0 24 24"
                      fill="none"
                      aria-hidden="true"
                    >
                      <motion.path
                        d="M5 12.5L9.5 17L19 7.5"
                        stroke="currentColor"
                        strokeWidth="3.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        initial={prefersReduced ? false : { pathLength: 0, opacity: 0 }}
                        animate={{ pathLength: 1, opacity: 1 }}
                        transition={{ duration: 0.36, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
                      />
                    </svg>
                  </motion.div>
                </div>

                <motion.h2
                  initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.26, delay: 0.08, ease: "easeOut" }}
                  className="text-balance text-center text-[22px] font-extrabold tracking-tight text-[var(--text-primary)]"
                >
                  Your Token Is Confirmed
                </motion.h2>

                {/* Token Number Card with Freshly-Issued Sheen & Copy Morph */}
                <motion.button
                  type="button"
                  initial={prefersReduced ? false : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ type: "spring", bounce: 0, duration: 0.32, delay: 0.14 }}
                  whileTap={tapSpring}
                  onClick={async () => {
                    await navigator.clipboard?.writeText(issuedTokenNumber).catch(() => {});
                    setCopiedToken(true);
                    showToast(`Copied token ${issuedTokenNumber}.`);
                    setTimeout(() => setCopiedToken(false), 2000);
                  }}
                  aria-label={`Copy token number ${issuedTokenNumber}`}
                  className="medicueq-card relative flex w-full flex-col items-center gap-[12px] overflow-hidden px-[16px] py-[22px] text-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)]"
                >
                  {!prefersReduced && (
                    <motion.span
                      aria-hidden="true"
                      initial={{ x: "-120%" }}
                      animate={{ x: "240%" }}
                      transition={{ duration: 0.9, delay: 0.3, ease: "easeInOut" }}
                      className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/70 to-transparent"
                    />
                  )}
                  <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--text-secondary)]">
                    <span>Token Number</span>
                    {copiedToken ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#d7f3ea] px-2 py-0.5 text-[11px] font-bold text-[#177a69]">
                        <Check aria-hidden="true" className="h-[11px] w-[11px]" strokeWidth={3} />
                        Copied
                      </span>
                    ) : (
                      <Copy aria-hidden="true" className="h-[14px] w-[14px] text-[var(--text-muted)]" />
                    )}
                  </span>
                  <p className="py-1 text-[46px] font-extrabold leading-[1.05] tracking-tight text-[var(--text-brand)] tabular-nums">
                    {issuedTokenNumber}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-x-[12px] gap-y-1.5 pt-0.5 text-[12.5px] font-semibold text-[var(--text-primary)]">
                    <span className="inline-flex items-center gap-[5px]">
                      <User aria-hidden="true" className="h-[15px] w-[15px] text-[var(--text-brand)]" />
                      {selectedDoctor.name}
                    </span>
                    <span aria-hidden="true" className="h-[14px] w-px bg-[var(--border-subtle)]" />
                    <span className="inline-flex items-center gap-[5px]">
                      <Armchair aria-hidden="true" className="h-[15px] w-[15px] text-[var(--text-brand)]" />
                      {selectedDoctor.cabin}
                    </span>
                    <span aria-hidden="true" className="h-[14px] w-px bg-[var(--border-subtle)]" />
                    <span className="inline-flex items-center gap-[5px]">
                      <Stethoscope aria-hidden="true" className="h-[15px] w-[15px] text-[var(--text-brand)]" />
                      {selectedDoctor.departmentName}
                    </span>
                  </div>
                </motion.button>

                {/* Arrival Callout Banner */}
                <motion.div
                  initial={prefersReduced ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.26, delay: 0.22, ease: "easeOut" }}
                  className="flex w-full items-center gap-[12px] rounded-[14px] bg-[#e6f6f4] px-[14px] py-[12px] border border-[#cdece7]"
                >
                  <Clock
                    aria-hidden="true"
                    className="h-[22px] w-[22px] shrink-0 text-[var(--text-brand)] animate-live-dot"
                  />
                  <p className="text-[12.5px] font-medium leading-snug text-[var(--text-primary)]">
                    Arrive near{" "}
                    <span className="font-bold text-[var(--text-brand)]">
                      {selectedDoctor.cabin}
                    </span>{" "}
                    about{" "}
                    <span className="font-bold text-[var(--text-brand)]">
                      10 mins
                    </span>{" "}
                    before your call.
                  </p>
                </motion.div>

                <button
                  type="button"
                  onClick={handleSaveSlipPng}
                  className="no-print inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 text-[13px] font-bold text-[var(--text-brand)] hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)]"
                >
                  <Download aria-hidden="true" className="h-[15px] w-[15px]" />
                  <span>Save slip (PNG)</span>
                </button>

                {!isLiveBackend && (
                  <div className="flex w-full items-center gap-3 px-2">
                    <span className="h-px flex-1 bg-[var(--border-subtle)]" />
                    <p className="text-center text-[11px] font-medium text-[var(--text-muted)]">
                      Preview mode — connect PostgreSQL in{" "}
                      <code className="font-semibold">.env</code> to save live tokens.
                    </p>
                    <span className="h-px flex-1 bg-[var(--border-subtle)]" />
                  </div>
                )}
              </div>

              {/* Bottom Thumb-Zone Actions */}
              <div className="mt-4 flex flex-col gap-[10px]">
                <motion.button
                  type="button"
                  whileTap={tapSpring}
                  onClick={() => goToStep("live")}
                  className="medicueq-cta-primary relative flex min-h-[50px] w-full items-center justify-center gap-2 px-[16px] text-[15px] font-bold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] focus-visible:ring-offset-2 whitespace-nowrap"
                >
                  <BarChart2 aria-hidden="true" className="h-[17px] w-[17px]" />
                  <span>Track Live Queue</span>
                  <ChevronRight aria-hidden="true" className="absolute right-[16px] h-[17px] w-[17px]" />
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={tapSpring}
                  onClick={handleShareToken}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[14px] border-[1.5px] border-[var(--bg-primary)] bg-[var(--bg-surface)] px-[14px] text-[14px] font-bold text-[var(--text-brand)] transition-colors hover:bg-[var(--bg-selected-card)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] whitespace-nowrap"
                >
                  {sharedDone ? (
                    <>
                      <Check aria-hidden="true" className="h-[17px] w-[17px] text-[var(--status-success)]" strokeWidth={2.6} />
                      <span>Link Copied</span>
                    </>
                  ) : (
                    <>
                      <Users aria-hidden="true" className="h-[17px] w-[17px]" />
                      <span>Share Token with Family</span>
                    </>
                  )}
                </motion.button>
              </div>
            </motion.div>
          )}

          {/* STEP 05A / 05B / 05C · Live Queue */}
          {step === "live" && (
            <motion.div
              key={`live-${derivedLiveStage}`}
              initial={{ opacity: 0, x: direction * slideDistance }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * -slideDistance }}
              transition={viewTransition}
              className="flex min-h-full flex-1 flex-col"
            >
              <LiveQueueView
                tokenNumber={issuedTokenNumber}
                doctorName={liveTokenMatch?.doctorName || selectedDoctor.name}
                cabin={liveTokenMatch?.cabin || selectedDoctor.cabin}
                departmentName={
                  liveTokenMatch?.departmentName || selectedDoctor.departmentName
                }
                patientsAhead={
                  isLiveBackend
                    ? liveWaitingMatch?.patientsAhead ?? 0
                    : derivedLiveStage === "next"
                    ? 1
                    : derivedLiveStage === "turn"
                    ? 0
                    : 6
                }
                nowServing={
                  isLiveBackend
                    ? snapshot?.activeCalls.find(
                        (c) =>
                          (liveTokenMatch?.doctorId && c.doctorId === liveTokenMatch.doctorId) ||
                          c.doctorId === selectedDoctor.id
                      )?.tokenNumber || "—"
                    : derivedLiveStage === "next"
                    ? "D-024"
                    : "D-018"
                }
                etaMinutes={
                  isLiveBackend
                    ? liveWaitingMatch?.estimatedWaitMin ?? selectedDoctor.etaMin
                    : derivedLiveStage === "next"
                    ? 4
                    : 23
                }
                stage={derivedLiveStage}
                completedAtLabel={
                  liveTokenMatch?.completedAt
                    ? new Date(liveTokenMatch.completedAt).toLocaleTimeString([], {
                        hour: "numeric",
                        minute: "2-digit",
                      })
                    : undefined
                }
                onBack={() => goBack("confirmed")}
                onDone={() => {
                  try {
                    window.localStorage.removeItem(ACTIVE_TOKEN_KEY);
                  } catch {
                    // Ignore storage error
                  }
                  setSavedToken(null);
                  setPreviewStage("waiting");
                  goToStep("landing");
                }}
                onBookAnother={() => {
                  try {
                    window.localStorage.removeItem(ACTIVE_TOKEN_KEY);
                  } catch {
                    // Ignore storage error
                  }
                  setSavedToken(null);
                  setPreviewStage("waiting");
                  setReason("");
                  setRequestedPriority("normal");
                  setUrgencyNote("");
                  goToStep("doctor");
                }}
                onShare={handleShareToken}
                onStagePreview={(nextStage) => setPreviewStage(nextStage)}
                connected={connected || !isLiveBackend}
                showPreviewSwitcher={!isLiveBackend}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Shared Spring Toast */}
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

      {/* Urgent / Priority Request Modal (never closes on outside tap) */}
      <AnimatePresence>
        {prioritySheetOpen && (() => {
          const isSeniorSelected =
            draftUrgencyNote.toLowerCase().includes("senior citizen") ||
            draftUrgencyNote.toLowerCase().includes("60+");
          const parsedAge = Number(patientAge);
          const ageNeedsConfirm =
            isSeniorSelected && (!patientAge.trim() || Number.isNaN(parsedAge) || parsedAge < 60);

          return (
            <motion.div
              initial={prefersReduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 z-50 bg-[#0B1F3A]/40 backdrop-blur-sm flex items-center justify-center p-4"
            >
              <motion.div
                role="dialog"
                aria-modal="true"
                aria-labelledby="priority-modal-title"
                initial={prefersReduced ? false : { opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 8 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="w-full max-w-[400px] rounded-[24px] bg-white border border-[#DCEAF7] shadow-[0_24px_64px_rgba(11,31,58,0.22)] p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3
                      id="priority-modal-title"
                      className="text-[17px] font-extrabold text-[var(--text-primary)] tracking-tight"
                    >
                      Request Urgent Priority
                    </h3>
                    <p className="text-[12px] text-[#5B7493] mt-0.5">
                      Sent to reception for quick verification before advancing your token.
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Close priority request"
                    onClick={() => setPrioritySheetOpen(false)}
                    className="w-8 h-8 rounded-full bg-[#F3F8FE] hover:bg-[#E5F0FB] text-[#355273] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: "Accident / Trauma", level: "emergency" as const },
                    { label: "Severe Pain / Bleeding", level: "emergency" as const },
                    { label: "Chest / Breathing Issue", level: "emergency" as const },
                    { label: "Senior Citizen (60+)", level: "priority" as const },
                    { label: "Pregnant / Mobility Need", level: "priority" as const },
                  ].map((preset) => {
                    const selected =
                      draftUrgencyNote.trim().toLowerCase() === preset.label.toLowerCase();
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setDraftPriority(preset.level);
                          setDraftUrgencyNote(preset.label);
                          setDraftAgeError(null);
                        }}
                        className={`rounded-full border px-3 py-1.5 text-[11.5px] font-semibold transition-colors cursor-pointer ${
                          selected
                            ? preset.level === "emergency"
                              ? "border-[#FDA4AF] bg-[#FFF1F2] text-[#BE123C]"
                              : "border-[#7AD5BC] bg-[#E7F8F3] text-[#0D5B4E]"
                            : "border-[#DCEAF7] bg-[#F8FBFE] text-[#355273] hover:bg-[#F0F7FF]"
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDraftPriority("priority")}
                    className={`min-h-[38px] rounded-xl border px-3 text-[12px] font-bold transition-colors cursor-pointer ${
                      draftPriority === "priority"
                        ? "border-[#13A47B] bg-[#E7F8F3] text-[#0D5B4E]"
                        : "border-[#DCEAF7] bg-[#F8FBFE] text-[#5B7493]"
                    }`}
                  >
                    Priority Case
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraftPriority("emergency")}
                    className={`min-h-[38px] rounded-xl border px-3 text-[12px] font-bold transition-colors cursor-pointer ${
                      draftPriority === "emergency"
                        ? "border-[#E11D48] bg-[#FFF1F2] text-[#BE123C]"
                        : "border-[#DCEAF7] bg-[#F8FBFE] text-[#5B7493]"
                    }`}
                  >
                    Emergency
                  </button>
                </div>

                {/* Smooth interruptible CSS Grid accordion for Senior 60+ age confirmation */}
                <div
                  className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                    isSeniorSelected
                      ? "grid-rows-[1fr] opacity-100"
                      : "grid-rows-[0fr] opacity-0 pointer-events-none"
                  }`}
                >
                  <div className="overflow-hidden">
                    <label className="block rounded-xl border border-[#BCE9DC] bg-[#F2FBF8] px-3 py-2.5 space-y-1.5">
                      <span className="block text-[11.5px] font-bold text-[#0D5B4E]">
                        Confirm Patient Age (60+ required)
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={120}
                        inputMode="numeric"
                        value={patientAge}
                        onChange={(e) => {
                          setPatientAge(e.target.value);
                          setDraftAgeError(null);
                        }}
                        placeholder="Enter age (e.g. 65)"
                        className="w-full min-h-[38px] rounded-lg border border-[#BCE9DC] bg-white px-3 text-[13px] font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#13A47B]/30"
                      />
                      {draftAgeError && (
                        <p className="text-[11px] font-semibold text-[#BE123C]">
                          {draftAgeError}
                        </p>
                      )}
                    </label>
                  </div>
                </div>

                <label className="block">
                  <span className="block text-[11.5px] font-semibold text-[#355273] mb-1">
                    Additional Details (optional)
                  </span>
                  <input
                    type="text"
                    value={draftUrgencyNote}
                    onChange={(e) => {
                      setDraftUrgencyNote(e.target.value);
                      setDraftAgeError(null);
                    }}
                    maxLength={160}
                    placeholder="Briefly describe the urgent need"
                    className={inputClass(false)}
                  />
                </label>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setPrioritySheetOpen(false)}
                    className="min-h-[40px] rounded-xl border border-[#DCEAF7] px-4 text-[13px] font-semibold text-[#476485] hover:bg-[#F5FAFF] cursor-pointer transition-colors"
                  >
                    Cancel
                  </button>
                  <motion.button
                    type="button"
                    whileTap={prefersReduced ? undefined : { scale: 0.97 }}
                    onClick={() => {
                      if (ageNeedsConfirm) {
                        setDraftAgeError("Senior Citizen priority requires age 60 or above.");
                        return;
                      }
                      setRequestedPriority(draftPriority);
                      setUrgencyNote(draftUrgencyNote);
                      setPrioritySheetOpen(false);
                    }}
                    className={`min-h-[40px] rounded-xl px-5 text-[13px] font-bold text-white cursor-pointer transition-colors ${
                      draftPriority === "emergency"
                        ? "bg-[#E11D48] hover:bg-[#BE123C]"
                        : "bg-[#13A47B] hover:bg-[#0F8A6B]"
                    }`}
                  >
                    Apply Request
                  </motion.button>
                </div>
              </motion.div>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      <ClinicDetailsSheet
        open={showClinicSheet}
        onClose={() => setShowClinicSheet(false)}
        clinicStatus={bookingStatus}
      />
    </div>
  );
}
