"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const prefersReduced = useReducedMotion();
  const tapSpring = prefersReduced ? undefined : { scale: 0.97 };

  useEffect(() => {
    console.error("Medcueq route error:", error.digest || error.message);
  }, [error]);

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
      <motion.div
        role="alert"
        initial={prefersReduced ? false : { opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={
          prefersReduced
            ? { duration: 0 }
            : { type: "spring", bounce: 0, duration: 0.28 }
        }
        className="medicueq-card w-full max-w-[400px] p-7 text-center flex flex-col items-center gap-4"
      >
        <div className="flex h-[64px] w-[64px] items-center justify-center rounded-full bg-[var(--status-error-bg)] border border-[var(--status-error-border)] text-[var(--status-error)]">
          <AlertTriangle aria-hidden="true" className="h-7 w-7" strokeWidth={2.2} />
        </div>

        <div className="space-y-1.5">
          <h1 className="text-balance text-[22px] font-extrabold text-[var(--text-primary)]">
            Something went wrong
          </h1>
          <p className="text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
            This screen ran into an unexpected error. Your queue data is safe — try reloading this page.
          </p>
        </div>

        {error.digest && (
          <p className="rounded-full bg-[var(--bg-muted)] px-3 py-1 text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
            Ref: {error.digest}
          </p>
        )}

        <div className="w-full flex flex-col gap-2.5 pt-2">
          <motion.button
            type="button"
            whileTap={tapSpring}
            onClick={reset}
            className="medicueq-cta-primary flex min-h-[48px] w-full items-center justify-center gap-2 px-4 text-[15px] font-bold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] focus-visible:ring-offset-2 whitespace-nowrap"
          >
            <RotateCcw aria-hidden="true" className="h-4 w-4" />
            <span>Try Again</span>
          </motion.button>

          <Link
            href="/"
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[12px] border border-[var(--border-alpha)] bg-[var(--bg-surface)] px-4 text-[14px] font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] whitespace-nowrap"
          >
            <Home aria-hidden="true" className="h-4 w-4 text-[var(--text-brand)]" />
            <span>Back to Home</span>
          </Link>
        </div>
      </motion.div>
    </main>
  );
}
