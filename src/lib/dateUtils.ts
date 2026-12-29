const CLINIC_TIMEZONE = "Asia/Kolkata";

let clientInternetOffsetMs = 0;

/**
 * Anchors client-side clock helpers to the server's internet-synced timestamp
 * (e.g. snapshot.updatedAt) so date/time UI and wait timers never rely on a drifted OS clock.
 */
export function syncClientClockFromServer(serverIso?: string | null): void {
  if (!serverIso) return;
  const serverMs = new Date(serverIso).getTime();
  if (!Number.isFinite(serverMs)) return;
  clientInternetOffsetMs = serverMs - Date.now();
}

export function getInternetClientNow(): Date {
  return new Date(Date.now() + clientInternetOffsetMs);
}

/**
 * Formats an ISO timestamp or Date into clinic local time (IST), independent of OS timezone/clock.
 */
export function formatClinicTime(input: Date | string): string {
  const d = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("en-US", {
    timeZone: CLINIC_TIMEZONE,
    hour: "numeric",
    minute: "2-digit",
  });
}

/**
 * Returns today's date as YYYY-MM-DD in clinic local timezone (IST)
 * using the internet-synced clock when no input is passed.
 */
export function getLocalDateIso(input?: Date | string): string {
  const d =
    input === undefined
      ? getInternetClientNow()
      : typeof input === "string"
        ? new Date(input)
        : input;
  if (Number.isNaN(d.getTime())) {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: CLINIC_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(getInternetClientNow());
  }
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: CLINIC_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

export function getLocalMonthPrefix(input?: Date | string): string {
  return getLocalDateIso(input).slice(0, 7);
}
