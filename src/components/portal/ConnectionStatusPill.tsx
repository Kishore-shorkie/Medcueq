"use client";

export function ConnectionStatusPill({
  connected,
  className = "",
}: {
  connected: boolean;
  className?: string;
}) {
  return (
    <span
      role="status"
      aria-live="polite"
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-bold whitespace-nowrap ${
        connected
          ? "bg-[#E8F8F4] text-[#0D6B53]"
          : "bg-[var(--status-error-bg)] text-[var(--status-error)]"
      } ${className}`}
    >
      <span
        aria-hidden="true"
        className={`h-2 w-2 rounded-full ${
          connected
            ? "bg-[var(--status-success)] animate-live-dot"
            : "bg-[var(--status-error)]"
        }`}
      />
      <span>{connected ? "Live" : "Reconnecting"}</span>
    </span>
  );
}
