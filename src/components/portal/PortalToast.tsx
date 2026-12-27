"use client";

import { Check } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

export function PortalToast({ message }: { message: string | null }) {
  const prefersReduced = useReducedMotion();

  return (
    <AnimatePresence>
      {message && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.97 }}
          transition={
            prefersReduced
              ? { duration: 0 }
              : { type: "spring", bounce: 0, duration: 0.24 }
          }
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 inline-flex items-center gap-2 rounded-full bg-[var(--text-primary)] px-4 py-2.5 text-[12.5px] font-semibold text-[var(--text-on-primary)] shadow-[var(--shadow-card)] whitespace-nowrap"
        >
          <Check
            aria-hidden="true"
            className="h-3.5 w-3.5 text-[var(--bg-highlight)]"
            strokeWidth={2.8}
          />
          <span>{message}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
