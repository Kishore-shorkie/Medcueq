"use client";

import { motion, useReducedMotion } from "motion/react";

export type LiveQueueStage = "waiting" | "next" | "turn" | "completed";

export function JourneyStepper({ stage }: { stage: LiveQueueStage }) {
  const prefersReduced = useReducedMotion();
  const scaleX =
    stage === "turn" || stage === "completed"
      ? 1
      : stage === "next"
      ? 0.667
      : 0.333;

  return (
    <div className="medicueq-card flex flex-col gap-[10px] p-[14px]">
      <div className="h-[6px] w-full overflow-hidden rounded-full bg-[var(--border-subtle)]">
        <motion.div
          className={`h-full w-full origin-left rounded-full ${
            stage === "completed"
              ? "bg-[var(--status-success)]"
              : "bg-[var(--bg-primary)]"
          }`}
          initial={false}
          animate={{ scaleX }}
          transition={
            prefersReduced
              ? { duration: 0 }
              : { type: "spring", bounce: 0, duration: 0.34 }
          }
        />
      </div>
      <div className="flex items-center justify-between text-[12px]">
        <span
          className={
            stage === "waiting"
              ? "font-bold text-[var(--text-brand)]"
              : "font-medium text-[var(--text-primary)]"
          }
        >
          Waiting
        </span>
        <span
          className={
            stage === "next"
              ? "font-bold text-[var(--text-brand)]"
              : stage === "turn" || stage === "completed"
              ? "font-medium text-[var(--text-brand)]"
              : "font-medium text-[var(--text-muted)]"
          }
        >
          Next
        </span>
        <span
          className={
            stage === "turn"
              ? "font-bold text-[var(--text-brand)]"
              : stage === "completed"
              ? "font-bold text-[var(--status-success)]"
              : "font-medium text-[var(--text-muted)]"
          }
        >
          {stage === "completed" ? "Completed" : "Your Turn"}
        </span>
      </div>
    </div>
  );
}
