"use client";

import { useEffect, useState } from "react";
import type { DoctorStatus } from "@/lib/types";
import { loadDoctorAvatars } from "@/lib/portalAuth";

const AVATAR_TONES = [
  { bg: "#dbeafe", fg: "#1e4b85" },
  { bg: "#d5f0ea", fg: "#175e56" },
  { bg: "#e2eaf6", fg: "#17365d" },
  { bg: "#ddeef5", fg: "#1f566e" },
];

const SIZE_MAP = {
  24: { box: "h-[24px] w-[24px] text-[10px]", dot: "h-[6px] w-[6px]" },
  32: { box: "h-[32px] w-[32px] text-[13px]", dot: "h-[8px] w-[8px]" },
  40: { box: "h-[40px] w-[40px] text-[16px]", dot: "h-[10px] w-[10px]" },
  48: { box: "h-[48px] w-[48px] text-[18px]", dot: "h-[12px] w-[12px]" },
  64: { box: "h-[64px] w-[64px] text-[24px]", dot: "h-[16px] w-[16px]" },
  140: { box: "h-[140px] w-[140px] text-[42px]", dot: "h-[20px] w-[20px]" },
} as const;

function getInitials(name: string): string {
  const parts = name
    .replace(/^dr\.?\s*/i, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "ST";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getTone(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

export function StaffAvatar({
  id,
  name,
  avatarUrl,
  size = 40,
  status,
  ringColor = "var(--bg-surface)",
}: {
  id?: string;
  name: string;
  avatarUrl?: string | null;
  size?: 24 | 32 | 40 | 48 | 64 | 140;
  status?: DoctorStatus;
  ringColor?: string;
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
  const tone = getTone(name);
  const dims = SIZE_MAP[size];
  const dotColor =
    status === "active"
      ? "var(--status-success)"
      : status === "break"
      ? "var(--accent-waiting)"
      : "var(--text-muted)";

  return (
    <div
      aria-hidden="true"
      className={`relative shrink-0 select-none ${dims.box}`}
    >
      <div
        className="flex h-full w-full items-center justify-center rounded-full font-bold tracking-tight overflow-hidden"
        style={{ backgroundColor: tone.bg, color: tone.fg }}
      >
        {photoUrl ? (
          <img
            src={photoUrl}
            alt={name}
            className="h-full w-full object-cover"
          />
        ) : (
          getInitials(name)
        )}
      </div>
      {status && (
        <span
          className={`absolute bottom-0 end-0 rounded-full ${dims.dot}`}
          style={{
            backgroundColor: dotColor,
            boxShadow: `0 0 0 2px ${ringColor}`,
          }}
        />
      )}
    </div>
  );
}
