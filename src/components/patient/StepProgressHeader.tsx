"use client";

import { ArrowLeft } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";

export function StepProgressHeader({
  step,
  total = 5,
  title,
  subtitle,
  showBrand = false,
  showLogoWithBack = false,
  hideProgress = false,
  onBack,
  dark = false,
}: {
  step: number;
  total?: number;
  title?: string;
  subtitle?: string;
  showBrand?: boolean;
  showLogoWithBack?: boolean;
  hideProgress?: boolean;
  stepLabel?: string;
  onBack?: () => void;
  dark?: boolean;
}) {
  const prefersReduced = useReducedMotion();
  const progress = Math.min(1, Math.max(0.05, step / total));

  return (
    <div className="flex w-full flex-col gap-[10px]">
      <div className="flex min-h-[32px] items-center justify-between gap-2">
        {showBrand ? (
          <img
            src="/images/medcueq-logo.png"
            alt="MedcueQ"
            className="h-[40px] w-auto object-contain"
          />
        ) : onBack ? (
          <div className="flex items-center gap-1.5">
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
            {showLogoWithBack && (
              <img
                src="/images/medcueq-logo.png"
                alt="MedcueQ"
                className="h-[34px] w-auto object-contain"
              />
            )}
          </div>
        ) : (
          <span className="h-[18px] w-[18px]" />
        )}
      </div>

      {!dark && !hideProgress && (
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
