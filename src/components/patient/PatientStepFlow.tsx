"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowUpDown,
  Check,
  Clock,
  Copy,
  MapPin,
  Plus,
  Printer,
  Search,
  UserCheck,
  UserPlus,
  X,
} from "lucide-react";
import { useQueueStream } from "@/hooks/useQueueStream";
import { LiveQueueView } from "./LiveQueueView";
import type { LiveQueueStage } from "./JourneyStepper";
import { StepProgressHeader } from "./StepProgressHeader";

interface DoctorOption {
  id: string;
  name: string;
  specialty: string;
  departmentId: string;
  departmentName: string;
  departmentTag: string;
  experience: string;
  cabin: string;
  waitRange: string;
  etaMin: number;
  patientsAhead: number;
  isAvailable: boolean;
}

const DEMO_DOCTORS: DoctorOption[] = [
  {
    id: "doc-kumar",
    name: "Dr. Kumar",
    specialty: "General Physician",
    departmentId: "dept-gen",
    departmentName: "General OPD",
    departmentTag: "General",
    experience: "8 years experience",
    cabin: "Cabin 2",
    waitRange: "25–35 min",
    etaMin: 25,
    patientsAhead: 5,
    isAvailable: true,
  },
  {
    id: "doc-priya",
    name: "Dr. Priya Nair",
    specialty: "Dental Surgeon",
    departmentId: "dept-den",
    departmentName: "Dental OPD",
    departmentTag: "Dental",
    experience: "6 years experience",
    cabin: "Cabin 4",
    waitRange: "10–15 min",
    etaMin: 12,
    patientsAhead: 2,
    isAvailable: true,
  },
  {
    id: "doc-arjun",
    name: "Dr. Arjun Rao",
    specialty: "Orthopedics",
    departmentId: "dept-ort",
    departmentName: "Ortho OPD",
    departmentTag: "Ortho",
    experience: "10 years experience",
    cabin: "Cabin 7",
    waitRange: "18–22 min",
    etaMin: 20,
    patientsAhead: 4,
    isAvailable: true,
  },
];

// Hue-cohesive clinical avatar tints deterministically assigned by name
const AVATAR_TONES = [
  { bg: "#dbeafe", fg: "#1e4b85" },
  { bg: "#d5f0ea", fg: "#175e56" },
  { bg: "#e2eaf6", fg: "#17365d" },
  { bg: "#ddeef5", fg: "#1f566e" },
];

function getDoctorInitials(name: string): string {
  const parts = name
    .replace(/^dr\.?\s*/i, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "DR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getAvatarTone(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  if (digits.length === 12 && digits.startsWith("91")) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  return raw.trim();
}

function DoctorAvatar({
  name,
  isAvailable,
  selected,
}: {
  name: string;
  isAvailable: boolean;
  selected: boolean;
}) {
  const tone = getAvatarTone(name);
  const ringColor = selected ? "var(--bg-selected-card)" : "var(--bg-surface)";
  return (
    <div
      className="relative flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full text-[15px] font-bold tracking-tight select-none"
      style={{ backgroundColor: tone.bg, color: tone.fg }}
      aria-hidden="true"
    >
      {getDoctorInitials(name)}
      <span
        className="absolute bottom-0 right-0 h-[10px] w-[10px] rounded-full"
        style={{
          backgroundColor: isAvailable ? "var(--status-success)" : "var(--text-muted)",
          boxShadow: `0 0 0 2px ${ringColor}`,
        }}
      />
    </div>
  );
}

type FlowStep = "landing" | "doctor" | "register" | "confirmed" | "live";

const STEP_ORDER: Record<FlowStep, number> = {
  landing: 0,
  doctor: 1,
  register: 2,
  confirmed: 3,
  live: 4,
};

const ACTIVE_TOKEN_KEY = "medcueq_active_token";
const REASON_PRESETS = ["Fever", "Follow-up", "Pain", "Check-up"];

function tagFromDepartment(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes("general")) return "General";
  if (lower.includes("dental")) return "Dental";
  if (lower.includes("ortho")) return "Ortho";
  if (lower.includes("cardio")) return "Cardio";
  if (lower.includes("pediat")) return "Pediatrics";
  return name.split(" ")[0] || "OPD";
}

function FieldError({ message, id }: { message?: string; id: string }) {
  if (!message) return null;
  return (
    <p
      id={id}
      role="alert"
      className="text-[11px] font-semibold text-[var(--status-error)]"
    >
      {message}
    </p>
  );
}

export function PatientStepFlow() {
  const prefersReduced = useReducedMotion();
  const { snapshot, loading } = useQueueStream();
  const isLiveBackend = Boolean(snapshot && snapshot.doctors.length > 0);

  const [step, setStep] = useState<FlowStep>("landing");
  const [direction, setDirection] = useState<1 | -1>(1);
  const [showClinicSheet, setShowClinicSheet] = useState(false);

  // Saved active token for quick resume on Step 01
  const [savedToken, setSavedToken] = useState<string | null>(null);

  // Step 02 · Select Doctor
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedChip, setSelectedChip] = useState("All");
  const [sortByShortest, setSortByShortest] = useState(true);
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>("");

  // Step 03 · Registration (New / Existing toggle)
  const [patientType, setPatientType] = useState<"new" | "existing">("new");
  const [patientName, setPatientName] = useState("");
  const [patientPhone, setPatientPhone] = useState("");
  const [patientAge, setPatientAge] = useState("");
  const [patientGender, setPatientGender] = useState("");
  const [opNumber, setOpNumber] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Field refs for auto-focusing the first invalid input
  const nameRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const ageRef = useRef<HTMLInputElement>(null);
  const opRef = useRef<HTMLInputElement>(null);
  const reasonRef = useRef<HTMLInputElement>(null);

  // Step 04 & 05 · Confirmed & Live Queue
  const [issuedTokenNumber, setIssuedTokenNumber] = useState("D-025");
  const [previewStage, setPreviewStage] = useState<LiveQueueStage>("waiting");
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2600);
  };

  const goToStep = (next: FlowStep) => {
    setDirection(STEP_ORDER[next] >= STEP_ORDER[step] ? 1 : -1);
    setStep(next);
  };

  // Restore saved token from localStorage for calm resume on Landing
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(ACTIVE_TOKEN_KEY);
      if (stored) setSavedToken(stored);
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
    if (!isLiveBackend || !snapshot) return DEMO_DOCTORS;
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
        experience: `${d.status === "active" ? "Available now" : "On break"}`,
        cabin: d.cabin,
        waitRange: `${Math.max(5, eta - 3)}–${eta + 5} min`,
        etaMin: eta,
        patientsAhead: ahead,
        isAvailable: d.status === "active",
      };
    });
  }, [isLiveBackend, snapshot]);

  const filterChips = useMemo(() => {
    const tags = Array.from(new Set(doctorOptions.map((d) => d.departmentTag)));
    return ["All", ...tags.slice(0, 3)];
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
    if (sortByShortest) {
      return [...list].sort((a, b) => a.etaMin - b.etaMin);
    }
    return list;
  }, [doctorOptions, searchQuery, selectedChip, sortByShortest]);

  const fastestDoctorId = useMemo(() => {
    if (doctorOptions.length === 0) return "";
    return [...doctorOptions].sort((a, b) => a.etaMin - b.etaMin)[0].id;
  }, [doctorOptions]);

  const selectedDoctor =
    doctorOptions.find((d) => d.id === selectedDoctorId) ??
    doctorOptions[0] ??
    DEMO_DOCTORS[0];

  const liveNowServing = isLiveBackend
    ? snapshot?.activeCalls[0]?.tokenNumber || "—"
    : "D-018";
  const liveWaitingCount = isLiveBackend ? snapshot?.stats.waiting ?? 0 : 12;
  const liveEstRange = isLiveBackend
    ? `${Math.max(5, (snapshot?.stats.avgWaitMin ?? 20) - 5)} - ${(snapshot?.stats.avgWaitMin ?? 20) + 10} min`
    : "25 - 35 min";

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
      if (!patientAge.trim()) {
        flag("patientAge", "Enter the patient's age.");
      }
      if (!patientPhone.trim()) {
        flag("patientPhone", "Enter a phone number for queue updates.");
      } else if (phoneDigits.length < 10) {
        flag("patientPhone", "Enter a valid 10-digit phone number.");
      }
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
        const res = await fetch("/api/tokens", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            departmentId: selectedDoctor.departmentId,
            doctorId: selectedDoctor.id,
            patientName: patientName.trim(),
            patientPhone: normalizePhone(patientPhone),
            patientType,
            patientAge: patientAge ? Number(patientAge) : null,
            patientGender: patientGender.trim() || undefined,
            opNumber: opNumber.trim().toUpperCase() || undefined,
            reason: reason.trim(),
            priority: "normal",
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
      try {
        window.localStorage.setItem(ACTIVE_TOKEN_KEY, tokenNum);
      } catch {
        // Ignore storage error
      }
      goToStep("confirmed");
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

  const handleShareToken = async () => {
    const shareUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}/track/${encodeURIComponent(issuedTokenNumber)}`
        : "";
    if (typeof navigator !== "undefined" && navigator.share && shareUrl) {
      try {
        await navigator.share({
          title: `Medcueq Token ${issuedTokenNumber}`,
          text: `${selectedDoctor.name} · ${selectedDoctor.cabin} · ${selectedDoctor.departmentName}`,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    if (typeof navigator !== "undefined" && shareUrl) {
      await navigator.clipboard?.writeText(shareUrl).catch(() => {});
    }
    showToast("Tracking link copied for family.");
  };

  return (
    <div className="medicueq-backdrop min-h-dvh overflow-x-hidden">
      <div className="medicueq-shell flex flex-col">
        <AnimatePresence mode="wait" initial={false}>
          {/* STEP 01 · Clinic Landing */}
          {step === "landing" && (
            <motion.div
              key="landing"
              initial={{ opacity: 0, x: direction * slideDistance }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * -slideDistance }}
              transition={viewTransition}
              className="flex min-h-full flex-1 flex-col justify-between px-[24px] pb-[24px] pt-[20px]"
            >
              <div className="flex flex-col items-center gap-[16px]">
                <StepProgressHeader step={1} total={5} showBrand />

                <div className="mt-2 flex h-[72px] w-[72px] items-center justify-center rounded-full bg-[var(--bg-primary)] text-[var(--text-on-primary)] shadow-[var(--shadow-primary-btn)]">
                  <Plus aria-hidden="true" className="h-[32px] w-[32px]" strokeWidth={2.8} />
                </div>

                <div className="flex flex-col items-center gap-[6px] text-center">
                  <h1 className="text-balance text-[24px] font-bold leading-tight text-[var(--text-primary)]">
                    Apollo City OPD
                  </h1>
                  <p className="text-[13px] font-medium text-[var(--text-secondary)]">
                    Greams Road, Chennai
                  </p>
                  <span className="mt-0.5 inline-flex items-center gap-[6px] rounded-full bg-[var(--bg-selected-card)] px-[12px] py-[6px] text-[12px] font-semibold text-[var(--text-brand)] whitespace-nowrap">
                    <span
                      aria-hidden="true"
                      className="h-[6px] w-[6px] rounded-full bg-[var(--bg-primary)] animate-live-dot"
                    />
                    Open Now
                  </span>
                </div>

                {/* Layout-matched queue card / skeleton */}
                <div className="medicueq-card mt-1 flex w-full flex-col gap-[12px] p-[18px]">
                  <h2 className="text-center text-[15px] font-bold text-[var(--text-primary)]">
                    Today&apos;s Queue
                  </h2>

                  {loading && !snapshot ? (
                    <div className="space-y-[12px] animate-pulse" aria-hidden="true">
                      <div className="grid grid-cols-2 gap-[12px]">
                        <div className="h-[77px] rounded-[12px] bg-[var(--bg-muted)]" />
                        <div className="h-[77px] rounded-[12px] bg-[var(--bg-muted)]" />
                      </div>
                      <div className="h-[75px] rounded-[12px] bg-[var(--bg-selected-card)]" />
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 gap-[12px]">
                        <div className="flex flex-col items-center gap-[4px] rounded-[12px] bg-[var(--bg-muted)] px-[12px] py-[14px]">
                          <span className="text-[12px] font-medium text-[var(--text-secondary)]">
                            Now Serving
                          </span>
                          <span className="text-[24px] font-bold text-[var(--text-primary)] tabular-nums">
                            {liveNowServing}
                          </span>
                        </div>
                        <div className="flex flex-col items-center gap-[4px] rounded-[12px] bg-[var(--bg-muted)] px-[12px] py-[14px]">
                          <span className="text-[12px] font-medium text-[var(--text-secondary)]">
                            Waiting
                          </span>
                          <span className="text-[24px] font-bold text-[var(--text-primary)] tabular-nums">
                            {liveWaitingCount}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col items-center gap-[4px] rounded-[12px] bg-[var(--bg-selected-card)] p-[14px]">
                        <span className="text-[12px] font-semibold text-[var(--text-brand)]">
                          Est. Wait Time
                        </span>
                        <span className="text-[22px] font-bold text-[var(--text-primary)] tabular-nums">
                          {liveEstRange}
                        </span>
                      </div>
                    </>
                  )}
                </div>

                {savedToken ? (
                  <button
                    type="button"
                    onClick={() => {
                      setIssuedTokenNumber(savedToken);
                      goToStep("live");
                    }}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--bg-selected-card)] px-4 text-[12px] font-semibold text-[var(--text-brand)] hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] tabular-nums"
                  >
                    <span
                      aria-hidden="true"
                      className="h-[6px] w-[6px] rounded-full bg-[var(--bg-primary)] animate-live-dot"
                    />
                    Resume your token {savedToken}
                  </button>
                ) : (
                  <Link
                    href="/track"
                    className="inline-flex min-h-[44px] items-center rounded-lg px-2 text-[12px] font-semibold text-[var(--text-brand)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)]"
                  >
                    Already have a token? Track live queue
                  </Link>
                )}
              </div>

              <div className="mt-6 flex flex-col gap-[10px]">
                <motion.button
                  type="button"
                  whileTap={tapSpring}
                  onClick={() => goToStep("doctor")}
                  className="medicueq-cta-primary flex min-h-[48px] w-full items-center justify-center px-[16px] text-[15px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] focus-visible:ring-offset-2 whitespace-nowrap"
                >
                  Get Your Token
                </motion.button>
                  <button
                    type="button"
                    onClick={() => setShowClinicSheet(true)}
                    className="flex min-h-[46px] w-full items-center justify-center rounded-[12px] border border-[var(--border-alpha)] bg-[var(--bg-surface)] px-[14px] text-[14px] font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-muted)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] whitespace-nowrap"
                  >
                    Clinic Details
                  </button>
                  <p className="pt-1 text-center text-[11px] font-medium text-[var(--text-muted)]">
                    Medical emergency? Please go directly to the reception desk.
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
              className="flex min-h-full flex-1 flex-col justify-between px-[24px] pb-[22px] pt-[20px]"
            >
              <div className="flex flex-col gap-[12px]">
                <StepProgressHeader
                  step={2}
                  total={5}
                  title="Select Doctor"
                  subtitle="Choose your preferred doctor to continue."
                  onBack={() => goToStep("landing")}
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
                    className="min-h-[44px] w-full rounded-[12px] border border-[var(--border-alpha)] bg-[var(--bg-surface)] ps-[40px] pe-[14px] text-[13px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus-visible:border-[var(--bg-primary)] focus-visible:ring-2 focus-visible:ring-[var(--bg-selected-card)]"
                  />
                </div>

                {/* Filter chips with shared layoutId spring pill */}
                <div className="scroller-fade-x flex items-center gap-[8px] overflow-x-auto pb-0.5 pe-4">
                  {filterChips.map((chip) => {
                    const active = selectedChip === chip;
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => setSelectedChip(chip)}
                        className={`relative min-h-[36px] shrink-0 rounded-full px-[16px] text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] ${
                          active
                            ? "text-[var(--text-on-primary)]"
                            : "border border-[var(--border-alpha)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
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
                            className="absolute inset-0 rounded-full bg-[var(--bg-primary)]"
                          />
                        )}
                        <span className="relative z-10">{chip}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Meta row */}
                <div className="flex items-center justify-between pt-0.5 text-[12px]">
                  <span className="font-bold text-[var(--text-primary)] tabular-nums">
                    Available Doctors ({filteredDoctors.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setSortByShortest((v) => !v)}
                    className="inline-flex items-center gap-1 rounded px-1 font-semibold text-[var(--text-brand)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] whitespace-nowrap"
                  >
                    <ArrowUpDown aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>{sortByShortest ? "Shortest Wait" : "Default Order"}</span>
                  </button>
                </div>

                {/* Doctor cards with smooth layout glide */}
                <div className="flex flex-col gap-[12px]">
                  {loading && !snapshot ? (
                    [1, 2, 3].map((i) => (
                      <div
                        key={i}
                        aria-hidden="true"
                        className="h-[148px] rounded-[20px] border border-[var(--border-alpha)] bg-[var(--bg-surface)] animate-pulse"
                      />
                    ))
                  ) : filteredDoctors.length === 0 ? (
                    <div className="medicueq-card p-6 text-center text-[13px] text-[var(--text-secondary)]">
                      No doctors match &ldquo;{searchQuery}&rdquo;. Try clearing your search filter.
                    </div>
                  ) : (
                    filteredDoctors.map((doc) => {
                      const selected = doc.id === selectedDoctor.id;
                      const isFastest =
                        filteredDoctors.length > 1 && doc.id === fastestDoctorId;
                      return (
                        <motion.button
                          key={doc.id}
                          layout={!prefersReduced}
                          transition={viewTransition}
                          type="button"
                          whileTap={tapSpring}
                          onClick={() => setSelectedDoctorId(doc.id)}
                          className={`w-full rounded-[20px] border p-[15px] text-start transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] ${
                            selected
                              ? "border-[var(--bg-primary)] bg-[var(--bg-selected-card)] shadow-[var(--shadow-card)]"
                              : "border-[var(--border-alpha)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)] hover:border-[var(--border-subtle)]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-[10px]">
                              <DoctorAvatar
                                name={doc.name}
                                isAvailable={doc.isAvailable}
                                selected={selected}
                              />
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <p className="text-[15px] font-bold text-[var(--text-primary)]">
                                    {doc.name}
                                  </p>
                                  {isFastest && (
                                    <span className="rounded-full bg-[var(--bg-highlight)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-primary)] whitespace-nowrap">
                                      Fastest
                                    </span>
                                  )}
                                </div>
                                <p className="text-[12px] font-medium text-[var(--text-secondary)]">
                                  {doc.specialty}
                                </p>
                              </div>
                            </div>

                            <span
                              className={`flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border transition-colors ${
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

                          <p className="mt-[10px] text-[12px] font-medium text-[var(--text-muted)]">
                            {doc.experience} · {doc.cabin}
                          </p>

                          <div className="mt-[12px] flex items-center justify-between rounded-[12px] bg-[var(--bg-muted)]/60 px-3 py-2.5">
                            <div>
                              <p className="text-[11px] font-medium text-[var(--text-muted)]">
                                Estimated wait
                              </p>
                              <p className="text-[13px] font-bold text-[var(--text-primary)] tabular-nums">
                                {doc.waitRange}
                              </p>
                            </div>
                            <div className="w-[120px]">
                              <p className="text-[11px] font-medium text-[var(--text-muted)]">
                                Queue
                              </p>
                              <p className="text-[13px] font-bold text-[var(--text-primary)] tabular-nums">
                                {doc.patientsAhead} patients ahead
                              </p>
                            </div>
                          </div>
                        </motion.button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Bottom Continue Card */}
              <div className="medicueq-card mt-5 flex flex-col gap-[10px] p-[15px]">
                <p className="text-[12px] font-semibold text-[var(--text-secondary)]">
                  Selected doctor:{" "}
                  <span className="text-[var(--text-primary)]">
                    {selectedDoctor.name}
                  </span>
                </p>
                <motion.button
                  type="button"
                  whileTap={tapSpring}
                  onClick={() => goToStep("register")}
                  className="medicueq-cta-primary flex min-h-[48px] w-full items-center justify-center px-[16px] text-[15px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] focus-visible:ring-offset-2 whitespace-nowrap"
                >
                  Continue
                </motion.button>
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
              className="flex min-h-full flex-1 flex-col gap-[14px] px-[20px] pb-[24px] pt-[18px]"
            >
              <StepProgressHeader
                step={3}
                total={5}
                title="Patient Registration"
                subtitle="Choose how you want to register."
                onBack={() => goToStep("doctor")}
              />

              {/* Patient Type Toggle with shared layoutId highlight */}
              <div className="grid grid-cols-2 gap-[12px]">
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
                      className={`relative flex min-h-[82px] flex-col items-center justify-center gap-[8px] rounded-[16px] border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] ${
                        active
                          ? "border-[var(--bg-primary)] text-[var(--text-brand)]"
                          : "border-[var(--border-alpha)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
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
                          className="absolute inset-0 rounded-[15px] bg-[var(--bg-selected-card)]"
                        />
                      )}
                      <Icon aria-hidden="true" className="relative z-10 h-[22px] w-[22px]" />
                      <span className="relative z-10 text-[14px] font-bold whitespace-nowrap">
                        {tab.label}
                      </span>
                    </motion.button>
                  );
                })}
              </div>

              {/* Form Card with full inline validation */}
              <form
                noValidate
                onSubmit={handleRegistrationSubmit}
                className="medicueq-card flex flex-col gap-[12px] p-[18px]"
              >
                <div>
                  <h2 className="text-[17px] font-bold text-[var(--text-primary)]">
                    {patientType === "new"
                      ? "New Patient Registration"
                      : "Existing Patient Check-In"}
                  </h2>
                  <p className="mt-[4px] text-[12px] text-[var(--text-secondary)]">
                    {patientType === "new"
                      ? "Enter your details to register with the clinic."
                      : "Enter your OP number and visit details."}
                  </p>
                </div>

                <div className="flex flex-col gap-[5px]">
                  <label
                    htmlFor="patient-name"
                    className="text-[12px] font-semibold text-[var(--text-primary)]"
                  >
                    Patient Name *
                  </label>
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
                    className={inputClass(Boolean(fieldErrors.patientName))}
                  />
                  <FieldError id="err-name" message={fieldErrors.patientName} />
                </div>

                {patientType === "new" ? (
                  <>
                    <div className="flex flex-col gap-[5px]">
                      <label
                        htmlFor="patient-phone"
                        className="text-[12px] font-semibold text-[var(--text-primary)]"
                      >
                        Phone Number (OTP) *
                      </label>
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
                          setPatientPhone(e.target.value);
                          clearFieldError("patientPhone");
                        }}
                        placeholder="+91 98765 43210"
                        className={inputClass(Boolean(fieldErrors.patientPhone))}
                      />
                      <FieldError id="err-phone" message={fieldErrors.patientPhone} />
                    </div>

                    <div className="grid grid-cols-2 gap-[10px]">
                      <div className="flex flex-col gap-[5px]">
                        <label
                          htmlFor="patient-age"
                          className="text-[12px] font-semibold text-[var(--text-primary)]"
                        >
                          Age *
                        </label>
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
                          className={inputClass(Boolean(fieldErrors.patientAge))}
                        />
                        <FieldError id="err-age" message={fieldErrors.patientAge} />
                      </div>
                      <div className="flex flex-col gap-[5px]">
                        <label
                          htmlFor="patient-gender"
                          className="text-[12px] font-semibold text-[var(--text-primary)]"
                        >
                          Gender
                        </label>
                        <select
                          id="patient-gender"
                          value={patientGender}
                          onChange={(e) => setPatientGender(e.target.value)}
                          className={inputClass(false)}
                        >
                          <option value="">Select</option>
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-[10px]">
                      <div className="flex flex-col gap-[5px]">
                        <label
                          htmlFor="op-number"
                          className="text-[12px] font-semibold text-[var(--text-primary)]"
                        >
                          OP Number (optional)
                        </label>
                        <input
                          ref={opRef}
                          id="op-number"
                          type="text"
                          value={opNumber}
                          onChange={(e) => setOpNumber(e.target.value)}
                          placeholder="OP-2026-4418"
                          className={inputClass(false)}
                        />
                      </div>
                      <div className="flex flex-col gap-[5px]">
                        <label
                          htmlFor="existing-age"
                          className="text-[12px] font-semibold text-[var(--text-primary)]"
                        >
                          Age *
                        </label>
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
                          className={inputClass(Boolean(fieldErrors.patientAge))}
                        />
                        <FieldError id="err-age-ex" message={fieldErrors.patientAge} />
                      </div>
                    </div>

                    <div className="flex flex-col gap-[5px]">
                      <label
                        htmlFor="existing-phone"
                        className="text-[12px] font-semibold text-[var(--text-primary)]"
                      >
                        Phone Number *
                      </label>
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
                          setPatientPhone(e.target.value);
                          clearFieldError("patientPhone");
                        }}
                        placeholder="+91 98765 43210"
                        className={inputClass(Boolean(fieldErrors.patientPhone))}
                      />
                      <FieldError id="err-phone-ex" message={fieldErrors.patientPhone} />
                    </div>
                  </>
                )}

                <div className="flex flex-col gap-[8px]">
                  <label
                    htmlFor="visit-reason"
                    className="text-[12px] font-semibold text-[var(--text-primary)]"
                  >
                    Reason for Visit (optional)
                  </label>
                  <div className="flex flex-wrap gap-[8px]">
                    {REASON_PRESETS.map((preset) => {
                      const active = reason.trim().toLowerCase() === preset.toLowerCase();
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setReason(active ? "" : preset)}
                          className={`min-h-[34px] rounded-full border px-3 text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] ${
                            active
                              ? "border-[var(--bg-primary)] bg-[var(--bg-selected-card)] text-[var(--text-brand)]"
                              : "border-[var(--border-alpha)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                          }`}
                        >
                          {preset}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    ref={reasonRef}
                    id="visit-reason"
                    type="text"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Or type briefly (e.g. headache, cough)"
                    className={inputClass(false)}
                  />
                </div>

                {formError && (
                  <p
                    role="alert"
                    className="rounded-[10px] border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-3 py-2 text-[12px] font-semibold text-[var(--status-error)]"
                  >
                    {formError}
                  </p>
                )}

                <motion.button
                  type="submit"
                  disabled={submitting}
                  whileTap={tapSpring}
                  className="medicueq-cta-primary mt-1 flex min-h-[48px] w-full items-center justify-center px-[16px] text-[15px] font-semibold disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] focus-visible:ring-offset-2 whitespace-nowrap"
                >
                  {submitting ? "Generating Token..." : "Continue"}
                </motion.button>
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
              className="flex min-h-full flex-1 flex-col justify-between px-[24px] pb-[24px] pt-[20px]"
            >
              <div className="flex flex-col items-center gap-[16px]">
                <StepProgressHeader
                  step={4}
                  total={5}
                  title="Token Confirmed"
                  onBack={() => goToStep("register")}
                />

                <motion.div
                  initial={prefersReduced ? false : { scale: 0.85, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: "spring", bounce: 0, duration: 0.34 }}
                  className="mt-2 flex h-[64px] w-[64px] items-center justify-center rounded-full bg-[var(--bg-selected-card)] text-[var(--status-success)]"
                >
                  <Check aria-hidden="true" className="h-[28px] w-[28px]" strokeWidth={2.8} />
                </motion.div>

                <h2 className="text-balance text-center text-[22px] font-bold text-[var(--text-primary)]">
                  Your Token is Confirmed!
                </h2>

                <motion.button
                  type="button"
                  whileTap={tapSpring}
                  onClick={async () => {
                    await navigator.clipboard?.writeText(issuedTokenNumber).catch(() => {});
                    showToast(`Copied token ${issuedTokenNumber}.`);
                  }}
                  aria-label={`Copy token number ${issuedTokenNumber}`}
                  className="medicueq-card flex w-full flex-col items-center gap-[12px] p-[24px] text-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)]"
                >
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--text-muted)]">
                    <span>Token Number</span>
                    <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                  </span>
                  <p className="text-[48px] font-bold leading-none text-[var(--text-brand)] tabular-nums">
                    {issuedTokenNumber}
                  </p>
                  <p className="text-[13px] font-semibold text-[var(--text-secondary)]">
                    {selectedDoctor.name} · {selectedDoctor.cabin} ·{" "}
                    {selectedDoctor.departmentName}
                  </p>
                </motion.button>

                <p className="text-center text-[12px] font-medium text-[var(--text-secondary)]">
                  Please arrive near {selectedDoctor.cabin} about 10 minutes before your estimated call.
                </p>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="no-print inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 text-[12px] font-semibold text-[var(--text-brand)] hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)]"
                >
                  <Printer aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>Print or save slip</span>
                </button>

                {!isLiveBackend && (
                  <p className="text-center text-[11px] font-medium text-[var(--text-muted)]">
                    Preview mode — connect PostgreSQL in{" "}
                    <code className="font-semibold">.env</code> to save live tokens.
                  </p>
                )}
              </div>

              <div className="mt-8 flex flex-col gap-[10px]">
                <motion.button
                  type="button"
                  whileTap={tapSpring}
                  onClick={() => goToStep("live")}
                  className="medicueq-cta-primary flex min-h-[48px] w-full items-center justify-center px-[16px] text-[15px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] focus-visible:ring-offset-2 whitespace-nowrap"
                >
                  Track Live Queue
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={tapSpring}
                  onClick={handleShareToken}
                  className="flex min-h-[46px] w-full items-center justify-center rounded-[12px] border border-[var(--border-alpha)] bg-[var(--bg-surface)] px-[14px] text-[14px] font-semibold text-[var(--text-brand)] transition-colors hover:bg-[var(--bg-selected-card)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] whitespace-nowrap"
                >
                  Share Token with Family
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
                    ? liveNowServing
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
                onBack={() => goToStep("confirmed")}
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
                  goToStep("doctor");
                }}
                onShare={handleShareToken}
                onStagePreview={(nextStage) => setPreviewStage(nextStage)}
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

      {/* Interruptible Drag-to-Dismiss Clinic Details Bottom Sheet */}
      <AnimatePresence>
        {showClinicSheet && (
          <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReduced ? 0 : 0.18 }}
              onClick={() => setShowClinicSheet(false)}
              className="absolute inset-0 bg-[var(--overlay-scrim)] backdrop-blur-[2px]"
            />

            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Clinic details"
              initial={prefersReduced ? { opacity: 0 } : { y: "100%" }}
              animate={prefersReduced ? { opacity: 1 } : { y: 0 }}
              exit={
                prefersReduced
                  ? { opacity: 0 }
                  : { y: "100%", transition: { duration: 0.18, ease: "easeIn" } }
              }
              transition={{ type: "spring", bounce: 0, duration: 0.28 }}
              drag={prefersReduced ? false : "y"}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0.05, bottom: 0.45 }}
              onDragEnd={(_, info) => {
                if (info.offset.y > 90 || info.velocity.y > 450) {
                  setShowClinicSheet(false);
                }
              }}
              className="relative z-10 w-full max-w-[390px] rounded-t-[24px] sm:rounded-[24px] bg-[var(--bg-surface)] px-5 pt-3 -mb-12 pb-[calc(1.75rem+3rem)] sm:mb-0 sm:pb-6 shadow-[0_-8px_30px_rgba(23,54,93,0.12)]"
            >
              <div
                aria-hidden="true"
                className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--border-subtle)] sm:hidden"
              />

              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-[18px] font-bold text-[var(--text-primary)]">
                    Apollo City OPD
                  </h3>
                  <p className="text-[12px] text-[var(--text-secondary)]">
                    Outpatient Department · Medcueq
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close clinic details"
                  onClick={() => setShowClinicSheet(false)}
                  className="inline-flex min-h-[44px] min-w-[44px] -me-2 -mt-2 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-muted)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)]"
                >
                  <X aria-hidden="true" className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-3 space-y-3 text-[13px] text-[var(--text-secondary)]">
                <div className="flex items-start gap-2.5">
                  <MapPin
                    aria-hidden="true"
                    className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-brand)]"
                  />
                  <span>21 Greams Lane, Off Greams Road, Chennai, TN 600006</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <Clock
                    aria-hidden="true"
                    className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-brand)]"
                  />
                  <span>Mon – Sat · 8:00 AM to 8:00 PM (Open Now)</span>
                </div>
              </div>

              <motion.button
                type="button"
                whileTap={tapSpring}
                onClick={() => {
                  setShowClinicSheet(false);
                  goToStep("doctor");
                }}
                className="medicueq-cta-primary mt-5 flex min-h-[48px] w-full items-center justify-center text-[15px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] whitespace-nowrap"
              >
                Get Your Token
              </motion.button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
