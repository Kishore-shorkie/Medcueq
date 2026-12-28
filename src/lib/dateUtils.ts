/**
 * Returns today's date as YYYY-MM-DD in the browser's/server's local timezone
 * (avoids UTC drift between 12:00 AM and 5:30 AM IST).
 */
export function getLocalDateIso(input: Date | string = new Date()): string {
  const d = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
      now.getDate()
    ).padStart(2, "0")}`;
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

export function getLocalMonthPrefix(input: Date | string = new Date()): string {
  return getLocalDateIso(input).slice(0, 7);
}
