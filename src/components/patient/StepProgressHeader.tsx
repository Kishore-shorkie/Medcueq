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
  rightSlot,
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
  rightSlot?: React.ReactNode;
  stepLabel?: string;
  onBack?: () => void;
  dark?: boolean;
}) {
  const prefersReduced = useReducedMotion();
  const progress = Math.min(1, Math.max(0.05, step / total));

  return (
    <div className="flex w-full flex-col gap-[6px]">
      <div className="flex min-h-[42px] items-center justify-between gap-2">
        {showBrand ? (
          <img
            src="/images/medcueq-logo.png"
            alt="MedcueQ"
            className="h-[40px] w-auto object-contain"
          />
        ) : onBack ? (
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <motion.button
              type="button"
              onClick={onBack}
              aria-label="Go back"
              whileTap={prefersReduced ? undefined : { scale: 0.92 }}
              className={`inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full border backdrop-blur-md shadow-xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] ${
                dark
                  ? "border-white/25 bg-white/15 text-white hover:bg-white/25 focus-visible:ring-white"
                  : "border-white/75 bg-white/55 text-[var(--text-primary)] hover:bg-white/80"
              }`}
            >
              <ArrowLeft className="h-[18px] w-[18px]" strokeWidth={2.2} />
            </motion.button>
            {title && (
              <h1
                className={`truncate text-[20px] font-bold leading-tight ${
                  dark ? "text-white" : "text-[var(--text-primary)]"
                }`}
              >
                {title}
              </h1>
            )}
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
        {rightSlot && <div className="shrink-0">{rightSlot}</div>}
      </div>

      {(!onBack && title) && (
        <h1
          className={`text-balance text-[22px] font-bold leading-tight ${
            dark ? "text-white" : "text-[var(--text-primary)]"
          }`}
        >
          {title}
        </h1>
      )}
      {subtitle && (
        <p
          className={`text-[12.5px] font-medium ${
            dark ? "text-white/80" : "text-[var(--text-secondary)]"
          }`}
        >
          {subtitle}
        </p>
      )}
    </div>
  );
}
