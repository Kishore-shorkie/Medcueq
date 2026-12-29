export default function Loading() {
  return (
    <main
      role="status"
      aria-live="polite"
      aria-label="Loading Medcueq"
      className="min-h-dvh w-full flex items-center justify-center p-5"
      style={{
        backgroundImage:
          "linear-gradient(135deg, rgba(244,251,252,0.94) 0%, rgba(232,248,246,0.92) 100%), url('/images/mint-healthcare-bg-desktop.webp')",
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
    >
      <div className="medicueq-card w-full max-w-[390px] p-6 space-y-5 animate-pulse">
        <div className="flex items-center justify-between">
          <div className="h-6 w-28 rounded-full bg-[var(--bg-muted)]" />
          <div className="h-4 w-20 rounded-full bg-[var(--bg-muted)]" />
        </div>

        <div className="h-2 w-full rounded-full bg-[var(--border-subtle)]" />

        <div className="flex flex-col items-center gap-3 py-4">
          <div className="h-[64px] w-[64px] rounded-full bg-[var(--bg-selected-card)]" />
          <div className="h-6 w-44 rounded-full bg-[var(--bg-muted)]" />
          <div className="h-4 w-56 rounded-full bg-[var(--bg-muted)]" />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="h-[72px] rounded-[14px] bg-[var(--bg-muted)]" />
          <div className="h-[72px] rounded-[14px] bg-[var(--bg-muted)]" />
        </div>

        <div className="h-[48px] w-full rounded-[12px] bg-[var(--bg-selected-card)]" />
      </div>
      <span className="sr-only">Loading Medcueq…</span>
    </main>
  );
}
