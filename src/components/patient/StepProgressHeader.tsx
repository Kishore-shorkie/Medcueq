"use client";

import { ArrowLeft } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";

export function StepProgressHeader({
  step,
  total = 5,
  title,
  subtitle,
  showBrand = false,
  stepLabel,
  onBack,
  dark = false,
}: {
  step: number;
  total?: number;
  title?: string;
  subtitle?: string;
  showBrand?: boolean;
  stepLabel?: string;
  onBack?: () => void;
  dark?: boolean;
}) {
  const prefersReduced = useReducedMotion();
  const progress = Math.min(1, Math.max(0.05, step / total));
  const label =
    stepLabel ??
    `STEP ${String(step).padStart(2, "0")} OF ${String(total).padStart(2, "0")}`;

  return (
    <div className="flex w-full flex-col gap-[10px]">
      <div className="flex min-h-[28px] items-center justify-between">
        {showBrand ? (
          <span className="inline-flex items-center gap-[8px]">
            <span
              aria-hidden="true"
              className="flex h-[26px] w-[26px] items-center justify-center rounded-full shadow-xs"
              style={{
                background:
                  "linear-gradient(135deg, var(--brand-grad-start), var(--brand-grad-end))",
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                <path
                  d="M12 21s-7-4.35-9.33-8.5C1.1 9.7 2.4 6 6.2 5.4c2.1-.35 4.2.65 5.8 2.4 1.6-1.75 3.7-2.75 5.8-2.4C21.6 6 22.9 9.7 21.33 12.5 19 16.65 12 21 12 21Z"
                  fill="var(--text-on-primary)"
                  fillOpacity="0.28"
                />
                <path
                  d="M12 8v8M8 12h8"
                  stroke="var(--text-on-primary)"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            <span className="text-[17px] font-extrabold tracking-tight text-[var(--text-primary)]">
              Medcueq
            </span>
          </span>
        ) : onBack ? (
          <motion.button
            type="button"
            onClick={onBack}
            aria-label="Go back"
            whileTap={prefersReduced ? undefined : { scale: 0.92 }}
            className={`inline-flex min-h-[44px] min-w-[44px] -ms-3 -my-2 items-center justify-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] ${
              dark
                ? "text-white hover:bg-white/15 focus-visible:ring-white"
                : "text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
            }`}
          >
            <ArrowLeft className="h-[18px] w-[18px]" strokeWidth={2.2} />
          </motion.button>
        ) : (
          <span className="h-[18px] w-[18px]" />
        )}

        <span
          className={`text-[11px] font-semibold tracking-wide whitespace-nowrap ${
            dark ? "text-[var(--bg-highlight)]" : "text-[var(--text-muted)]"
          }`}
        >
          {label}
        </span>
      </div>

      {!dark && (
        <div className="h-[4px] w-full overflow-hidden rounded-full bg-[var(--border-subtle)]">
          <motion.div
            className="h-full w-full origin-left rounded-full bg-[var(--bg-primary)]"
            initial={false}
            animate={{ scaleX: progress }}
            transition={
              prefersReduced
                ? { duration: 0 }
                : { type: "spring", bounce: 0, duration: 0.3 }
            }
          />
        </div>
      )}

      {(title || subtitle) && (
        <div className="flex flex-col gap-[4px]">
          {title && (
            <h1 className="text-balance text-[22px] font-bold leading-tight text-[var(--text-primary)]">
              {title}
            </h1>
          )}
          {subtitle && (
            <p className="text-[13px] font-medium text-[var(--text-secondary)]">
              {subtitle}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
