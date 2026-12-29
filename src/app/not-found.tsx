import Link from "next/link";
import { Compass, Home, Search } from "lucide-react";

const QUICK_LINKS = [
  { href: "/track", label: "Track Token" },
  { href: "/receptionist", label: "Receptionist" },
  { href: "/doctor", label: "Doctor" },
  { href: "/admin", label: "Admin" },
  { href: "/display", label: "TV Display" },
];

export default function NotFound() {
  return (
    <main
      className="min-h-dvh w-full flex items-center justify-center p-5"
      style={{
        backgroundImage:
          "linear-gradient(135deg, rgba(244,251,252,0.94) 0%, rgba(232,248,246,0.92) 100%), url('/images/mint-healthcare-bg-desktop.webp')",
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
    >
      <div className="medicueq-card w-full max-w-[420px] p-7 text-center flex flex-col items-center gap-4">
        <div className="flex h-[64px] w-[64px] items-center justify-center rounded-full bg-[var(--bg-selected-card)] text-[var(--text-brand)]">
          <Compass aria-hidden="true" className="h-7 w-7" strokeWidth={2.2} />
        </div>

        <div className="space-y-1.5">
          <p className="text-[12px] font-bold tracking-wider text-[var(--text-brand)] tabular-nums">
            ERROR 404
          </p>
          <h1 className="text-balance text-[22px] font-extrabold text-[var(--text-primary)]">
            Page not found
          </h1>
          <p className="text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
            The screen you&apos;re looking for doesn&apos;t exist or may have moved. Choose a portal below to continue.
          </p>
        </div>

        <div className="w-full flex flex-col gap-2.5 pt-2">
          <Link
            href="/"
            className="medicueq-cta-primary flex min-h-[48px] w-full items-center justify-center gap-2 px-4 text-[15px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] focus-visible:ring-offset-2 whitespace-nowrap"
          >
            <Home aria-hidden="true" className="h-4 w-4" />
            <span>Open Patient Portal</span>
          </Link>

          <Link
            href="/track"
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[12px] border border-[var(--border-alpha)] bg-[var(--bg-surface)] px-4 text-[14px] font-semibold text-[var(--text-brand)] transition-colors hover:bg-[var(--bg-selected-card)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] whitespace-nowrap"
          >
            <Search aria-hidden="true" className="h-4 w-4" />
            <span>Track an Existing Token</span>
          </Link>
        </div>

        <div className="w-full pt-3">
          <p className="mb-2 text-[11px] font-semibold text-[var(--text-muted)]">
            Quick links
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {QUICK_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="inline-flex min-h-[36px] items-center rounded-full border border-[var(--border-alpha)] bg-[var(--bg-muted)] px-3 text-[12px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-selected-card)] hover:text-[var(--text-brand)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] whitespace-nowrap"
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
