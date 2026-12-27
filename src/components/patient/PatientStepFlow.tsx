"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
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
      className="relative flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full text-[16px] font-bold tracking-tight select-none border border-white/80 shadow-xs"
      style={{ backgroundColor: tone.bg, color: tone.fg }}
      aria-hidden="true"
    >
      {getDoctorInitials(name)}
      <span
        className="absolute bottom-0.5 right-0.5 h-[11px] w-[11px] rounded-full"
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
const PATIENT_PROFILE_KEY = "medcueq_patient_profile";
const REASON_PRESETS = [
  { label: "Fever", icon: Thermometer },
  { label: "Follow-up", icon: UserCheck },
  { label: "Pain", icon: Zap },
  { label: "Check-up", icon: Stethoscope },
] as const;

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

  // Step 01 · Landing selected doctor preview
  const [selectedLandingDocId, setSelectedLandingDocId] = useState<string>("");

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
  const [copiedToken, setCopiedToken] = useState(false);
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
      const nextHash = next === "landing" ? "" : `#${next}`;
      const url = `${window.location.pathname}${window.location.search}${nextHash}`;
      if (replace) {
        window.history.replaceState({ step: next }, "", url);
      } else {
        window.history.pushState({ step: next }, "", url);
      }
    }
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
        if (profile.patientName) setPatientName(profile.patientName);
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

  const landingDoctors = useMemo(() => {
    if (!isLiveBackend || !snapshot) {
      return [
        {
          id: "doc-kumar",
          name: "Dr. Kumar",
          series: "D-Series",
          statusLabel: "Now Serving",
          token: "D-018",
          etaMin: 12,
          waitRange: "25 - 35 min",
          inQueue: 12,
          isServing: true,
        },
        {
          id: "doc-priya",
          name: "Dr. Sharma",
          series: "D-Series",
          statusLabel: "Next",
          token: "D-019",
          etaMin: 18,
          waitRange: "15 - 22 min",
          inQueue: 6,
          isServing: false,
        },
        {
          id: "doc-arjun",
          name: "Dr. Patel",
          series: "D-Series",
          statusLabel: "Next",
          token: "D-020",
          etaMin: 22,
          waitRange: "20 - 28 min",
          inQueue: 9,
          isServing: false,
        },
      ];
    }
    return snapshot.doctors.slice(0, 3).map((d, idx) => {
      const activeCall = snapshot.activeCalls.find((c) => c.doctorId === d.id);
      const nextWaiting = snapshot.waitingTokens.find((t) => t.doctorId === d.id);
      const rawPrefix =
        activeCall?.tokenNumber?.split("-")[0] ??
        nextWaiting?.tokenNumber?.split("-")[0] ??
        tagFromDepartment(d.departmentName || d.specialty).charAt(0).toUpperCase();
      const prefix = rawPrefix || "D";
      const token =
        activeCall?.tokenNumber ??
        nextWaiting?.tokenNumber ??
        `${prefix}-0${18 + idx}`;
      const waiting = d.waitingCount ?? 0;
      const etaMin = Math.max(8, (waiting + 1) * d.avgConsultMin);
      const waitRange = `${Math.max(5, etaMin - 4)} - ${etaMin + 6} min`;
      return {
        id: d.id,
        name: d.name,
        series: `${prefix}-Series`,
        statusLabel: idx === 0 || activeCall ? "Now Serving" : "Next",
        token,
        etaMin,
        waitRange,
        inQueue: waiting,
        isServing: idx === 0 || Boolean(activeCall),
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
    if (!reason.trim()) {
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
              style={{
                backgroundImage: "url('/images/mint-healthcare-bg.webp')",
                backgroundSize: "cover",
                backgroundPosition: "center",
              }}
              className="relative flex min-h-full flex-1 flex-col justify-between overflow-hidden pb-[18px] pt-[16px]"
            >
              <div className="flex flex-col">
                {/* Top Brand & Progress Header */}
                <div className="px-[20px]">
                  <StepProgressHeader step={1} total={5} showBrand />
                </div>

                {/* Hero: Hospital Building (Left) + Clinic Title & Open Now (Right) */}
                <div className="relative mt-[8px] flex items-center justify-between pr-[18px]">
                  <div className="-ml-[4px] shrink-0">
                    <HospitalHeroIllustration />
                  </div>

                  <div className="flex flex-1 flex-col items-center text-center">
                    <h1 className="text-balance text-[22px] font-extrabold leading-[1.15] tracking-tight text-[var(--text-primary)]">
                      Apollo City OPD
                    </h1>
                    <p className="mt-[4px] inline-flex items-center gap-[4px] text-[12px] font-medium text-[var(--text-secondary)]">
                      Greams Road, Chennai
                      <MapPin
                        aria-hidden="true"
                        className="h-[12px] w-[12px] shrink-0 text-[#2a9d8f]"
                      />
                    </p>
                    <span className="mt-[8px] inline-flex items-center gap-[6px] rounded-full bg-[#d7f3ea] px-[12px] py-[4px] text-[11.5px] font-semibold text-[#177a69] whitespace-nowrap">
                      <span
                        aria-hidden="true"
                        className="h-[6px] w-[6px] rounded-full bg-[#1fa18d] animate-live-dot"
                      />
                      Open Now
                    </span>
                  </div>
                </div>

                {/* Live Queue Card */}
                <div className="px-[16px] -mt-[12px] relative z-10">
                  <div className="medicueq-card flex w-full flex-col gap-[10px] p-[14px]">
                    <div className="flex items-center justify-between">
                      <h2 className="inline-flex items-center gap-[7px] text-[16px] font-bold text-[var(--text-primary)]">
                        <Users
                          aria-hidden="true"
                          className="h-[18px] w-[18px] text-[var(--text-brand)]"
                        />
                        Live Queue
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
                        <div className="flex flex-col gap-[8px]">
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
                                className={`flex w-full items-center justify-between rounded-[14px] px-[10px] py-[9px] text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] ${
                                  isSelected
                                    ? "border border-[#bfe9dc] border-l-[4px] border-l-[#1b998b] bg-[#e5f5f0]"
                                    : "border border-[#e6eff5] bg-[#f4f8fb] hover:bg-[#edf5f9]"
                                }`}
                              >
                                <div className="flex min-w-0 items-center gap-[9px]">
                                  <div
                                    className={`flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full ${
                                      isSelected
                                        ? "bg-[#c5ede2] text-[#177e70]"
                                        : "bg-[#dceafa] text-[#3478c8]"
                                    }`}
                                  >
                                    <Stethoscope
                                      aria-hidden="true"
                                      className="h-[17px] w-[17px]"
                                    />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="truncate text-[13.5px] font-bold text-[var(--text-primary)]">
                                      {doc.name}
                                    </p>
                                    <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                                      {doc.series}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center gap-[10px]">
                                  <div className="border-s border-[var(--border-subtle)] ps-[10px] text-left">
                                    <p className="text-[10px] font-medium text-[var(--text-muted)]">
                                      {doc.statusLabel}
                                    </p>
                                    <p className="text-[16px] font-extrabold leading-tight text-[var(--text-primary)] tabular-nums">
                                      {doc.token}
                                    </p>
                                  </div>

                                  <span
                                    className={`inline-flex items-center gap-[4px] rounded-full px-[9px] py-[5px] text-[11px] font-semibold tabular-nums whitespace-nowrap ${
                                      isSelected
                                        ? "bg-[#c7eee3] text-[#176b5e]"
                                        : "bg-[#e4effa] text-[#285a99]"
                                    }`}
                                  >
                                    {doc.isServing ? (
                                      <Users aria-hidden="true" className="h-[12px] w-[12px]" />
                                    ) : (
                                      <Clock aria-hidden="true" className="h-[12px] w-[12px]" />
                                    )}
                                    {doc.etaMin} min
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
                                {activeLandingDoctor
                                  ? `${activeLandingDoctor.name} · Est. Wait`
                                  : "Your Estimated Wait Time"}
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

              {/* Bottom: Already have a token? + Get Your Token + Clinic Details + Emergency */}
              <div className="mt-[14px] flex flex-col items-center px-[18px]">
                <TokenStarBadge />

                {savedToken ? (
                  <button
                    type="button"
                    onClick={() => {
                      setIssuedTokenNumber(savedToken);
                      goToStep("live");
                    }}
                    className="mt-[2px] flex flex-col items-center text-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] rounded-lg px-2 py-1"
                  >
                    <span className="text-[16px] font-bold text-[var(--text-primary)]">
                      Resume token {savedToken}?
                    </span>
                    <span className="text-[12.5px] font-medium text-[var(--text-brand)] hover:underline">
                      Track live queue status
                    </span>
                  </button>
                ) : (
                  <Link
                    href="/track"
                    className="mt-[2px] flex flex-col items-center text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] rounded-lg px-2 py-1"
                  >
                    <span className="text-[16px] font-bold text-[var(--text-primary)]">
                      Already have a token?
                    </span>
                    <span className="text-[12.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-brand)]">
                      Track live queue status
                    </span>
                  </Link>
                )}

                <motion.button
                  type="button"
                  whileTap={tapSpring}
                  onClick={() => goToStep("doctor")}
                  className="medicueq-cta-primary mt-[12px] flex min-h-[50px] w-full items-center justify-center gap-[10px] px-[16px] text-[15px] font-bold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] focus-visible:ring-offset-2 whitespace-nowrap"
                >
                  <ScanLine aria-hidden="true" className="h-[18px] w-[18px]" />
                  Get Your Token
                </motion.button>

                <button
                  type="button"
                  onClick={() => setShowClinicSheet(true)}
                  className="mt-[10px] inline-flex min-h-[44px] items-center gap-[6px] rounded-lg px-3 text-[13.5px] font-bold text-[var(--text-primary)] transition-colors hover:bg-white/60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] whitespace-nowrap"
                >
                  <Info aria-hidden="true" className="h-[15px] w-[15px] text-[var(--text-brand)]" />
                  Clinic Details
                  <ChevronRight aria-hidden="true" className="h-[14px] w-[14px]" />
                </button>

                <p className="mt-[4px] inline-flex items-center justify-center gap-[5px] text-center text-[10.5px] font-medium text-[var(--text-secondary)]">
                  <Headset aria-hidden="true" className="h-[13px] w-[13px] shrink-0 text-[var(--text-secondary)]" />
                  In case of medical emergency? Please go directly to the reception desk.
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
              className="flex min-h-full flex-1 flex-col justify-between px-[20px] pb-[20px] pt-[16px]"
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
                    className="min-h-[44px] w-full rounded-[14px] border border-[var(--border-alpha)] bg-[var(--bg-surface)] ps-[40px] pe-[14px] text-[13px] text-[var(--text-primary)] shadow-xs outline-none placeholder:text-[var(--text-muted)] focus-visible:border-[var(--bg-primary)] focus-visible:ring-2 focus-visible:ring-[var(--bg-selected-card)]"
                  />
                </div>

                {/* Filter chips with Deep Navy active pill */}
                <div className="scroller-fade-x flex items-center gap-[8px] overflow-x-auto pb-0.5 pe-4">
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

                {/* Doctor cards */}
                <div className="flex flex-col gap-[10px]">
                  {loading && !snapshot ? (
                    [1, 2, 3].map((i) => (
                      <div
                        key={i}
                        aria-hidden="true"
                        className="h-[144px] rounded-[20px] border border-[var(--border-alpha)] bg-[var(--bg-surface)] animate-pulse"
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
                          className={`w-full rounded-[20px] border p-[14px] text-start transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] ${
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
                                name={doc.name}
                                isAvailable={doc.isAvailable}
                                selected={selected}
                              />
                              <div>
                                <div className="flex items-center gap-2">
                                  <p className="text-[15.5px] font-bold text-[var(--text-primary)]">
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
                                <p className="mt-[4px] inline-flex items-center gap-[5px] text-[11.5px] font-medium text-[var(--text-secondary)]">
                                  <Briefcase aria-hidden="true" className="h-[12px] w-[12px] text-[var(--text-muted)]" />
                                  {doc.experience} · {doc.cabin}
                                </p>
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
                                <p className="text-[13px] font-extrabold text-[var(--text-primary)] tabular-nums">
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
                                <p className="text-[13px] font-extrabold text-[var(--text-primary)] tabular-nums">
                                  {doc.patientsAhead} patients ahead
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

              {/* Bottom Continue & Help Pill */}
              <div className="mt-4 flex flex-col items-center gap-[10px]">
                <motion.button
                  type="button"
                  whileTap={tapSpring}
                  onClick={() => goToStep("register")}
                  className="medicueq-cta-primary flex min-h-[50px] w-full items-center justify-center gap-1.5 px-[16px] text-[15px] font-bold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] focus-visible:ring-offset-2 whitespace-nowrap"
                >
                  Continue
                  <ChevronRight aria-hidden="true" className="h-[17px] w-[17px]" />
                </motion.button>

                <button
                  type="button"
                  onClick={() => setShowClinicSheet(true)}
                  className="inline-flex min-h-[44px] items-center gap-[6px] rounded-full bg-white/75 px-4 py-1.5 text-[12px] font-semibold text-[var(--text-primary)] shadow-xs transition-colors hover:bg-[var(--bg-surface)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] whitespace-nowrap"
                >
                  <Info aria-hidden="true" className="h-[14px] w-[14px] text-[var(--text-brand)]" />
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
              className="flex min-h-full flex-1 flex-col justify-between px-[20px] pb-[20px] pt-[16px]"
            >
              <form
                noValidate
                onSubmit={handleRegistrationSubmit}
                className="flex flex-1 flex-col justify-between gap-[14px]"
              >
                <div className="flex flex-col gap-[12px]">
                  <StepProgressHeader
                    step={3}
                    total={5}
                    title="Patient Registration"
                    subtitle="Choose how you want to register."
                    onBack={() => goToStep("doctor")}
                  />

                  {/* Segmented Horizontal Toggle: New Patient / Existing Patient */}
                  <div className="grid grid-cols-2 rounded-[18px] bg-white/80 p-[4px] shadow-xs border border-[var(--border-alpha)]">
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
                          className={`relative flex min-h-[44px] items-center justify-center gap-[8px] rounded-[14px] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] ${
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

                  {/* Form Card */}
                  <div className="medicueq-card flex flex-col gap-[12px] p-[16px]">
                    <div className="flex items-center gap-[10px]">
                      <div className="flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-full bg-[#e6f3fa] text-[var(--text-brand)]">
                        <User aria-hidden="true" className="h-[18px] w-[18px]" />
                      </div>
                      <div>
                        <h2 className="text-[16px] font-bold text-[var(--text-primary)]">
                          {patientType === "new"
                            ? "New Patient Registration"
                            : "Existing Patient Check-In"}
                        </h2>
                        <p className="text-[11.5px] text-[var(--text-secondary)]">
                          {patientType === "new"
                            ? "Enter your details to register with the clinic."
                            : "Enter your OP number and visit details."}
                        </p>
                      </div>
                    </div>

                    {/* Patient Name */}
                    <div className="flex flex-col gap-[5px]">
                      <label
                        htmlFor="patient-name"
                        className="text-[12px] font-semibold text-[var(--text-primary)]"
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
                            className="text-[12px] font-semibold text-[var(--text-primary)]"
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
                                setPatientPhone(e.target.value);
                                clearFieldError("patientPhone");
                              }}
                              placeholder="+91 98765 43210"
                              className={`${inputClass(Boolean(fieldErrors.patientPhone))} ps-[36px]`}
                            />
                          </div>
                          <FieldError id="err-phone" message={fieldErrors.patientPhone} />
                        </div>

                        {/* Age & Gender */}
                        <div className="grid grid-cols-2 gap-[10px]">
                          <div className="flex flex-col gap-[5px]">
                            <label
                              htmlFor="patient-age"
                              className="text-[12px] font-semibold text-[var(--text-primary)]"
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
                            <label
                              htmlFor="patient-gender"
                              className="text-[12px] font-semibold text-[var(--text-primary)]"
                            >
                              Gender
                            </label>
                            <div className="relative">
                              <Users
                                aria-hidden="true"
                                className="pointer-events-none absolute start-[12px] top-1/2 h-[15px] w-[15px] -translate-y-1/2 text-[var(--text-muted)]"
                              />
                              <select
                                id="patient-gender"
                                value={patientGender}
                                onChange={(e) => setPatientGender(e.target.value)}
                                className={`${inputClass(false)} ps-[36px]`}
                              >
                                <option value="">Select</option>
                                <option value="Male">Male</option>
                                <option value="Female">Female</option>
                                <option value="Other">Other</option>
                              </select>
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
                              className="text-[12px] font-semibold text-[var(--text-primary)]"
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
                                  setOpNumber(e.target.value);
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
                              className="text-[12px] font-semibold text-[var(--text-primary)]"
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
                            className="text-[12px] font-semibold text-[var(--text-primary)]"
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
                                setPatientPhone(e.target.value);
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
                    <div className="flex flex-col gap-[8px]">
                      <label
                        htmlFor="visit-reason"
                        className="inline-flex items-center gap-[6px] text-[12px] font-semibold text-[var(--text-primary)]"
                      >
                        <ClipboardList aria-hidden="true" className="h-[14px] w-[14px] text-[var(--text-brand)]" />
                        <span>Reason for Visit *</span>
                      </label>

                      <div className="flex flex-wrap gap-[7px]">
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

                    {formError && (
                      <p
                        role="alert"
                        className="rounded-[10px] border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-3 py-2 text-[12px] font-semibold text-[var(--status-error)]"
                      >
                        {formError}
                      </p>
                    )}
                  </div>
                </div>

                {/* Bottom Continue & Reception Help Pill */}
                <div className="flex flex-col items-center gap-[10px]">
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
                    className="inline-flex min-h-[44px] items-center gap-[6px] rounded-full bg-white/75 px-4 py-1.5 text-[12px] font-semibold text-[var(--text-primary)] shadow-xs transition-colors hover:bg-[var(--bg-surface)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] whitespace-nowrap"
                  >
                    <Info aria-hidden="true" className="h-[14px] w-[14px] text-[var(--text-brand)]" />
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
              className="flex min-h-full flex-1 flex-col justify-between px-[20px] pb-[24px] pt-[16px]"
            >
              <div className="flex flex-col items-center gap-[14px]">
                <StepProgressHeader
                  step={4}
                  total={5}
                  title="Token Confirmed"
                  onBack={() => goToStep("register")}
                />

                {/* Celebratory Mint Checkmark Ring with SVG Stroke-Draw */}
                <motion.div
                  initial={prefersReduced ? false : { scale: 0.8, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: "spring", bounce: 0, duration: 0.32 }}
                  className="relative mt-2 flex h-[74px] w-[74px] items-center justify-center rounded-full border-[3px] border-[#d3f2e7] bg-gradient-to-b from-[#e8faf3] to-[#ccf2e4] text-[#0f9d58] shadow-xs"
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
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      initial={prefersReduced ? false : { pathLength: 0, opacity: 0 }}
                      animate={{ pathLength: 1, opacity: 1 }}
                      transition={{ duration: 0.34, delay: 0.08, ease: "easeOut" }}
                    />
                  </svg>
                  <motion.svg
                    width="20"
                    height="20"
                    viewBox="0 0 20 20"
                    fill="none"
                    aria-hidden="true"
                    initial={prefersReduced ? false : { scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: "spring", bounce: 0, duration: 0.28, delay: 0.24 }}
                    className="pointer-events-none absolute -right-4 -top-1 text-[#0f9d58]"
                  >
                    <path
                      d="M4 12L10 6M7 16L15 15"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                  </motion.svg>
                </motion.div>

                <motion.h2
                  initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.26, delay: 0.08, ease: "easeOut" }}
                  className="text-balance text-center text-[22px] font-extrabold text-[var(--text-primary)]"
                >
                  Your Token is Confirmed!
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
                    Please arrive near{" "}
                    <span className="font-bold text-[var(--text-brand)]">
                      {selectedDoctor.cabin}
                    </span>{" "}
                    about{" "}
                    <span className="font-bold text-[var(--text-brand)]">
                      10 minutes
                    </span>{" "}
                    before your estimated call.
                  </p>
                </motion.div>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="no-print inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 text-[13px] font-bold text-[var(--text-brand)] hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)]"
                >
                  <Printer aria-hidden="true" className="h-[15px] w-[15px]" />
                  <span>Print or save slip</span>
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
                  <Users aria-hidden="true" className="h-[17px] w-[17px]" />
                  <span>Share Token with Family</span>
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
