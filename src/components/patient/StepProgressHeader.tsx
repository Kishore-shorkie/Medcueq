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
      <div className="flex min-h-[36px] items-center justify-between gap-2">
        {showBrand ? (
          <img
            src="/images/medcueq-logo.png"
            alt="MedcueQ"
            className="h-[40px] w-auto object-contain"
          />
        ) : onBack ? (
          <div className="flex items-center gap-2">
            <motion.button
              type="button"
              onClick={onBack}
              aria-label="Go back"
              whileTap={prefersReduced ? undefined : { scale: 0.92 }}
              className={`inline-flex h-[42px] w-[42px] items-center justify-center rounded-full border backdrop-blur-md shadow-xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bg-primary)] ${
                dark
                  ? "border-white/25 bg-white/15 text-white hover:bg-white/25 focus-visible:ring-white"
                  : "border-white/75 bg-white/55 text-[var(--text-primary)] hover:bg-white/80"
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
