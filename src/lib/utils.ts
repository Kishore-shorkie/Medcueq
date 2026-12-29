import type { TokenPriority, TokenStatus, DoctorStatus } from "./types";

export function formatTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function formatMinutes(min: number | undefined): string {
  if (min === undefined || min === null || Number.isNaN(min)) return "—";
  if (min <= 0) return "Now";
  if (min < 60) return `~${Math.round(min)} min`;
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return m > 0 ? `~${h}h ${m}m` : `~${h}h`;
}

export function minutesSince(iso: string | null | undefined): number {
  if (!iso) return 0;
  const diff = Date.now() - new Date(iso).getTime();
  return Math.max(0, Math.round(diff / 60000));
}

export const STATUS_META: Record<
  TokenStatus,
  { label: string; bg: string; text: string; dot: string }
> = {
  waiting: {
    label: "Waiting",
    bg: "bg-amber-50 border-amber-200",
    text: "text-amber-800",
    dot: "bg-amber-500",
  },
  calling: {
    label: "Calling now",
    bg: "bg-teal-50 border-teal-300",
    text: "text-teal-900",
    dot: "bg-teal-600",
  },
  serving: {
    label: "In cabin",
    bg: "bg-emerald-50 border-emerald-200",
    text: "text-emerald-900",
    dot: "bg-emerald-600",
  },
  hold: {
    label: "On hold",
    bg: "bg-slate-100 border-slate-200",
    text: "text-slate-700",
    dot: "bg-slate-400",
  },
  completed: {
    label: "Completed",
    bg: "bg-slate-50 border-slate-200",
    text: "text-slate-600",
    dot: "bg-slate-400",
  },
  skipped: {
    label: "Skipped",
    bg: "bg-rose-50 border-rose-200",
    text: "text-rose-800",
    dot: "bg-rose-500",
  },
};

export const PRIORITY_META: Record<
  TokenPriority,
  { label: string; bg: string; text: string }
> = {
  normal: {
    label: "Standard",
    bg: "bg-slate-100 border-slate-200",
    text: "text-slate-700",
  },
  priority: {
    label: "Priority",
    bg: "bg-amber-100 border-amber-300",
    text: "text-amber-900",
  },
  emergency: {
    label: "Emergency",
    bg: "bg-orange-100 border-orange-300",
    text: "text-orange-900",
  },
};

export const DOCTOR_STATUS_META: Record<
  DoctorStatus,
  { label: string; bg: string; text: string; dot: string }
> = {
  active: {
    label: "Active",
    bg: "bg-emerald-50 border-emerald-200",
    text: "text-emerald-800",
    dot: "bg-emerald-500",
  },
  break: {
    label: "On break",
    bg: "bg-amber-50 border-amber-200",
    text: "text-amber-800",
    dot: "bg-amber-500",
  },
  offline: {
    label: "Offline",
    bg: "bg-slate-100 border-slate-200",
    text: "text-slate-600",
    dot: "bg-slate-400",
  },
};

/**
 * Derive a short uppercase token prefix for a doctor.
 * Prefers an explicit `Doctor.prefix` (e.g. "A", "K", "DR"), otherwise
 * strips leading "Dr." / "Dr" from the name and takes the first A–Z letter.
 */
export function deriveDoctorPrefix(
  name: string,
  prefix?: string | null,
  fallback = "D"
): string {
  const cleanPrefix = prefix
    ?.trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 6);
  if (cleanPrefix) return cleanPrefix;

  const cleanedName = name.replace(/^\s*dr\.?\s+/i, "").trim().toUpperCase();
  const match = cleanedName.match(/[A-Z]/);
  return match ? match[0] : fallback;
}

/**
 * Pick a guaranteed-unique doctor prefix against existing prefixes.
 * Tries the doctor's initial (e.g. "K"), then 2-letter combos from the name
 * (e.g. "KI", "KA"), then letter+digit (e.g. "K2"), so two doctors never share "K-001".
 */
export function pickUniqueDoctorPrefix(
  name: string,
  existingPrefixes: Array<string | null | undefined>,
  preferred?: string | null
): string {
  const taken = new Set(
    existingPrefixes
      .map((p) =>
        (p || "")
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, "")
      )
      .filter(Boolean)
  );

  const cleanPreferred = preferred
    ?.trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 4);
  if (cleanPreferred && !taken.has(cleanPreferred)) {
    return cleanPreferred;
  }

  const letters = name
    .replace(/^\s*dr\.?\s+/i, "")
    .toUpperCase()
    .replace(/[^A-Z]/g, "");

  const first = letters[0] || "D";
  if (!taken.has(first)) return first;

  for (let i = 1; i < letters.length; i++) {
    const pair = `${first}${letters[i]}`;
    if (!taken.has(pair)) return pair;
  }

  for (let n = 2; n <= 99; n++) {
    const candidate = `${first}${n}`;
    if (!taken.has(candidate)) return candidate;
  }

  for (const ch of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
    if (!taken.has(ch)) return ch;
  }

  return `${first}${Date.now().toString().slice(-2)}`;
}

/**
 * Suggest the next unused single-letter prefix in alphabetical order (A, B, C, ..., Z).
 * If a custom `preferred` prefix is provided, returns it normalized (uppercased alphanumeric).
 */
export function pickNextAlphabetPrefix(
  existingPrefixes: Array<string | null | undefined>,
  preferred?: string | null
): string {
  const cleanPreferred = preferred
    ?.trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 6);
  if (cleanPreferred) return cleanPreferred;

  const taken = new Set(
    existingPrefixes
      .map((p) =>
        (p || "")
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, "")
      )
      .filter(Boolean)
  );

  for (const ch of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
    if (!taken.has(ch)) return ch;
  }

  for (const a of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
    for (const b of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
      const pair = `${a}${b}`;
      if (!taken.has(pair)) return pair;
    }
  }

  return "A";
}

export function playCallChime(urgent = false) {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = urgent ? [784, 988, 784, 1046.5] : [587.33, 880];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = urgent ? "triangle" : "sine";
      osc.frequency.setValueAtTime(freq, ctx.currentTime + i * 0.16);
      gain.gain.setValueAtTime(0.001, ctx.currentTime + i * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.16, ctx.currentTime + i * 0.16 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.16 + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.16);
      osc.stop(ctx.currentTime + i * 0.16 + 0.45);
    });
  } catch {
    // Audio playback may be blocked until user interaction
  }
}
