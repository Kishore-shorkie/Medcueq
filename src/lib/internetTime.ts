import { prisma } from "./prisma";

const SYNC_TTL_MS = 5 * 60_000;
const CLINIC_TIMEZONE = "Asia/Kolkata";

let cachedOffsetMs = 0;
let lastSyncedAt = 0;
let inFlightSync: Promise<void> | null = null;

async function fetchHttpDateMs(url: string): Promise<number | null> {
  try {
    const res = await fetch(url, {
      method: "HEAD",
      cache: "no-store",
      signal: AbortSignal.timeout(1500),
    });
    const dateHeader = res.headers.get("date");
    if (!dateHeader) return null;
    const ms = new Date(dateHeader).getTime();
    return Number.isFinite(ms) ? ms : null;
  } catch {
    return null;
  }
}

async function fetchDatabaseNowMs(): Promise<number | null> {
  if (!process.env.DATABASE_URL) return null;
  try {
    const rows = await prisma.$queryRawUnsafe<Array<{ now: Date | string }>>(
      "SELECT NOW() AS now"
    );
    const raw = rows?.[0]?.now;
    if (!raw) return null;
    const ms = raw instanceof Date ? raw.getTime() : new Date(raw).getTime();
    return Number.isFinite(ms) ? ms : null;
  } catch {
    return null;
  }
}

export async function syncInternetTime(force = false): Promise<void> {
  const nowLocal = Date.now();
  if (!force && lastSyncedAt > 0 && nowLocal - lastSyncedAt < SYNC_TTL_MS) {
    return;
  }
  if (inFlightSync) {
    return inFlightSync;
  }

  inFlightSync = (async () => {
    try {
      const before = Date.now();
      let internetMs: number | null = null;
      try {
        internetMs = await Promise.any([
          fetchHttpDateMs("https://cloudflare.com").then((ms) =>
            ms !== null ? ms : Promise.reject(new Error("no-date"))
          ),
          fetchHttpDateMs("https://www.google.com").then((ms) =>
            ms !== null ? ms : Promise.reject(new Error("no-date"))
          ),
        ]);
      } catch {
        internetMs = await fetchDatabaseNowMs();
      }

      if (internetMs !== null) {
        const after = Date.now();
        const midpoint = Math.round((before + after) / 2);
        cachedOffsetMs = internetMs - midpoint;
        lastSyncedAt = after;
      }
    } finally {
      inFlightSync = null;
    }
  })();

  return inFlightSync;
}

/**
 * Returns the current UTC Date anchored to real internet time (HTTP Date / Neon NTP)
 * rather than the host OS system clock. Awaits initial cold-start sync briefly (<=1.5s)
 * so the first snapshot already reflects true internet time, then refreshes in background.
 */
export async function getInternetNow(): Promise<Date> {
  const nowLocal = Date.now();
  if (lastSyncedAt === 0) {
    await Promise.race([
      syncInternetTime(),
      new Promise<void>((resolve) => setTimeout(resolve, 1500)),
    ]);
  } else if (nowLocal - lastSyncedAt >= SYNC_TTL_MS) {
    void syncInternetTime();
  }
  return new Date(Date.now() + cachedOffsetMs);
}

/**
 * Synchronous helper using the latest synced internet-time offset.
 */
export function getInternetNowSync(): Date {
  return new Date(Date.now() + cachedOffsetMs);
}

/**
 * Returns YYYY-MM-DD in clinic local time (IST) from an internet-synced Date.
 */
export function getInternetDayKey(date: Date = getInternetNowSync()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: CLINIC_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}
