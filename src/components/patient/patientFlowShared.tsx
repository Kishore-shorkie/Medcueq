"use client";

import { type ReactNode, useEffect, useState } from "react";
import { Stethoscope, Thermometer, UserCheck, Zap } from "lucide-react";
import { loadDoctorAvatars } from "@/lib/portalAuth";

export interface DoctorOption {
  id: string;
  name: string;
  specialty: string;
  departmentId: string;
  departmentName: string;
  departmentTag: string;
  experience: string;
  cabin: string;
  avatarUrl?: string | null;
  waitRange: string;
  etaMin: number;
  patientsAhead: number;
  isAvailable: boolean;
}

export type FlowStep = "landing" | "doctor" | "register" | "confirmed" | "live";

export const STEP_ORDER: Record<FlowStep, number> = {
  landing: 0,
  doctor: 1,
  register: 2,
  confirmed: 3,
  live: 4,
};

export const ACTIVE_TOKEN_KEY = "medcueq_active_token";
export const PATIENT_PROFILE_KEY = "medcueq_patient_profile";

export const DEMO_DOCTORS: DoctorOption[] = [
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

export const REASON_PRESETS = [
  { label: "Fever", icon: Thermometer },
  { label: "Follow-up", icon: UserCheck },
  { label: "Pain", icon: Zap },
  { label: "Check-up", icon: Stethoscope },
] as const;

// Hue-cohesive clinical avatar tints deterministically assigned by name
const AVATAR_TONES = [
  { bg: "#dbeafe", fg: "#1e4b85" },
  { bg: "#d5f0ea", fg: "#175e56" },
  { bg: "#e2eaf6", fg: "#17365d" },
  { bg: "#ddeef5", fg: "#1f566e" },
];

export function getDoctorInitials(name: string): string {
  const parts = name
    .replace(/^dr\.?\s*/i, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "DR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getAvatarTone(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  if (digits.length === 12 && digits.startsWith("91")) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  return raw.trim();
}

export function tagFromDepartment(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes("general")) return "General";
  if (lower.includes("dental")) return "Dental";
  if (lower.includes("ortho")) return "Ortho";
  if (lower.includes("cardio")) return "Cardio";
  if (lower.includes("pediat")) return "Pediatrics";
  return name.split(" ")[0] || "OPD";
}

export function DoctorAvatar({
  id,
  name,
  avatarUrl,
  isAvailable,
  selected,
  size = "md",
  showStatusDot = true,
  fallbackIcon,
}: {
  id?: string;
  name: string;
  avatarUrl?: string | null;
  isAvailable: boolean;
  selected: boolean;
  size?: "sm" | "md";
  showStatusDot?: boolean;
  fallbackIcon?: ReactNode;
}) {
  const [avatars, setAvatars] = useState<Record<string, string>>({});

  useEffect(() => {
    setAvatars(loadDoctorAvatars());
    const onUpdate = () => setAvatars(loadDoctorAvatars());
    window.addEventListener("medcueq:doctor-avatars", onUpdate);
    window.addEventListener("storage", onUpdate);
    return () => {
      window.removeEventListener("medcueq:doctor-avatars", onUpdate);
      window.removeEventListener("storage", onUpdate);
    };
  }, []);

  const photoUrl =
    avatarUrl ||
    (id ? avatars[id] : undefined) ||
    avatars[`name:${name.trim().toLowerCase()}`];
  const tone = getAvatarTone(name);
  const ringColor = selected ? "var(--bg-selected-card)" : "var(--bg-surface)";
  const sizeClass = size === "sm" ? "h-[32px] w-[32px] text-[12px]" : "h-[40px] w-[40px] text-[16px]";
  const customStyle =
    !photoUrl && fallbackIcon
      ? undefined
      : { backgroundColor: tone.bg, color: tone.fg };
  const fallbackClasses =
    !photoUrl && fallbackIcon
      ? selected
        ? "bg-[#c5ede2] text-[#177e70]"
        : "bg-[#dceafa] text-[#3478c8]"
      : "border border-white/80 shadow-xs";

  return (
    <div
      className={`relative flex ${sizeClass} shrink-0 items-center justify-center rounded-full font-bold tracking-tight select-none ${fallbackClasses}`}
      style={customStyle}
      aria-hidden="true"
    >
      {photoUrl ? (
        <img
          src={photoUrl}
          alt={name}
          className="h-full w-full rounded-full object-cover"
        />
      ) : (
        fallbackIcon ?? getDoctorInitials(name)
      )}
      {showStatusDot && (
        <span
          className="absolute bottom-0 end-0 h-[10px] w-[10px] rounded-full"
          style={{
            backgroundColor: isAvailable ? "var(--status-success)" : "var(--text-muted)",
            boxShadow: `0 0 0 2px ${ringColor}`,
          }}
        />
      )}
    </div>
  );
}

export function FieldError({ message, id }: { message?: string; id: string }) {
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
